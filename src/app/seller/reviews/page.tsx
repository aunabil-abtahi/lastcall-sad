"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Award, MessageSquareQuote, Star, Users } from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CategoryPill } from "@/components/CategoryPill";
import { EmptyState, ErrorBanner } from "@/components/StateViews";
import { formatDhakaDateTime } from "@/lib/format";
import type { Review, SellerAnalytics } from "@/lib/types";
import { SellerShell } from "../_components/SellerShell";

interface SellerDashboardReviewsResponse {
  analytics: SellerAnalytics | null;
  reviews: Review[];
}

export default function SellerReviewsPage() {
  const { apiFetch } = useAuth();
  const [analytics, setAnalytics] = useState<SellerAnalytics | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<SellerDashboardReviewsResponse>("/api/seller/dashboard");
      setAnalytics(data.analytics ?? null);
      setReviews(data.reviews ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load verified buyer reviews."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const distribution = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    for (const r of reviews) {
      if (r.rating >= 1 && r.rating <= 5) counts[r.rating - 1] += 1;
    }
    return [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: counts[star - 1],
      pct: reviews.length > 0 ? Math.round((counts[star - 1] / reviews.length) * 100) : 0,
    }));
  }, [reviews]);

  return (
    <SellerShell
      title="Verified Buyer Reviews"
      subtitle="Post-fulfilment 1–5 star ratings and optional pickup photos exclusively from verified purchasing buyers (FR-REVIEW-01 · view_listing_reviews)."
    >
      {error && <ErrorBanner message={error} onRetry={() => void loadReviews()} className="mb-6" />}

      {/* Rating Summary Strip */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
            SELLER REPUTATION SUMMARY
          </p>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl bg-[#162040] text-white">
              <span className="font-mono text-3xl font-bold tabular-nums">
                {loading ? "—" : Number(analytics?.average_rating ?? 0).toFixed(1)}
              </span>
              <span className="font-mono text-[10px] text-white/75">/ 5.0</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-5 w-5 ${
                      s <= Math.round(Number(analytics?.average_rating ?? 0))
                        ? "fill-[#C97A10] text-[#C97A10]"
                        : "text-[#E5E0D6]"
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
              <p className="text-sm font-semibold text-[#162040]">
                {reviews.length} Verified Post-Fulfilment Review
                {reviews.length === 1 ? "" : "s"}
              </p>
              <div className="flex items-center gap-4 text-xs text-[#667085]">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-[#0B7A57]" aria-hidden="true" />
                  <strong className="font-mono text-[#162040] tabular-nums">
                    {analytics?.follower_count ?? 0}
                  </strong>{" "}
                  followers
                </span>
                <span className="inline-flex items-center gap-1">
                  <Award className="h-3.5 w-3.5 text-[#C97A10]" aria-hidden="true" />
                  <strong className="font-mono text-[#162040] tabular-nums">
                    {analytics?.fulfilled_orders ?? 0}
                  </strong>{" "}
                  fulfilled
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-7">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
            RATING DISTRIBUTION
          </p>
          <div className="mt-4 space-y-2.5">
            {distribution.map((row) => (
              <div key={row.star} className="flex items-center gap-3 text-xs">
                <span className="w-10 font-mono font-semibold text-[#162040] tabular-nums">
                  {row.star} ★
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#F2EFE9]">
                  <div
                    className="h-full rounded-full bg-[#C97A10]"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
                <span className="w-16 text-right font-mono text-[#667085] tabular-nums">
                  {row.count} ({row.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Review List */}
      <section className="mt-6 space-y-4">
        {loading ? (
          <div className="space-y-3 animate-pulse">
            <div className="h-32 rounded-2xl border border-[#E5E0D6] bg-white" />
            <div className="h-32 rounded-2xl border border-[#E5E0D6] bg-white" />
          </div>
        ) : reviews.length === 0 ? (
          <EmptyState
            title="No verified buyer reviews yet"
            description="Buyers can submit at most one verified rating and pickup photo after their order reaches Fulfilled status (FR-REVIEW-01)."
            icon={<MessageSquareQuote className="h-5 w-5" aria-hidden="true" />}
          />
        ) : (
          reviews.map((rev) => (
            <article
              key={rev.id}
              className="rounded-2xl border border-[#E5E0D6] bg-white p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#162040]">{rev.buyer_name}</span>
                    <span className="rounded-md bg-[#E9F7F1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B7A57]">
                      Verified Order #ORD-{rev.order_id}
                    </span>
                    {rev.listing_category && (
                      <CategoryPill category={rev.listing_category} size="sm" />
                    )}
                  </div>
                  {rev.listing_title && (
                    <p className="text-xs font-medium text-[#4B5563]">
                      Listing: <strong className="text-[#162040]">{rev.listing_title}</strong>
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-start sm:items-end">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-4 w-4 ${
                          s <= rev.rating
                            ? "fill-[#C97A10] text-[#C97A10]"
                            : "text-[#E5E0D6]"
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <span className="mt-1 font-mono text-[11px] text-[#667085] tabular-nums">
                    {formatDhakaDateTime(rev.created_at)}
                  </span>
                </div>
              </div>

              {rev.review_text && (
                <p className="mt-3 text-sm leading-relaxed text-[#111827]">{rev.review_text}</p>
              )}

              {rev.review_image_url && (
                <div className="mt-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={rev.review_image_url}
                    alt={`Verified review photo for order #${rev.order_id}`}
                    className="h-32 w-44 rounded-xl border border-[#E5E0D6] object-cover"
                  />
                </div>
              )}
            </article>
          ))
        )}
      </section>
    </SellerShell>
  );
}
