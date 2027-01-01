"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, Sparkles } from "lucide-react";
import type { Listing } from "@/lib/types";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { FoodDealCard } from "@/components/FoodDealCard";
import { TicketStubCard } from "@/components/TicketStubCard";
import {
  EmptyState,
  ErrorBanner,
  ListingGridSkeleton,
} from "@/components/StateViews";

export default function RecommendationsPage() {
  const { authenticated, loading: authLoading, apiFetch } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [serverNow, setServerNow] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRecommendations = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ listings: Listing[]; serverNow: string }>(
        "/api/recommendations"
      );
      setListings(data.listings ?? []);
      setServerNow(data.serverNow);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load recommendations.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading || !authenticated) return;
    setLoading(true);
    void loadRecommendations();
  }, [authLoading, authenticated, loadRecommendations]);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#C97A10] uppercase">
            Picked for you
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            For You in Bangladesh
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Based on your preferences, the sellers you follow, your past orders and what ends soonest.
          </p>
        </div>

        <Link
          href={authenticated ? "/preferences" : "/login?next=/preferences"}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#162040] bg-white px-4 py-2.5 text-sm font-semibold text-[#162040] hover:bg-[#F2EFE9]"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Edit Preferences</span>
        </Link>
      </div>

      {!authLoading && !authenticated ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="Sign in to see offers picked for you"
          description="We use your preferences, the sellers you follow and your past orders."
          actionLabel="Sign In"
          actionHref="/login?next=/recommendations"
        />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void loadRecommendations()} />
      ) : loading ? (
        <ListingGridSkeleton count={6} columns={3} />
      ) : listings.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="No personalized picks right now"
          description="Set your area or follow sellers you like, then check back when new offers go live."
          actionLabel="Explore Full Marketplace"
          actionHref="/"
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {listings.map((item) => (
            <div key={item.id} className="flex flex-col gap-2">
              {item.recommendation_reason && (
                <div className="flex items-center gap-1.5 px-1 text-xs font-semibold text-[#8A5106]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C97A10]" aria-hidden="true" />
                  <span>
                    {item.recommendation_reason}
                  </span>
                </div>
              )}
              {item.category === "food" ? (
                <FoodDealCard listing={item} serverNow={serverNow} />
              ) : (
                <TicketStubCard listing={item} serverNow={serverNow} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
