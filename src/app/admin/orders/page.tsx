"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CategoryPill } from "@/components/CategoryPill";
import {
  EmptyState,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { formatBDTExact, formatDhakaDateTime } from "@/lib/format";
import type { ExceptionCase, Order, RefundReview } from "@/lib/types";
import { AdminShell } from "../_components/AdminShell";

type AdminOrdersTab = "exceptions" | "refunds" | "orders";

interface AdminOrdersResponse {
  orders: Order[];
  refundReviews: RefundReview[];
  exceptionCases: ExceptionCase[];
  serverNow: string;
}

function AdminOrdersInner() {
  const searchParams = useSearchParams();
  const { apiFetch } = useAuth();

  const initialTab = useMemo<AdminOrdersTab>(() => {
    const t = searchParams.get("tab");
    if (t === "exceptions" || t === "refunds" || t === "orders") return t;
    return "exceptions";
  }, [searchParams]);

  const [activeTab, setActiveTab] = useState<AdminOrdersTab>(initialTab);
  const [data, setData] = useState<AdminOrdersResponse | null>(null);
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = orderStatusFilter
        ? `?status=${encodeURIComponent(orderStatusFilter)}`
        : "";
      const res = await apiFetch<AdminOrdersResponse>(`/api/admin/orders${qs}`);
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load Admin orders, refund reviews, and exception cases."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, orderStatusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resolveException = async (
    exc: ExceptionCase,
    caseStatus: "resolved_allow_fulfilment" | "resolved_cancelled"
  ) => {
    const key = `exc-${exc.id}`;
    const note = (notes[key] ?? "").trim();
    if (note.length < 3) {
      setError("Enter a clear resolution note (min 3 characters) to record in the audit trail.");
      return;
    }
    setBusyKey(key);
    setError(null);
    setToast(null);
    try {
      await apiFetch(`/api/admin/exceptions/${exc.id}/resolve`, {
        method: "POST",
        json: {
          case_status: caseStatus,
          resolution_note: note,
        },
      });
      setToast(
        caseStatus === "resolved_allow_fulfilment"
          ? `Exception Case #EXC-${exc.id} cleared — Order #ORD-${exc.order_id} fulfilment unblocked before deadline.`
          : `Exception Case #EXC-${exc.id} resolved as cancelled — Order #ORD-${exc.order_id} cancelled with ZERO unit auto-restock (FR-LIST-08).`
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not resolve blocking exception case."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const resolveRefund = async (
    rr: RefundReview,
    reviewStatus: "approved" | "rejected" | "resolved"
  ) => {
    const key = `rr-${rr.id}`;
    const note = (notes[key] ?? "").trim();
    if (note.length < 3) {
      setError("Enter a clear resolution note (min 3 characters) for refund reconciliation.");
      return;
    }
    setBusyKey(key);
    setError(null);
    setToast(null);
    try {
      await apiFetch(`/api/admin/refund-reviews/${rr.id}/resolve`, {
        method: "POST",
        json: {
          review_status: reviewStatus,
          resolution_note: note,
        },
      });
      setToast(
        `Refund Review #RR-${rr.id} (Order #ORD-${rr.order_id}) marked ${reviewStatus.toUpperCase()} — zero auto-restock verified (SRS D3 / FR-LIST-08).`
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not resolve late-success refund review."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const openExceptionsCount = (data?.exceptionCases ?? []).filter(
    (e) => e.case_status === "open_blocking"
  ).length;
  const pendingRefundsCount = (data?.refundReviews ?? []).filter(
    (r) => r.review_status === "pending_review"
  ).length;

  return (
    <AdminShell
      title="Orders, Late-Success Refunds (D3) & Blocking Exceptions (D6)"
      subtitle="Resolve blocking exception cases on paid orders, reconcile late/excess verified payments with zero auto-restock, and audit all marketplace orders."
      actions={
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {/* Tab Switcher */}
      <div className="mb-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("exceptions")}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
            activeTab === "exceptions"
              ? "border-[#162040] bg-[#162040] text-white"
              : "border-[#E6484D]/45 bg-[#FDECEC] text-[#B9282E] hover:bg-[#FBD8D8]"
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Blocking Exceptions (SRS D6)</span>
          <span className="rounded-full bg-black/15 px-2 py-0.5 font-mono text-[10px] tabular-nums">
            {openExceptionsCount} open
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("refunds")}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
            activeTab === "refunds"
              ? "border-[#162040] bg-[#162040] text-white"
              : "border-[#C97A10]/45 bg-[#FEF6E6] text-[#8A5106] hover:bg-[#FDEBC8]"
          }`}
        >
          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Late-Success Refund Reviews (SRS D3)</span>
          <span className="rounded-full bg-black/15 px-2 py-0.5 font-mono text-[10px] tabular-nums">
            {pendingRefundsCount} pending
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("orders")}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
            activeTab === "orders"
              ? "border-[#162040] bg-[#162040] text-white"
              : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
          }`}
        >
          <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
          <span>All Platform Orders</span>
          <span className="rounded-full bg-black/10 px-2 py-0.5 font-mono text-[10px] tabular-nums">
            {data?.orders.length ?? 0}
          </span>
        </button>
      </div>

      {error && <ErrorBanner message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Reconciliation Recorded"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {/* ================= TAB 1: BLOCKING EXCEPTION CASES (D6) ================= */}
      {activeTab === "exceptions" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E6484D]/45 bg-[#FDECEC] p-4 text-xs text-[#7F1D1D]">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#B9282E]">
              SRS D6 INVARIANT · FR-ADMIN-06 / FR-ORDER-14
            </p>
            <p className="mt-1">
              An <code className="font-mono font-semibold">open_blocking</code> exception case
              prevents seller fulfilment without reversing original payment or erasing completed
              fulfilment history. Cancelling an unfulfilled order never restocks its{" "}
              <code className="font-mono font-semibold">sold</code> sale_unit (`FR-LIST-08`).
            </p>
          </div>

          {loading ? (
            <div className="h-44 animate-pulse rounded-2xl border border-[#E5E0D6] bg-white" />
          ) : (data?.exceptionCases ?? []).length === 0 ? (
            <EmptyState
              title="No exception cases recorded"
              description="Blocking exception cases open automatically when an administrator upholds a listing report affecting a paid order (SRS D6)."
              icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            />
          ) : (
            (data?.exceptionCases ?? []).map((exc) => {
              const key = `exc-${exc.id}`;
              const isOpen = exc.case_status === "open_blocking";
              return (
                <article
                  key={exc.id}
                  className={`rounded-2xl border bg-white p-5 ${
                    isOpen ? "border-[#E6484D]" : "border-[#E5E0D6]"
                  }`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#162040]">
                          #EXC-{exc.id} · Order #ORD-{exc.order_id}
                        </span>
                        <StatusBadge status={exc.case_status} size="md" />
                        {exc.order_status && <StatusBadge status={exc.order_status} size="sm" />}
                        {exc.report_id && (
                          <span className="rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[11px] text-[#4B5563]">
                            Report #RPT-{exc.report_id}
                          </span>
                        )}
                      </div>
                      <h2 className="font-display text-base font-bold text-[#162040]">
                        {exc.listing_title || `Order #${exc.order_id}`}
                      </h2>
                      <p className="text-xs text-[#4B5563]">
                        Buyer: <strong className="text-[#162040]">{exc.buyer_name}</strong> ·
                        Opened by {exc.opened_by_name || `Admin #${exc.opened_by}`} ·{" "}
                        <span className="font-mono tabular-nums">
                          {formatDhakaDateTime(exc.created_at)}
                        </span>
                      </p>
                      <p className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827]">
                        <strong>Reason:</strong> {exc.reason}
                      </p>
                      {exc.resolution_note && (
                        <p className="text-xs text-[#065F46]">
                          <strong>Resolution ({exc.resolved_by_name}):</strong>{" "}
                          {exc.resolution_note}
                        </p>
                      )}
                    </div>

                    {isOpen && (
                      <div className="flex flex-col gap-2 lg:w-80">
                        <textarea
                          rows={2}
                          value={notes[key] ?? ""}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          placeholder="Mandatory resolution audit note..."
                          className="w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() =>
                              void resolveException(exc, "resolved_allow_fulfilment")
                            }
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B7A57] px-3 py-2 text-xs font-semibold text-white hover:bg-[#096347] disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Allow Fulfilment</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === key || exc.order_status === "fulfilled"}
                            onClick={() => void resolveException(exc, "resolved_cancelled")}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E6484D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#C8373C] disabled:opacity-50 cursor-pointer"
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Cancel Order</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* ================= TAB 2: LATE-SUCCESS REFUND REVIEWS (D3) ================= */}
      {activeTab === "refunds" && (
        <div className="space-y-4">
          {/* Zero Auto-Restock Guarantee Callout (SRS D3 / FR-PAY-08 / FR-LIST-08) */}
          <div className="rounded-xl border border-[#C97A10]/45 bg-[#FEF6E6] p-4 text-xs text-[#713F12]">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#8A5106]" aria-hidden="true" />
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#8A5106]">
                  ZERO AUTO-RESTOCK GUARANTEE · SRS D3 / FR-PAY-08 / FR-LIST-08
                </p>
                <p className="mt-1">
                  Distinct verified payments arriving at/after hold expiry or after order closure
                  enter <code className="font-mono font-semibold">refund_reviews</code> without
                  altering order status or stealing unit allocation. Resolving a refund review{" "}
                  <strong>never automatically restocks</strong> any{" "}
                  <code className="font-mono font-semibold">sold</code> sale_unit.
                </p>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="h-44 animate-pulse rounded-2xl border border-[#E5E0D6] bg-white" />
          ) : (data?.refundReviews ?? []).length === 0 ? (
            <EmptyState
              title="No late-success refund reviews"
              description="Use the Academic Payment Simulator (Late Success → Refund Review) during checkout to test and reconcile an unapplied verified payment here."
              icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
            />
          ) : (
            (data?.refundReviews ?? []).map((rr) => {
              const key = `rr-${rr.id}`;
              const isPending = rr.review_status === "pending_review";
              return (
                <article
                  key={rr.id}
                  className="rounded-2xl border border-[#E5E0D6] bg-white p-5"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#162040]">
                          #RR-{rr.id} · Order #ORD-{rr.order_id} · Attempt #{rr.payment_attempt_id}
                        </span>
                        <StatusBadge status={rr.review_status} size="md" />
                        {rr.order_status && <StatusBadge status={rr.order_status} size="sm" />}
                      </div>
                      <div className="flex flex-wrap items-baseline gap-3">
                        <h2 className="font-display text-base font-bold text-[#162040]">
                          {rr.listing_title || `Order #${rr.order_id}`}
                        </h2>
                        <span className="font-mono text-base font-bold text-[#B9282E] tabular-nums">
                          {formatBDTExact(rr.amount_minor)} {rr.currency}
                        </span>
                      </div>
                      <p className="text-xs text-[#4B5563]">
                        Buyer: <strong className="text-[#162040]">{rr.buyer_name}</strong> · Logged{" "}
                        <span className="font-mono tabular-nums">
                          {formatDhakaDateTime(rr.created_at)}
                        </span>
                      </p>
                      <p className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827]">
                        <strong>Capture Reason:</strong> {rr.reason}
                      </p>
                      {rr.resolution_note && (
                        <p className="text-xs text-[#065F46]">
                          <strong>Resolution ({rr.reviewer_name}):</strong> {rr.resolution_note}
                        </p>
                      )}
                    </div>

                    {isPending && (
                      <div className="flex flex-col gap-2 lg:w-80">
                        <textarea
                          rows={2}
                          value={notes[key] ?? ""}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          placeholder="Reconciliation note (e.g., Sandbox late-callback refund verified, zero restock)..."
                          className="w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() => void resolveRefund(rr, "approved")}
                            className="rounded-lg bg-[#0B7A57] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#096347] disabled:opacity-50 cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() => void resolveRefund(rr, "resolved")}
                            className="rounded-lg bg-[#162040] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#1E2954] disabled:opacity-50 cursor-pointer"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() => void resolveRefund(rr, "rejected")}
                            className="rounded-lg bg-[#E6484D] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#C8373C] disabled:opacity-50 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* ================= TAB 3: ALL PLATFORM ORDERS ================= */}
      {activeTab === "orders" && (
        <div className="rounded-2xl border border-[#E5E0D6] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D6] p-4">
            <h2 className="font-display text-base font-bold text-[#162040]">
              Platform Orders Ledger
            </h2>
            <select
              aria-label="Filter orders by status"
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#162040]"
            >
              <option value="">All Order Statuses</option>
              <option value="held">Held</option>
              <option value="confirmed">Payment Verified (Confirmed)</option>
              <option value="fulfilled">Fulfilled</option>
              <option value="missed">Missed</option>
              <option value="declined">Declined</option>
              <option value="expired">Expired</option>
              <option value="voided">Voided</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {loading ? (
            <div className="h-52 animate-pulse p-4" />
          ) : (data?.orders ?? []).length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No orders match this status"
                description="Orders created across the Dhaka marketplace will appear here."
                icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E0D6] bg-[#FAF8F5] font-mono text-[11px] uppercase tracking-wider text-[#667085]">
                    <th className="px-4 py-3 font-semibold">Order</th>
                    <th className="px-4 py-3 font-semibold">Listing &amp; Category</th>
                    <th className="px-4 py-3 font-semibold">Buyer / Seller</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Deadline (+06:00)</th>
                    <th className="px-4 py-3 text-right font-semibold">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D6]">
                  {(data?.orders ?? []).map((o) => (
                    <tr key={o.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-4 py-3 font-mono font-bold text-[#162040]">
                        #ORD-{o.id}
                        <span className="block text-[10px] font-normal text-[#667085]">
                          Qty {o.quantity}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="max-w-[210px] truncate font-semibold text-[#162040]">
                          {o.listing_title || `Listing #${o.listing_id}`}
                        </p>
                        {o.listing_category && (
                          <div className="mt-1">
                            <CategoryPill category={o.listing_category} size="sm" />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#4B5563]">
                        <p className="font-medium text-[#162040]">
                          Buyer: {o.buyer_name || `#${o.buyer_id}`}
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          Seller: {o.seller_display_name || `#${o.seller_id}`}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge status={o.order_status} />
                          {o.has_blocking_exception && <StatusBadge status="open_blocking" />}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#162040] tabular-nums">
                        {formatBDTExact(o.quoted_amount_minor)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#667085] tabular-nums">
                        {formatDhakaDateTime(o.fulfilment_deadline_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/orders/${o.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E5E0D6] bg-white px-2.5 py-1 font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                        >
                          <span>Audit</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8">
          <div className="h-96 animate-pulse rounded-2xl border border-[#E5E0D6] bg-white" />
        </div>
      }
    >
      <AdminOrdersInner />
    </Suspense>
  );
}
