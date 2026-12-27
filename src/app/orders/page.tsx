"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock,
  Package,
  ShieldAlert,
  Ticket,
} from "lucide-react";
import type { Order } from "@/lib/types";
import { formatBDT, formatDhakaTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CategoryPill } from "@/components/CategoryPill";
import { CountdownBadge } from "@/components/CountdownBadge";
import { StatusBadge } from "@/components/StatusBadge";
import {
  EmptyState,
  ErrorBanner,
  ListingGridSkeleton,
} from "@/components/StateViews";

type OrderTab = "all" | "active" | "fulfilled" | "closed";

export default function BuyerOrdersPage() {
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]);
  const [serverNow, setServerNow] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<OrderTab>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ orders: Order[]; serverNow: string }>(
        "/api/orders?scope=buyer"
      );
      setOrders(data.orders ?? []);
      setServerNow(data.serverNow);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load your orders.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push("/login?next=/orders");
      return;
    }
    setLoading(true);
    void loadOrders();
  }, [authLoading, authenticated, loadOrders, router]);

  const counts = useMemo(() => {
    const active = orders.filter((o) => o.order_status === "held" || o.order_status === "confirmed").length;
    const fulfilled = orders.filter((o) => o.order_status === "fulfilled").length;
    const closed = orders.filter((o) =>
      ["missed", "declined", "expired", "voided", "cancelled"].includes(o.order_status)
    ).length;
    return { all: orders.length, active, fulfilled, closed };
  }, [orders]);

  const filtered = useMemo(() => {
    if (tab === "active") {
      return orders.filter((o) => o.order_status === "held" || o.order_status === "confirmed");
    }
    if (tab === "fulfilled") {
      return orders.filter((o) => o.order_status === "fulfilled");
    }
    if (tab === "closed") {
      return orders.filter((o) =>
        ["missed", "declined", "expired", "voided", "cancelled"].includes(o.order_status)
      );
    }
    return orders;
  }, [orders, tab]);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#667085] uppercase">
            Bangladesh (BST) · +06:00 · Verified Buyer Ledger
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            My Orders &amp; Reservations
          </h1>
        </div>

        <Link
          href="/my-tickets"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#162040] bg-white px-4 py-2.5 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9]"
        >
          <Ticket className="h-4 w-4" aria-hidden="true" />
          <span>Open Digital Ticket Wallet</span>
        </Link>
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Order status filters"
        className="mt-6 flex flex-wrap items-center gap-2"
      >
        {(
          [
            { key: "all", label: "All Orders", count: counts.all },
            { key: "active", label: "Active & Held", count: counts.active },
            { key: "fulfilled", label: "Fulfilled", count: counts.fulfilled },
            { key: "closed", label: "Missed & Closed", count: counts.closed },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
              }`}
            >
              <span>{item.label}</span>
              <span
                className={`font-mono tabular-nums ${
                  active ? "text-white/80" : "text-[#667085]"
                }`}
              >
                ({item.count})
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {error ? (
          <ErrorBanner
            message={error}
            onRetry={() => {
              setLoading(true);
              void loadOrders();
            }}
          />
        ) : loading || authLoading ? (
          <ListingGridSkeleton count={4} columns={2} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Package className="h-5 w-5" />}
            title="No orders in this view"
            description="Reserve a closing-hour surplus meal or an admin-verified Event or Intercity Bus seat to see your live orders here."
            actionLabel="Explore Live Marketplace"
            actionHref="/"
          />
        ) : (
          <div className="space-y-4">
            {filtered.map((order) => {
              const isHeld = order.order_status === "held";
              const isTicket =
                order.listing_category === "bus_ticket" ||
                order.listing_category === "event_ticket";

              return (
                <article
                  key={order.id}
                  className="rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-all hover:border-[#162040]/35"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#667085] tabular-nums">
                          #LC-{String(order.id).padStart(4, "0")}
                        </span>
                        {order.listing_category && (
                          <CategoryPill category={order.listing_category} size="sm" />
                        )}
                        <StatusBadge status={order.order_status} />
                        {order.has_blocking_exception && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#E6484D] bg-[#FDECEC] px-2 py-0.5 text-[11px] font-semibold text-[#B9282E]">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            Blocking Exception (D6)
                          </span>
                        )}
                      </div>

                      <h2 className="font-display text-lg font-bold text-[#162040]">
                        {order.listing_title ?? `Listing #${order.listing_id}`}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5563]">
                        <span>Seller: {order.seller_display_name ?? "Verified Seller"}</span>
                        <span className="font-mono tabular-nums">
                          Qty: {order.quantity} {order.quantity === 1 ? "unit" : "units"}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                          Deadline: {formatDhakaTime(order.fulfilment_deadline_at)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-row items-center justify-between gap-4 border-t border-[#E5E0D6] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                      <div className="sm:text-right">
                        <p className="text-[11px] text-[#667085]">Frozen Total</p>
                        <p className="font-mono text-xl font-bold text-[#162040] tabular-nums">
                          {formatBDT(order.quoted_amount_minor)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isHeld && (
                          <>
                            <CountdownBadge
                              deadline={order.hold_expires_at}
                              serverNow={serverNow}
                              variant="coral"
                              compact
                            />
                            <Link
                              href={`/checkout/${order.id}`}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E6484D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C9363B]"
                            >
                              <span>Pay Now</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </>
                        )}

                        {!isHeld && isTicket && order.order_status !== "declined" && order.order_status !== "expired" && (
                          <Link
                            href="/my-tickets"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                          >
                            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Wallet Pass</span>
                          </Link>
                        )}

                        <Link
                          href={`/orders/${order.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#162040] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E2954]"
                        >
                          <span>Order Details</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
