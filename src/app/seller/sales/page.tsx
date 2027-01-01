"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CategoryPill } from "@/components/CategoryPill";
import { CountdownBadge } from "@/components/CountdownBadge";
import {
  EmptyState,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { useConfirm } from "@/components/useConfirm";
import { formatBDTExact, formatDhakaDateTime, formatHandoverMethod, formatOrderRef } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";
import { SellerShell } from "../_components/SellerShell";

interface OrdersListResponse {
  orders: Order[];
  serverNow: string;
}

const FILTER_TABS: { key: "all" | OrderStatus; label: string }[] = [
  { key: "all", label: "All Orders" },
  { key: "confirmed", label: "Ready to hand over" },
  { key: "held", label: "Awaiting payment" },
  { key: "fulfilled", label: "Handed over" },
  { key: "missed", label: "Missed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "expired", label: "Expired" },
  { key: "declined", label: "Declined" },
  { key: "voided", label: "Voided" },
];

export default function SellerSalesPage() {
  const { apiFetch } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [serverNow, setServerNow] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [fulfillingId, setFulfillingId] = useState<number | null>(null);
  const [notesByOrder, setNotesByOrder] = useState<Record<number, string>>({});
  const [codesByOrder, setCodesByOrder] = useState<Record<number, string>>({});
  const { confirm, confirmDialog } = useConfirm();

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<OrdersListResponse>("/api/orders?scope=seller");
      setOrders(data.orders ?? []);
      setServerNow(data.serverNow);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load incoming seller orders."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleFulfil = async (order: Order) => {
    const handoverCode = (codesByOrder[order.id] ?? "").trim();
    if (order.has_blocking_exception || !handoverCode) return;
    const accepted = await confirm({
      title: `Hand over order ${formatOrderRef(order.id)}?`,
      message: `This marks ${order.quantity} × ${order.listing_title ?? "this order"} as received by ${order.buyer_name || "the buyer"}. It cannot be undone.`,
      confirmLabel: "Confirm handover",
    });
    if (!accepted) return;
    setFulfillingId(order.id);
    setError(null);
    setToast(null);
    try {
      const approvedMethod =
        order.listing_category === "bus_ticket"
          ? order.bus_details?.permitted_handover_method
          : order.listing_category === "event_ticket"
            ? order.event_details?.permitted_handover_method
            : "In-person vendor counter pickup";

      await apiFetch(`/api/orders/${order.id}/fulfil`, {
        method: "POST",
        json: {
          handover_code: handoverCode,
          ...(approvedMethod ? { fulfilment_method: approvedMethod } : {}),
          fulfilment_note: notesByOrder[order.id]?.trim() || undefined,
        },
      });
      setToast(
        order.listing_category === "event_ticket" || order.listing_category === "bus_ticket"
          ? `Order ${formatOrderRef(order.id)} is complete and the ticket now belongs to the buyer.`
          : `Pickup confirmed for order ${formatOrderRef(order.id)}.`
      );
      await loadOrders();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : `Could not complete order ${formatOrderRef(order.id)}.`
      );
    } finally {
      setFulfillingId(null);
    }
  };

  const filtered = useMemo(() => {
    if (statusFilter === "all") return orders;
    return orders.filter((o) => o.order_status === statusFilter);
  }, [orders, statusFilter]);

  return (
    <SellerShell
      title="Seller Orders & Handover"
      subtitle="Ask the buyer for their handover code, then confirm the pickup or ticket handover before its deadline."
      actions={
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {confirmDialog}
      {error && (
        <ErrorBanner
          title="Something went wrong"
          message={error}
          onRetry={() => void loadOrders()}
          className="mb-5"
        />
      )}
      {toast && (
        <SuccessToast
          title="Handover confirmed"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {/* Status Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        {FILTER_TABS.map((tab) => {
          const count =
            tab.key === "all"
              ? orders.length
              : orders.filter((o) => o.order_status === tab.key).length;
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              aria-pressed={active}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-white text-[#4B5563] hover:bg-[#F2EFE9]"
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Orders Feed */}
      <div className="mt-5 space-y-4">
        {loading && orders.length === 0 ? (
          <div className="space-y-4 animate-pulse">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-36 rounded-2xl border border-[#E5E0D6] bg-white" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No orders here"
            description="Orders for your food, event tickets or bus seats will appear here."
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          />
        ) : (
          filtered.map((order) => {
            const isConfirmed = order.order_status === "confirmed";
            const isBlocked = Boolean(order.has_blocking_exception);
            const isTicket =
              order.listing_category === "event_ticket" ||
              order.listing_category === "bus_ticket";
            const hasRefundReview = (order.refund_reviews?.length ?? 0) > 0;

            return (
              <article
                key={order.id}
                className={`rounded-2xl border bg-white p-5 ${
                  isBlocked
                    ? "border-[#DC2626] ring-1 ring-[#DC2626]/20"
                    : "border-[#E5E0D6]"
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#162040]">
                        {formatOrderRef(order.id)}
                      </span>
                      <StatusBadge status={order.order_status} size="md" />
                      {order.listing_category && (
                        <CategoryPill category={order.listing_category} size="sm" />
                      )}
                      {isBlocked && <StatusBadge status="open_blocking" size="sm" />}
                      {hasRefundReview && <StatusBadge status="refund_review" size="sm" />}
                    </div>

                    <h2 className="font-display text-lg font-bold text-[#162040]">
                      {order.listing_title || `Listing #${order.listing_id}`}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#4B5563]">
                      <span>
                        Buyer:{" "}
                        <strong className="text-[#162040]">
                          {order.buyer_name || `User #${order.buyer_id}`}
                        </strong>
                        {order.buyer_email && (
                          <span className="ml-1 font-mono text-[#667085]">
                            ({order.buyer_email})
                          </span>
                        )}
                      </span>
                      <span>
                        Quantity:{" "}
                        <strong className="font-mono text-[#162040] tabular-nums">
                          {order.quantity} unit{order.quantity > 1 ? "s" : ""}
                        </strong>
                        {order.unit_labels?.length ? ` (${order.unit_labels.join(", ")})` : ""}
                      </span>
                      <span>
                        Order Total:{" "}
                        <strong className="font-mono text-[#0B7A57] tabular-nums">
                          {formatBDTExact(order.quoted_amount_minor)}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                      {order.order_status === "held" && (
                        <span className="inline-flex items-center gap-1.5 text-[#8A5106]">
                          <span>Hold expires:</span>
                          <CountdownBadge
                            deadline={order.hold_expires_at}
                            serverNow={serverNow}
                            variant="subtle"
                            onExpire={() => void loadOrders()}
                          />
                        </span>
                      )}
                      <span className="text-[#667085]">
                        Handover deadline:{" "}
                        <span className="font-mono font-medium text-[#162040] tabular-nums">
                          {formatDhakaDateTime(order.fulfilment_deadline_at)}
                        </span>
                      </span>
                      {order.fulfilled_at && (
                        <span className="text-[#0B7A57]">
                          Handed over:{" "}
                          <span className="font-mono font-semibold tabular-nums">
                            {formatDhakaDateTime(order.fulfilled_at)}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex flex-col gap-2.5 lg:w-80 lg:items-end">
                    <Link
                      href={`/orders/${order.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                    >
                      <span>View order details</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    {isConfirmed && !isBlocked && (
                      <div className="w-full space-y-2 rounded-xl border border-[#0B7A57]/25 bg-[#E9F7F1]/60 p-3">
                        <label
                          htmlFor={`handover-code-${order.id}`}
                          className="block text-xs font-semibold text-[#162040]"
                        >
                          Buyer&apos;s handover code
                        </label>
                        <input
                          id={`handover-code-${order.id}`}
                          type="text"
                          autoComplete="off"
                          autoCapitalize="characters"
                          maxLength={32}
                          value={codesByOrder[order.id] ?? ""}
                          onChange={(e) =>
                            setCodesByOrder((prev) => ({
                              ...prev,
                              [order.id]: e.target.value.toUpperCase(),
                            }))
                          }
                          className="w-full rounded-md border border-[#0B7A57]/45 bg-white px-2.5 py-2 font-mono text-sm tracking-widest text-[#111827]"
                        />
                        <p className="text-[11px] text-[#065F46]">
                          The buyer sees this code on their order page. Enter it only when you hand
                          over the {isTicket ? "ticket" : "food"}.
                        </p>
                        <input
                          type="text"
                          aria-label={`Optional note for order ${formatOrderRef(order.id)}`}
                          value={notesByOrder[order.id] ?? ""}
                          onChange={(e) =>
                            setNotesByOrder((prev) => ({
                              ...prev,
                              [order.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional note"
                          className="w-full rounded-md border border-[#E5E0D6] bg-white px-2.5 py-1.5 text-xs text-[#111827] placeholder:text-[#667085]"
                        />
                        <button
                          type="button"
                          disabled={
                            fulfillingId === order.id || !(codesByOrder[order.id] ?? "").trim()
                          }
                          onClick={() => void handleFulfil(order)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B7A57] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#096347] disabled:opacity-60 cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {fulfillingId === order.id
                              ? "Confirming..."
                              : isTicket
                                ? "Confirm ticket handover"
                                : "Confirm pickup"}
                          </span>
                        </button>
                        {isTicket && (
                          <p className="text-[11px] text-[#065F46]">
                            The ticket moves to the buyer once you confirm.
                          </p>
                        )}
                      </div>
                    )}

                    {isConfirmed && isBlocked && (
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DC2626]/50 bg-[#FDECEC] px-4 py-2.5 text-xs font-semibold text-[#B91C1C] cursor-not-allowed"
                      >
                        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                        <span>Paused for admin review</span>
                      </button>
                    )}

                    {order.order_status === "fulfilled" && (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B7A57]/30 bg-[#E9F7F1] px-3 py-1.5 text-xs font-semibold text-[#0B7A57]">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        <span>{formatHandoverMethod(order.fulfilment_method || "Handed over")}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* SRS D6 Blocking Exception Detailed Notice */}
                {isBlocked && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#DC2626] bg-[#FDECEC] p-3.5 text-xs text-[#991B1B]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-[#B91C1C]">
                        Handover paused
                      </p>
                      <p className="mt-0.5">
                        An administrator is reviewing a report about this order. You can hand it
                        over once the review is cleared.
                      </p>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </SellerShell>
  );
}
