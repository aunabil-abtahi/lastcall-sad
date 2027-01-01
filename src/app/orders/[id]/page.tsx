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
import { formatBDTExact, formatDhakaDateTime, formatDhakaTime, formatHandoverMethod, stripRequirementCodes } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { ReportModal } from "@/components/ReportModal";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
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
  const [reviewImage, setReviewImage] = useState<File | null>(null);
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
      const form = new FormData();
      form.append("rating", String(rating));
      if (reviewText.trim()) form.append("review_text", reviewText.trim());
      if (reviewImage) form.append("review_image", reviewImage);
      await apiFetch(`/api/orders/${order.id}/review`, { method: "POST", body: form });
      setReviewSuccess(true);
      setReviewText("");
      setReviewImage(null);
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
  const isPaid = ["confirmed", "fulfilled", "missed"].includes(order.order_status);
  const isOpen = order.order_status === "held" || order.order_status === "confirmed";

  // How many steps are finished; the next one is highlighted while the order is open
  const stepsDone =
    order.order_status === "fulfilled" ? 4 : isPaid ? 2 : order.order_status === "held" ? 1 : 0;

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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9A3412]"
            >
              <span>Complete Checkout</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
          {isTicket && isPaid && (
            <Link
              href="/my-tickets"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#162040] bg-white px-3.5 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
            >
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ticket Wallet</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#FDECEC] hover:text-[#B91C1C] cursor-pointer"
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
          className="rounded-2xl border-2 border-[#DC2626] bg-[#FDECEC] p-5 text-[#991B1B]"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-display text-base font-bold text-[#B91C1C]">
                Handover Paused for Admin Review
              </p>
              <p className="text-sm">
                An administrator is looking into a report about this order. Please do not hand over
                or collect anything until it is settled. Your payment is safely recorded.
              </p>
              {blockingExceptions.map((ex) => (
                <p key={ex.id} className="font-mono text-xs text-[#B91C1C]">
                  Case #{ex.id}: {stripRequirementCodes(ex.reason)}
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
                Refund Review
              </p>
              {order.refund_reviews.map((rr) => (
                <div
                  key={rr.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span>
                    <strong className="font-mono">RR-{rr.id}</strong> ·{" "}
                    {formatBDTExact(rr.amount_minor)} — {stripRequirementCodes(rr.reason)}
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
            <p className="mt-1 text-sm text-[#52525B]">
              Seller: <strong>{order.seller_display_name ?? "—"}</strong> ·{" "}
              <span className="font-mono tabular-nums">
                {order.quantity} {order.quantity === 1 ? "unit" : "units"} · Order Total:{" "}
                {formatBDTExact(order.quoted_amount_minor)}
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
                { num: 1, title: "Reserved", sub: formatDhakaTime(order.created_at, { includeDate: false }) },
                {
                  num: 2,
                  title: isPaid ? "Paid" : "Payment",
                  sub: isPaid
                    ? formatBDTExact(order.quoted_amount_minor)
                    : order.order_status === "held"
                      ? `${formatBDTExact(order.quoted_amount_minor)} due`
                      : "Not completed",
                },
                {
                  num: 3,
                  title: isTicket ? "Handover Deadline" : "Pickup Deadline",
                  sub: formatDhakaDateTime(order.fulfilment_deadline_at),
                },
                {
                  num: 4,
                  title: order.order_status === "missed" ? "Missed" : "Completed",
                  sub: order.fulfilled_at
                    ? formatDhakaDateTime(order.fulfilled_at)
                    : order.order_status === "missed"
                      ? "Not collected in time"
                      : "Confirmed by seller",
                },
              ].map((step) => {
                const done = step.num <= stepsDone;
                const current = isOpen && step.num === stepsDone + 1;
                const missedStep = step.num === 4 && order.order_status === "missed";
                return (
                  <li
                    key={step.num}
                    className={`rounded-xl border p-3.5 ${
                      missedStep
                        ? "border-[#DC2626] bg-[#FDECEC]"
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
                            ? "bg-[#DC2626] text-white"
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
                <strong>Handed over by:</strong> {formatHandoverMethod(order.fulfilment_method)}
                {order.fulfilment_note ? ` — ${order.fulfilment_note}` : ""}
              </p>
            )}
          </div>

          {/* Pickup / Handover Code Box */}
          <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 flex flex-col justify-between">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                {isTicket ? "Handover Code" : "Pickup Code"}
              </p>
              {order.handover_code ? (
                <p className="mt-1 font-mono text-3xl font-bold tracking-wider text-[#162040] tabular-nums">
                  {order.handover_code}
                </p>
              ) : (
                <p className="mt-1 text-sm text-[#4B5563]">
                  {order.order_status === "held"
                    ? "You get your code after you pay."
                    : order.order_status === "confirmed"
                      ? "Only the buyer can see this code. Ask them for it at handover."
                      : order.order_status === "fulfilled"
                        ? "Used. This order is complete."
                        : "No code, because this order is closed."}
                </p>
              )}
            </div>
            {order.handover_code && (
              <p className="mt-3 flex items-start gap-1.5 text-xs text-[#B91C1C]">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Give this to the seller only when you receive your{" "}
                  {isTicket ? "ticket" : "food"}, before{" "}
                  {formatDhakaDateTime(order.fulfilment_deadline_at)}. Orders not collected in time
                  are marked Missed and are not refunded automatically.
                </span>
              </p>
            )}
          </div>
        </div>
      </section>

      {reviewSuccess && (
        <SuccessToast
          title="Review published"
          message="Thank you. Your review now shows on the seller's listings."
          onDismiss={() => setReviewSuccess(false)}
        />
      )}

      {/* Post-Fulfilment Verified Review Composer (FR-REVIEW-01) */}
      {canReview && (
        <section className="rounded-2xl border border-[#0B7A57]/35 bg-white p-6">
          <div className="flex items-center gap-2">
            <Star className="h-5 w-5 text-[#C97A10]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#162040]">
              Write a Review
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#52525B]">
            Your order is complete. Tell other buyers how it went.
          </p>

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
                    aria-pressed={rating === star}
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
                htmlFor="review-image"
                className="block text-xs font-semibold text-[#162040]"
              >
                Photo (optional · JPEG, PNG or WebP, up to 4 MB)
              </label>
              <input
                id="review-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  if (file && file.size > MAX_UPLOAD_BYTES) {
                    setReviewError("The photo must be 4 MB or smaller.");
                    setReviewImage(null);
                    e.target.value = "";
                    return;
                  }
                  setReviewError(null);
                  setReviewImage(file);
                }}
                className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#162040]"
              />
            </div>

            <InlineFieldError message={reviewError} />

            <button
              type="submit"
              disabled={reviewLoading}
              className="rounded-xl bg-[#0B7A57] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#096446] disabled:opacity-60 cursor-pointer"
            >
              {reviewLoading ? "Publishing..." : "Publish Review"}
            </button>
          </form>
        </section>
      )}

      {order.review && (
        <section className="rounded-2xl border border-[#0B7A57]/30 bg-[#E9F7F1]/50 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#0B7A57]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span className="text-sm font-bold">
                {user?.id === order.buyer_id ? "Your Review" : "Buyer Review"}
              </span>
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
              <h2 className="font-display text-base font-bold text-[#18181B]">
                Ticket Ownership
              </h2>
            </div>
            <StatusBadge
              status={
                order.order_status === "fulfilled"
                  ? "sealed_fulfilled"
                  : order.order_status === "confirmed"
                    ? "pending_handover"
                    : order.order_status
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
                    {entry.transfer_method ? ` (${formatHandoverMethod(entry.transfer_method)})` : ""}
                  </span>
                  <span className="font-mono text-[#667085] tabular-nums">
                    {formatDhakaDateTime(entry.transferred_at)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-[#52525B]">
              {isOpen
                ? "The ticket stays with the seller until the handover is complete. Then it becomes yours."
                : "This order closed before a handover, so the ticket did not change hands."}
            </p>
          )}
        </section>
      )}

      {/* Order Events Audit Trace */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#18181B]">
            Order Activity Timeline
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
                {ev.note && <span className="font-sans text-[#4B5563]">— {stripRequirementCodes(ev.note)}</span>}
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
