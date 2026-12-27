"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, HeartOff, MapPin, ShieldCheck, Star } from "lucide-react";
import type { FollowedSellerSummary } from "@/lib/types";
import { formatRelativeTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  EmptyState,
  ErrorBanner,
  ListingGridSkeleton,
  SuccessToast,
} from "@/components/StateViews";

export default function FollowedSellersPage() {
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch } = useAuth();

  const [follows, setFollows] = useState<FollowedSellerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadFollows = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ follows: FollowedSellerSummary[] }>("/api/follows");
      setFollows(data.follows ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load followed sellers.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push("/login?next=/followed-sellers");
      return;
    }
    setLoading(true);
    void loadFollows();
  }, [authLoading, authenticated, loadFollows, router]);

  const handleUnfollow = async (seller: FollowedSellerSummary) => {
    try {
      await apiFetch(`/api/follows/${seller.seller_id}`, { method: "DELETE" });
      setFollows((prev) => prev.filter((f) => f.seller_id !== seller.seller_id));
      setNotice(`Unfollowed ${seller.seller_display_name}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not unfollow seller.");
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#0B7A57] uppercase">
            Vendor Following (FR-FOLLOW-01)
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            Followed Verified Vendors
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Kitchens, bakeries, event organizers, and intercity desks boosted in your For You feed.
          </p>
        </div>

        <Link
          href="/leaderboard"
          className="inline-flex items-center justify-center rounded-xl border border-[#E5E0D6] bg-white px-4 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
        >
          Discover Verified Vendors →
        </Link>
      </div>

      {notice && <SuccessToast title={notice} onDismiss={() => setNotice(null)} />}

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadFollows()} />
      ) : loading || authLoading ? (
        <ListingGridSkeleton count={3} columns={3} />
      ) : follows.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-5 w-5" />}
          title="You are not following any vendors yet"
          description="Follow your favorite Bangladesh bakeries or event organizers from any listing detail page or the Savings Leaderboard."
          actionLabel="Browse Live Marketplace"
          actionHref="/"
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {follows.map((seller) => (
            <article
              key={seller.seller_id}
              className="flex flex-col justify-between rounded-2xl border border-[#E5E0D6] bg-white p-5 space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#162040]">
                      {seller.seller_display_name}
                    </h2>
                    <p className="text-xs text-[#667085] capitalize">
                      {seller.seller_type.replace(/_/g, " ")}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F7F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7A57]">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Verified
                  </span>
                </div>

                {(seller.area || seller.city) && (
                  <p className="flex items-center gap-1 text-xs text-[#4B5563]">
                    <MapPin className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                    <span>
                      {[seller.area, seller.city].filter(Boolean).join(", ")}
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-xs text-[#4B5563] tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#162040]">
                    <Star className="h-3.5 w-3.5 fill-[#C97A10] text-[#C97A10]" aria-hidden="true" />
                    {Number(seller.average_rating || 5).toFixed(1)} ({seller.review_count})
                  </span>
                  <span className="text-[#0B7A57] font-semibold">
                    {seller.active_listings} live {seller.active_listings === 1 ? "offer" : "offers"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E5E0D6] pt-3">
                <span className="text-[11px] text-[#667085]">
                  Followed {formatRelativeTime(seller.followed_at)}
                </span>
                <button
                  type="button"
                  onClick={() => handleUnfollow(seller)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B5563] hover:border-[#E6484D] hover:bg-[#FDECEC] hover:text-[#B9282E] cursor-pointer"
                >
                  <HeartOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unfollow</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
