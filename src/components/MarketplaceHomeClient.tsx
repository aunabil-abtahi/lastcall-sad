"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Flame,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import type { Listing, Location } from "@/lib/types";
import { bdtToMinor, formatBDT } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CategoryPill, type CategoryFilterKey } from "@/components/CategoryPill";
import { CountdownBadge, DhakaClockChip } from "@/components/CountdownBadge";
import { FoodDealCard } from "@/components/FoodDealCard";
import { TicketStubCard, cityToCode } from "@/components/TicketStubCard";
import {
  EmptyState,
  ErrorBanner,
  ListingGridSkeleton,
  NidComplianceCallout,
} from "@/components/StateViews";

interface ListingsApiResponse {
  listings: Listing[];
  expiringSoon: Listing[];
  serverNow: string;
}

export interface MarketplaceInitialData {
  listings: Listing[];
  expiringSoon: Listing[];
  locations: Location[];
  serverNow: string;
}

export function MarketplaceHomeClient({
  initialData,
}: {
  initialData?: MarketplaceInitialData;
}) {
  const { apiFetch } = useAuth();
  const [listings, setListings] = useState<Listing[]>(initialData?.listings ?? []);
  const [expiringSoon, setExpiringSoon] = useState<Listing[]>(initialData?.expiringSoon ?? []);
  const [locations, setLocations] = useState<Location[]>(initialData?.locations ?? []);
  const [serverNow, setServerNow] = useState<string | undefined>(initialData?.serverNow);

  const [category, setCategory] = useState<CategoryFilterKey>("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState("");
  const [sort, setSort] = useState<
    "ending_soonest" | "highest_discount" | "lowest_price" | "newest"
  >("ending_soonest");
  const [maxBdt, setMaxBdt] = useState("");
  const [debouncedMaxBdt, setDebouncedMaxBdt] = useState("");
  const [showNidNotice, setShowNidNotice] = useState(false);

  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const skipInitialFetchRef = useRef(Boolean(initialData));
  const latestRequestRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setDebouncedMaxBdt(maxBdt);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, maxBdt]);

  useEffect(() => {
    if (initialData && initialData.locations.length > 0) return;
    let active = true;
    apiFetch<{ locations: Location[] }>("/api/locations")
      .then((res) => {
        if (active) setLocations(res.locations ?? []);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      active = false;
    };
  }, [apiFetch, initialData]);

  const fetchCatalogue = useCallback(async (background = false) => {
    // Only the newest request may update the page, so a slow old search cannot overwrite it
    const requestId = ++latestRequestRef.current;
    if (!background) setError(null);
    const params = new URLSearchParams();
    if (category !== "all" && category !== "train_ticket") {
      params.set("category", category);
    }
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (selectedArea) {
      const [area, city] = selectedArea.split("|");
      params.set("area", area);
      if (city) params.set("city", city);
    }
    if (sort) params.set("sort", sort);
    if (debouncedMaxBdt && Number(debouncedMaxBdt) > 0) {
      params.set("max_price_minor", String(bdtToMinor(Number(debouncedMaxBdt))));
    }

    try {
      const data = await apiFetch<ListingsApiResponse>(
        `/api/listings?${params.toString()}`
      );
      if (requestId !== latestRequestRef.current) return;
      setListings(data.listings ?? []);
      setExpiringSoon(data.expiringSoon ?? []);
      setServerNow(data.serverNow);
      setStale(false);
      setError(null);
    } catch (err) {
      if (requestId !== latestRequestRef.current) return;
      if (background) {
        // Keep showing the last good results
        setStale(true);
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load offers. Check your connection and try again."
      );
    } finally {
      if (requestId === latestRequestRef.current) setLoading(false);
    }
  }, [apiFetch, category, debouncedQuery, selectedArea, sort, debouncedMaxBdt]);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    setLoading(true);
    void fetchCatalogue();
  }, [fetchCatalogue]);

  // Refresh <60m expiring rail and dynamic prices every 60s, paused while tab is hidden
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void fetchCatalogue(true);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [fetchCatalogue]);

  // Two cities can share an area name, so each option carries both
  const areaOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const loc of locations) {
      options.set(`${loc.area}|${loc.city}`, `${loc.area}, ${loc.city}`);
    }
    return Array.from(options, ([value, label]) => ({ value, label }));
  }, [locations]);

  const hasActiveFilters = Boolean(
    category !== "all" || query || selectedArea || maxBdt || sort !== "ending_soonest"
  );

  const resetFilters = () => {
    setCategory("all");
    setQuery("");
    setDebouncedQuery("");
    setSelectedArea("");
    setMaxBdt("");
    setDebouncedMaxBdt("");
    setSort("ending_soonest");
    setShowNidNotice(false);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-6 pb-8 sm:px-6 lg:px-8">
      {/* Editorial Hero Header */}
      <section className="space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold tracking-wider text-[#0B7A57] uppercase">
              Surplus food and last-minute tickets
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-bold leading-[1.12] tracking-tight text-[#162040] sm:text-[40px]">
              Good food and tickets, before time runs out
            </h1>
            <p className="mt-2 text-sm text-[#4B5563] sm:text-base">
              Surplus meals at falling prices, plus event and bus tickets checked by our team before
              they go on sale.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DhakaClockChip />
            <Link
              href="/recommendations"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D6] bg-white px-3 py-1 text-xs font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C97A10]" aria-hidden="true" />
              <span>For You</span>
            </Link>
            <Link
              href="/leaderboard"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D6] bg-white px-3 py-1 text-xs font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9]"
            >
              <Award className="h-3.5 w-3.5 text-[#0B7A57]" aria-hidden="true" />
              <span>Leaderboard</span>
            </Link>
          </div>
        </div>

        {/* Full-Width Search Input */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#667085]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search time-sensitive surplus food, Bangladesh cities, concerts, or bus routes"
            placeholder="Search bakeries, Dhanmondi, Green Line, DHK → CXB, concerts..."
            className="w-full rounded-xl border border-[#E5E0D6] bg-white py-3.5 pr-10 pl-11 text-sm text-[#111827] shadow-2xs placeholder:text-[#667085] focus:border-[#162040]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search query"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-[#667085] hover:bg-[#F2EFE9] hover:text-[#162040] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Category Pills + Informative Train NID Draft-Only Notice */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Marketplace categories"
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
          >
            <CategoryPill
              category="all"
              active={category === "all"}
              count={category === "all" && !loading ? listings.length : undefined}
              onClick={() => setCategory("all")}
            />
            <CategoryPill
              category="food"
              active={category === "food"}
              onClick={() => setCategory("food")}
            />
            <CategoryPill
              category="event_ticket"
              active={category === "event_ticket"}
              onClick={() => setCategory("event_ticket")}
            />
            <CategoryPill
              category="bus_ticket"
              active={category === "bus_ticket"}
              onClick={() => setCategory("bus_ticket")}
            />
          </div>

          <CategoryPill
            category="train_ticket"
            active={showNidNotice}
            onClick={() => setShowNidNotice((prev) => !prev)}
          />
        </div>

        {showNidNotice && <NidComplianceCallout />}
      </section>

      {/* <60m Expiring Under 60 Minutes Rail */}
      {expiringSoon.length > 0 && (
        <section
          aria-labelledby="expiring-soon-heading"
          className="mt-7 rounded-2xl border border-[#E5E0D6] bg-[#F2EFE9]/75 p-4 sm:p-5"
        >
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FDECEC] text-[#DC2626]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2
                id="expiring-soon-heading"
                className="font-display text-base font-bold text-[#162040] sm:text-lg"
              >
                Ending Within the Hour
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#667085] tabular-nums">
              Updates every minute
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {expiringSoon.slice(0, 3).map((item) => {
              const subtitle =
                item.category === "bus_ticket" && item.bus_details
                  ? `${item.bus_details.operator_name} · ${item.bus_details.boarding_point}`
                  : item.category === "event_ticket" && item.event_details
                    ? `${item.event_details.venue_name}`
                    : `${item.seller_display_name} · ${item.area}`;

              const heading =
                item.category === "bus_ticket" && item.bus_details
                  ? `${cityToCode(item.bus_details.origin_city)} → ${cityToCode(item.bus_details.destination_city)} · Seat ${item.bus_details.seat_number}`
                  : item.title;

              return (
                <Link
                  key={item.id}
                  href={`/listings/${item.id}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[#E5E0D6] bg-white p-3.5 transition-all hover:border-[#DC2626]/50 hover:shadow-xs"
                >
                  <div className="min-w-0 flex-1">
                    <CountdownBadge
                      deadline={item.sales_cutoff_at}
                      serverNow={serverNow}
                      variant="dark"
                    />
                    <p className="mt-2 truncate font-display text-sm font-bold text-[#162040] group-hover:text-[#B91C1C]">
                      {heading}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#667085]">{subtitle}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-base font-bold text-[#162040] tabular-nums">
                      {formatBDT(item.effective_price_minor || item.sale_price_minor)}
                    </p>
                    <p className="font-mono text-[11px] text-[#667085] line-through tabular-nums">
                      {formatBDT(item.original_price_minor)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter & Sort Bar */}
      <section
        aria-label="Catalogue filters"
        className="mt-6 flex flex-col gap-3 rounded-xl border border-[#E5E0D6] bg-white p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center">
            <MapPin
              className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#667085]"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by neighborhood or city"
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] py-2 pr-8 pl-8 text-xs font-medium text-[#162040] focus:border-[#162040]"
            >
              <option value="">All areas</option>
              {areaOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center">
            <SlidersHorizontal
              className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#667085]"
              aria-hidden="true"
            />
            <select
              aria-label="Sort listings"
              value={sort}
              onChange={(e) =>
                setSort(
                  e.target.value as
                    | "ending_soonest"
                    | "highest_discount"
                    | "lowest_price"
                    | "newest"
                )
              }
              className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] py-2 pr-8 pl-8 text-xs font-medium text-[#162040] focus:border-[#162040]"
            >
              <option value="ending_soonest">Sort: Ending Soonest</option>
              <option value="highest_discount">Sort: Biggest Discount</option>
              <option value="lowest_price">Sort: Lowest Price (BDT)</option>
              <option value="newest">Sort: Newest Listed</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1.5">
            <label htmlFor="max-bdt-input" className="font-mono text-xs text-[#667085]">
              Max ৳
            </label>
            <input
              id="max-bdt-input"
              type="number"
              min={50}
              step={50}
              value={maxBdt}
              onChange={(e) => setMaxBdt(e.target.value)}
              placeholder="2500"
              className="w-20 bg-transparent font-mono text-xs font-semibold text-[#162040] tabular-nums focus:outline-none"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-[#4B5563]">
          <span className="font-mono tabular-nums">
            {loading ? "Loading..." : `${listings.length} live ${listings.length === 1 ? "offer" : "offers"}`}
          </span>
          <Link
            href="/terms"
            className="inline-flex items-center gap-1 font-medium text-[#0B7A57] hover:underline"
          >
            <span>How checks and transfers work</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Main Live Catalogue Grid */}
      <section aria-label="Live marketplace offers" className="mt-6">
        {stale && !error && !loading && (
          <p role="status" className="mb-3 text-xs font-medium text-[#8A5106]">
            Could not refresh just now. These are the last results we received.
          </p>
        )}
        {error ? (
          <ErrorBanner
            title="Could not load offers"
            message={error}
            onRetry={() => {
              setLoading(true);
              void fetchCatalogue();
            }}
          />
        ) : loading ? (
          <ListingGridSkeleton count={6} columns={3} />
        ) : listings.length === 0 ? (
          <EmptyState
            title={
              selectedArea
                ? `No offers in ${selectedArea.split("|")[0]} right now`
                : "No live offers match your filters"
            }
            description={
              hasActiveFilters
                ? "Try clearing the filters or picking another area."
                : "New food and tickets go live through the day. Please check back soon."
            }
            actionLabel={hasActiveFilters ? "Reset Filters" : undefined}
            onAction={hasActiveFilters ? resetFilters : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {listings.map((item) =>
              item.category === "food" ? (
                <FoodDealCard key={item.id} listing={item} serverNow={serverNow} />
              ) : (
                <TicketStubCard key={item.id} listing={item} serverNow={serverNow} />
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
}
