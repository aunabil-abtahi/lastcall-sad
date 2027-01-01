"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Heart, ShieldCheck, Star, UtensilsCrossed } from "lucide-react";
import type { LeaderboardRow, VendorSummary } from "@/lib/types";
import { formatBDT, formatSellerRating } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  EmptyState,
  ErrorBanner,
  ListingGridSkeleton,
} from "@/components/StateViews";

export default function LeaderboardPage() {
  const { authenticated, user, apiFetch } = useAuth();
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [vendors, setVendors] = useState<VendorSummary[]>([]);
  const [followError, setFollowError] = useState<string | null>(null);
  const [followedIds, setFollowedIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{
        leaderboard: LeaderboardRow[];
        vendors: VendorSummary[];
      }>("/api/leaderboard");
      setRows(data.leaderboard ?? []);
      setVendors(data.vendors ?? []);
      if (authenticated) {
        const f = await apiFetch<{ follows: { seller_id: number }[] }>("/api/follows").catch(
          () => ({ follows: [] })
        );
        setFollowedIds(new Set((f.follows ?? []).map((x) => x.seller_id)));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load leaderboard.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, authenticated]);

  useEffect(() => {
    setLoading(true);
    void loadData();
  }, [loadData]);

  const toggleFollow = async (sellerId: number) => {
    if (!authenticated) return;
    const isFollowing = followedIds.has(sellerId);
    setFollowError(null);
    try {
      if (isFollowing) {
        await apiFetch(`/api/follows/${sellerId}`, { method: "DELETE" });
        setFollowedIds((prev) => {
          const next = new Set(prev);
          next.delete(sellerId);
          return next;
        });
      } else {
        await apiFetch("/api/follows", { method: "POST", json: { seller_id: sellerId } });
        setFollowedIds((prev) => new Set(prev).add(sellerId));
      }
    } catch (err) {
      setFollowError(err instanceof ApiError ? err.message : "Could not update follow.");
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#0B7A57] uppercase">
            From completed orders
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            Food Savings Leaderboard
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Buyers ranked by how much they saved on food they collected.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#162040] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954]"
        >
          <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
          <span>Rescue a Meal Today</span>
        </Link>
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadData()} />
      ) : loading ? (
        <ListingGridSkeleton count={3} columns={3} />
      ) : (
        <>
          {/* Top Buyers Leaderboard */}
          <section className="space-y-4">
            {rows.length === 0 ? (
              <EmptyState
                icon={<Award className="h-5 w-5" />}
                title="Nobody is on the leaderboard yet"
                description="The first completed food pickup will show here."
                actionLabel="Browse Food"
                actionHref="/"
              />
            ) : (
              <>
                {/* Top 3 Podium Cards */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {rows.slice(0, 3).map((row) => (
                    <div
                      key={row.buyer_id}
                      className={`rounded-2xl border p-5 ${
                        row.rank === 1
                          ? "border-[#0B7A57] bg-[#E9F7F1]/60"
                          : "border-[#E5E0D6] bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`rounded-full px-3 py-1 font-mono text-xs font-bold tabular-nums ${
                            row.rank === 1
                              ? "bg-[#0B7A57] text-white"
                              : "bg-[#F2EFE9] text-[#162040]"
                          }`}
                        >
                          RANK #{String(row.rank).padStart(2, "0")}
                        </span>
                        <Award
                          className={`h-5 w-5 ${
                            row.rank === 1 ? "text-[#0B7A57]" : "text-[#C97A10]"
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-4 font-display text-xl font-bold text-[#162040]">
                        {row.buyer_name}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-[#0B7A57] tabular-nums">
                        {formatBDT(row.total_saved_minor)} Saved
                      </p>
                      <p className="mt-1 font-mono text-xs text-[#4B5563] tabular-nums">
                        {row.rescued_units} meals rescued · {row.fulfilled_orders} fulfilled orders
                      </p>
                    </div>
                  ))}
                </div>

                {/* Full Table */}
                <div className="overflow-hidden rounded-2xl border border-[#E5E0D6] bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E0D6] bg-[#F2EFE9] font-mono text-[11px] font-bold tracking-wider text-[#4B5563] uppercase">
                        <tr>
                          <th className="px-4 py-3">Rank</th>
                          <th className="px-4 py-3">Rescuer</th>
                          <th className="px-4 py-3 text-right">Fulfilled Orders</th>
                          <th className="px-4 py-3 text-right">Meals Rescued</th>
                          <th className="px-4 py-3 text-right">Saved</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E0D6]">
                        {rows.map((row) => (
                          <tr key={row.buyer_id} className="hover:bg-[#FAF8F5]">
                            <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#162040] tabular-nums">
                              #{String(row.rank).padStart(2, "0")}
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-[#162040]">
                              {row.buyer_name}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-xs text-[#4B5563] tabular-nums">
                              {row.fulfilled_orders}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-[#162040] tabular-nums">
                              {row.rescued_units}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-sm font-bold text-[#0B7A57] tabular-nums">
                              {formatBDT(row.total_saved_minor)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Verified Vendor Impact */}
          {vendors.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#162040]">
                  Verified Sellers
                </h2>
                <p className="text-sm text-[#4B5563]">
                  Food businesses, event organizers and bus operators whose documents were checked.
                </p>
              </div>
              {followError && <ErrorBanner title="Could not update follow" message={followError} />}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {vendors.map((v) => {
                  const isFollowing = followedIds.has(v.seller_id);
                  const rating = formatSellerRating(v.average_rating, v.review_count);
                  return (
                    <div
                      key={v.seller_id}
                      className="rounded-2xl border border-[#E5E0D6] bg-white p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-bold text-[#162040]">
                            {v.business_name}
                          </h3>
                          <p className="text-xs text-[#667085] capitalize">
                            {v.seller_type.replace(/_/g, " ")}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F7F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7A57]">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          KYC
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3 text-center">
                        <div>
                          <p className="font-mono text-sm font-bold text-[#162040] tabular-nums">
                            {v.total_units_sold}
                          </p>
                          <p className="text-[10px] text-[#667085]">Units Sold</p>
                        </div>
                        <div>
                          <p className="font-mono text-sm font-bold text-[#162040] tabular-nums">
                            {rating ?? "New"}{" "}
                            {rating && (
                              <Star
                                className="inline h-3 w-3 fill-[#C97A10] text-[#C97A10]"
                                aria-hidden="true"
                              />
                            )}
                          </p>
                          <p className="text-[10px] text-[#667085]">
                            {rating ? `${v.review_count} Reviews` : "No ratings yet"}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-sm font-bold text-[#0B7A57] tabular-nums">
                            {v.active_listings}
                          </p>
                          <p className="text-[10px] text-[#667085]">Live Now</p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-[#667085] tabular-nums">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0B7A57]" aria-hidden="true" />
                          {v.fulfilled_orders} fulfilled
                        </span>
                        {authenticated && user?.id !== v.seller_id && (
                          <button
                            type="button"
                            onClick={() => toggleFollow(v.seller_id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              isFollowing
                                ? "border-[#0B7A57]/35 bg-[#E9F7F1] text-[#0B7A57]"
                                : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
                            }`}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${isFollowing ? "fill-[#0B7A57]" : ""}`}
                              aria-hidden="true"
                            />
                            <span>{isFollowing ? "Following" : "Follow"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
