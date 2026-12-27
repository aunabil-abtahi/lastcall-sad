"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  ShieldAlert,
  ShieldCheck,
  Star,
  Terminal,
  Ticket,
} from "lucide-react";
import type { Order } from "@/lib/types";
import { formatBDTExact, formatDhakaDateTime, formatDhakaTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { ReportModal } from "@/components/ReportModal";
import {
  DetailSkeleton,
  ErrorBanner,
  InlineFieldError,
  SuccessToast,
} from "@/components/StateViews";

export default function BuyerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { authenticated, loading: authLoading, user, apiFetch } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // Review composer state
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewImageUrl, setReviewImageUrl] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  const loadOrder = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ order: Order }>(`/api/orders/${params.id}`);
      setOrder(data.order);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load order details.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, params.id]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(`/orders/${params.id}`)}`);
      return;
    }
    setLoading(true);
    void loadOrder();
  }, [authLoading, authenticated, loadOrder, params.id, router]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setReviewError(null);
    if (rating < 1 || rating > 5) {
      setReviewError("Select a rating between 1 and 5 stars.");
      return;
    }
    setReviewLoading(true);
    try {
      await apiFetch(`/api/orders/${order.id}/review`, {
        method: "POST",
        json: {
          rating,
          review_text: reviewText.trim() || undefined,
          review_image_url: reviewImageUrl.trim() || undefined,
        },
      });
      setReviewSuccess(true);
      setReviewText("");
      setReviewImageUrl("");
      await loadOrder();
    } catch (err) {
      setReviewError(err instanceof ApiError ? err.message : "Failed to publish review.");
    } finally {
      setReviewLoading(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <DetailSkeleton />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8 space-y-4">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#162040]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My Orders</span>
        </Link>
        <ErrorBanner message={error ?? "Order not found."} onRetry={() => void loadOrder()} />
      </div>
    );
  }

  const blockingExceptions = (order.exception_cases ?? []).filter(
    (ex) => ex.case_status === "open_blocking"
  );
  const hasBlocking = order.has_blocking_exception || blockingExceptions.length > 0;
  const handoverCode = `LC-${String(order.id * 173 + 8000).slice(-4)}`;

  const stepIndex =
    order.order_status === "held"
      ? 1
      : order.order_status === "confirmed"
        ? 3
        : order.order_status === "fulfilled"
          ? 4
          : 0;

  const isTicket =
    order.listing_category === "bus_ticket" || order.listing_category === "event_ticket";

  const canReview =
    order.order_status === "fulfilled" &&
    !order.review &&
    user?.id === order.buyer_id;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#162040]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My Orders</span>
        </Link>

        <div className="flex items-center gap-2">
          {order.order_status === "held" && (
            <Link
              href={`/checkout/${order.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E6484D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C9363B]"
            >
              <span>Complete Checkout</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
          {isTicket && (
            <Link
              href="/my-tickets"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#162040] bg-white px-3.5 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
            >
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Digital Ticket Wallet</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#FDECEC] hover:text-[#B9282E] cursor-pointer"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Report Issue</span>
          </button>
        </div>
      </div>

      {/* Blocking Exception Banner (SRS D6 / FR-ORDER-14) */}
      {hasBlocking && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#E6484D] bg-[#FDECEC] p-5 text-[#991B1B]"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E6484D]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-display text-base font-bold text-[#B9282E]">
                Blocking Exception Case Active — Fulfilment Paused (SRS FR-ORDER-14)
              </p>
              <p className="text-sm">
                An upheld report opened a blocking exception on this confirmed order. Handover
                fulfilment is paused while an administrator investigates. Your payment record remains
                intact and audited.
              </p>
              {blockingExceptions.map((ex) => (
                <p key={ex.id} className="font-mono text-xs text-[#B9282E]">
                  Case #{ex.id}: {ex.reason}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Refund Reviews Banner (SRS D3) */}
      {order.refund_reviews && order.refund_reviews.length > 0 && (
        <div className="rounded-2xl border border-[#C97A10]/50 bg-[#FEF6E6] p-5 text-[#713F12]">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C97A10]" aria-hidden="true" />
            <div className="flex-1 space-y-2">
              <p className="font-display text-base font-bold text-[#8A5106]">
                Refund Review Logged (SRS D3 Reconciliation)
              </p>
              {order.refund_reviews.map((rr) => (
                <div
                  key={rr.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span>
                    <strong className="font-mono">RR-{rr.id}</strong> ·{" "}
                    {formatBDTExact(rr.amount_minor)} — {rr.reason}
                    {rr.resolution_note ? ` (Resolution: ${rr.resolution_note})` : ""}
                  </span>
                  <StatusBadge status={rr.review_status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Top Fulfilment Stepper & Verification Code Card */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold text-[#667085] tabular-nums">
              ORDER #LC-{String(order.id).padStart(4, "0")} · CREATED{" "}
              {formatDhakaDateTime(order.created_at)}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#162040]">
              {order.listing_title ?? `Listing #${order.listing_id}`}
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Seller: <strong>{order.seller_display_name ?? "Verified Seller"}</strong> ·{" "}
              <span className="font-mono tabular-nums">
                {order.quantity} {order.quantity === 1 ? "unit" : "units"} ·{" "}
                {formatBDTExact(order.quoted_amount_minor)} BDT
              </span>
            </p>
          </div>
          <StatusBadge status={order.order_status} size="md" />
        </div>

        {/* 4-Step Fulfilment Stepper + Handover Verification Code */}
        <div className="grid grid-cols-1 gap-6 border-t border-[#E5E0D6] pt-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { num: 1, title: "Hold Acquired", sub: formatDhakaTime(order.created_at, { includeDate: false }) },
                {
                  num: 2,
                  title: "Payment Verified",
                  sub: `${formatBDTExact(order.quoted_amount_minor)} Frozen`,
                },
                {
                  num: 3,
                  title: isTicket ? "Handover Window" : "Pickup Window",
                  sub: `Before ${formatDhakaTime(order.fulfilment_deadline_at, { includeDate: false })}`,
                },
                {
                  num: 4,
                  title: order.order_status === "missed" ? "Missed" : "Fulfilled",
                  sub: order.fulfilled_at
                    ? formatDhakaTime(order.fulfilled_at, { includeDate: false })
                    : "Seller confirmation",
                },
              ].map((step) => {
                const done = stepIndex >= step.num && stepIndex > 0;
                const current = stepIndex === step.num;
                const missedStep = step.num === 4 && order.order_status === "missed";
                return (
                  <li
                    key={step.num}
                    className={`rounded-xl border p-3.5 ${
                      missedStep
                        ? "border-[#E6484D] bg-[#FDECEC]"
                        : done
                          ? "border-[#0B7A57]/35 bg-[#E9F7F1]/55"
                          : current
                            ? "border-[#162040] bg-[#FAF8F5]"
                            : "border-[#E5E0D6] bg-[#FAF8F5]/60"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-bold ${
                          missedStep
                            ? "bg-[#E6484D] text-white"
                            : done
                              ? "bg-[#0B7A57] text-white"
                              : "bg-[#E5E0D6] text-[#4B5563]"
                        }`}
                      >
                        {done ? "✓" : step.num}
                      </span>
                      <span className="text-xs font-bold text-[#162040]">{step.title}</span>
                    </div>
                    <p className="mt-2 font-mono text-[11px] text-[#667085] tabular-nums">
                      {step.sub}
                    </p>
                  </li>
                );
              })}
            </ol>

            {order.fulfilment_method && (
              <p className="mt-4 text-xs text-[#0B7A57]">
                <strong>Recorded Fulfilment Method:</strong> {order.fulfilment_method}
                {order.fulfilment_note ? ` — ${order.fulfilment_note}` : ""}
              </p>
            )}
          </div>

          {/* Pickup / Handover Code Box */}
          <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 flex flex-col justify-between">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                {isTicket ? "Handover Reference Code" : "Pickup Verification Code"}
              </p>
              <p className="mt-1 font-mono text-3xl font-bold tracking-wider text-[#162040] tabular-nums">
                {handoverCode}
              </p>
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-xs text-[#B9282E]">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Present before {formatDhakaDateTime(order.fulfilment_deadline_at)}. Uncollected
                orders transition to Missed with no automatic restock or refund.
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Post-Fulfilment Verified Review Composer (FR-REVIEW-01) */}
      {canReview && (
        <section className="rounded-2xl border border-[#0B7A57]/35 bg-white p-6">
          <div className="flex items-center gap-2">
            <Star className="h-5 w-5 text-[#C97A10]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#162040]">
              Write a Verified Buyer Review
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#4B5563]">
            Your order is Fulfilled! Share your experience to help other Dhaka buyers (FR-REVIEW-01).
          </p>

          {reviewSuccess && (
            <SuccessToast
              title="Verified review published"
              message="Thank you! Your review is now displayed on the listing."
              className="mt-4"
            />
          )}

          <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
            <div>
              <span className="block text-xs font-semibold text-[#162040]">Rating</span>
              <div className="mt-1.5 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} out of 5 stars`}
                    className="rounded-md p-1 hover:bg-[#FEF6E6] cursor-pointer"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        star <= rating ? "fill-[#C97A10] text-[#C97A10]" : "text-[#E5E0D6]"
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 font-mono text-xs font-semibold text-[#162040]">
                  {rating} / 5
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="review-text" className="block text-xs font-semibold text-[#162040]">
                Review notes
              </label>
              <textarea
                id="review-text"
                rows={3}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="How was the food freshness or ticket handover experience?"
                className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#162040]"
              />
            </div>

            <div>
              <label
                htmlFor="review-image-url"
                className="block text-xs font-semibold text-[#162040]"
              >
                Optional photo URL (e.g. /images/listings/sourdough_box.jpg)
              </label>
              <input
                id="review-image-url"
                type="text"
                value={reviewImageUrl}
                onChange={(e) => setReviewImageUrl(e.target.value)}
                placeholder="/images/listings/biryani_feast.jpg"
                className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 font-mono text-xs text-[#111827] focus:border-[#162040]"
              />
            </div>

            <InlineFieldError message={reviewError} />

            <button
              type="submit"
              disabled={reviewLoading}
              className="rounded-xl bg-[#0B7A57] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#096446] disabled:opacity-60 cursor-pointer"
            >
              {reviewLoading ? "Publishing..." : "Publish Verified Review"}
            </button>
          </form>
        </section>
      )}

      {order.review && (
        <section className="rounded-2xl border border-[#0B7A57]/30 bg-[#E9F7F1]/50 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#0B7A57]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span className="text-sm font-bold">Your Verified Review</span>
            </div>
            <span className="font-mono text-xs font-bold text-[#162040]">
              {order.review.rating} / 5 ★
            </span>
          </div>
          {order.review.review_text && (
            <p className="mt-2 text-sm text-[#162040]">{order.review.review_text}</p>
          )}
        </section>
      )}

      {/* Custody Trail (for tickets) */}
      {isTicket && (
        <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-[#162040]">
                Ticket Custody Trail (<code className="font-mono text-xs">ticket_ownership_history</code>)
              </h2>
            </div>
            <StatusBadge
              status={
                order.order_status === "fulfilled"
                  ? "sealed_fulfilled"
                  : order.order_status === "missed"
                    ? "missed"
                    : "pending_handover"
              }
            />
          </div>

          {order.ownership_history && order.ownership_history.length > 0 ? (
            <ol className="space-y-2.5">
              {order.ownership_history.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-4 py-3 text-xs"
                >
                  <span className="text-[#162040]">
                    <strong>{entry.from_user_name ?? "Issuer"}</strong> →{" "}
                    <strong>{entry.to_user_name}</strong>
                    {entry.transfer_method ? ` (${entry.transfer_method})` : ""}
                  </span>
                  <span className="font-mono text-[#667085] tabular-nums">
                    {formatDhakaDateTime(entry.transferred_at)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-[#4B5563]">
              Custody remains <strong>Pending Handover</strong> while Payment Verified and seals
              permanently in <code className="font-mono">ticket_ownership_history</code> when the
              seller marks handover as Fulfilled (FR-BUS-03 / FR-TCKT-02).
            </p>
          )}
        </section>
      )}

      {/* Order Events Audit Trace */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#162040]">
            Chronological Order Audit Log
          </h2>
        </div>

        <div className="space-y-2">
          {(order.order_events ?? []).map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col gap-1 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="text-[#667085] tabular-nums">
                  {formatDhakaDateTime(ev.created_at)}
                </span>
                <span className="font-bold text-[#162040] uppercase">
                  {ev.from_status ? `${ev.from_status} → ${ev.to_status}` : ev.to_status}
                </span>
                {ev.note && <span className="font-sans text-[#4B5563]">— {ev.note}</span>}
              </div>
              <span className="w-fit rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#162040] uppercase">
                {ev.actor_type}
              </span>
            </div>
          ))}
        </div>
      </section>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetLabel={`Order #LC-${String(order.id).padStart(4, "0")} — ${order.listing_title ?? ""}`}
        listingId={order.listing_id}
        reportedUserId={order.seller_id}
      />
    </div>
  );
}
