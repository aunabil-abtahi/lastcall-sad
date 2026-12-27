"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, MapPin, Star, UtensilsCrossed } from "lucide-react";
import type { Listing } from "@/lib/types";
import {
  calcDiscountPercent,
  computeActiveFoodPrice,
  formatBDT,
  formatDhakaTime,
} from "@/lib/format";
import { CountdownBadge } from "./CountdownBadge";

export interface FoodDealCardProps {
  listing: Listing;
  serverNow?: string;
}

export function FoodDealCard({ listing, serverNow }: FoodDealCardProps) {
  const nowMs = serverNow ? Date.parse(serverNow) : Date.now();
  const dynamicPrice = computeActiveFoodPrice(
    listing.sale_price_minor,
    listing.original_price_minor,
    listing.discount_rules,
    listing.sales_cutoff_at,
    Number.isNaN(nowMs) ? Date.now() : nowMs
  );

  const effectiveMinor = listing.effective_price_minor || dynamicPrice.effective_price_minor;
  const discountPct = calcDiscountPercent(listing.original_price_minor, effectiveMinor);
  const savingsMinor = Math.max(0, listing.original_price_minor - effectiveMinor);

  const sortedTiers = [...(listing.discount_rules ?? [])].sort(
    (a, b) => b.threshold_minutes - a.threshold_minutes
  );

  const available = listing.available_units ?? 0;
  const total = Math.max(listing.total_units ?? available, available, 1);
  const ratioPct = Math.max(0, Math.min(100, Math.round((available / total) * 100)));

  const pickupStart = listing.food_details?.pickup_start_at
    ? formatDhakaTime(listing.food_details.pickup_start_at, { includeDate: false, includeZone: false })
    : null;
  const pickupEnd = listing.food_details?.pickup_end_at
    ? formatDhakaTime(listing.food_details.pickup_end_at, { includeDate: false, includeZone: true })
    : formatDhakaTime(listing.sales_cutoff_at, { includeDate: false, includeZone: true });

  const imgSrc = listing.image_url || "/images/listings/biryani_feast.jpg";
  const isSoldOut = available <= 0;

  return (
    <article className="card-commerce animate-fade-slide-up group flex flex-col overflow-hidden rounded-xl border border-[#E5E0D6] bg-white hover:border-[#162040]/35">
      {/* Edge-to-Edge 16:10 Food Photo with bottom gradient scrim */}
      <Link href={`/listings/${listing.id}`} className="relative block aspect-[16/10] w-full overflow-hidden bg-[#F2EFE9]">
        <Image
          src={imgSrc}
          alt={listing.title}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#162040]/70 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3">
          <CountdownBadge deadline={listing.sales_cutoff_at} serverNow={serverNow} variant="dark" />
          {discountPct > 0 && (
            <span className="rounded-md bg-[#0B7A57] px-2.5 py-1 font-mono text-xs font-bold text-white shadow-xs tabular-nums">
              -{discountPct}% OFF
            </span>
          )}
        </div>
        {savingsMinor > 0 && !isSoldOut && (
          <div className="pointer-events-none absolute bottom-2.5 left-3">
            <span className="rounded bg-white/95 px-2 py-0.5 font-mono text-[11px] font-bold text-[#0B7A57] shadow-xs tabular-nums">
              SAVE {formatBDT(savingsMinor)}
            </span>
          </div>
        )}
        {isSoldOut && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#162040]/65">
            <span className="rounded-lg bg-white px-3 py-1 font-mono text-xs font-bold text-[#162040]">
              ALL LOTS RESERVED
            </span>
          </div>
        )}
      </Link>

      {/* Card Body: 3-tier merchandising stack */}
      <div className="flex flex-1 flex-col p-4">
        {/* Tier 1: Merchant + KYC + Rating */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5568]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-semibold text-[#162040]">{listing.seller_display_name}</span>
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7A57]" aria-label="KYC Verified" />
          </div>
          {(listing.seller_rating ?? 0) > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold text-[#162040] tabular-nums">
              <Star className="h-3 w-3 fill-[#C97A10] text-[#C97A10]" aria-hidden="true" />
              {Number(listing.seller_rating).toFixed(1)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#646B7A]">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {listing.area}
            </span>
          )}
        </div>

        {/* Tier 2: Bold 2-line title + location */}
        <Link
          href={`/listings/${listing.id}`}
          className="mt-1.5 font-display text-[17px] font-bold leading-snug text-[#162040] transition-colors group-hover:text-[#1E2954] line-clamp-2"
        >
          {listing.title}
        </Link>
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#646B7A]">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{listing.area}, {listing.city}</span>
        </p>

        {/* Pickup Window + Units Bar */}
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[11px] text-[#4B5563] tabular-nums">
              Pickup: {pickupStart ? `${pickupStart}–${pickupEnd}` : `by ${pickupEnd}`}
            </span>
            <span
              className={`font-mono text-[11px] font-semibold tabular-nums ${
                available <= 1 ? "text-[#B9282E]" : "text-[#0B7A57]"
              }`}
            >
              {available} of {total} {total === 1 ? "lot" : "lots"} left
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F2EFE9]">
            <div
              className={`h-full rounded-full transition-all ${
                available <= 1 ? "bg-[#E6484D]" : "bg-[#0B7A57]"
              }`}
              style={{ width: `${ratioPct}%` }}
            />
          </div>
        </div>

        {/* Mini Dynamic Time-Decay Ladder */}
        {sortedTiers.length > 0 && (
          <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1.5 font-mono text-[11px] text-[#4B5563] tabular-nums">
            <UtensilsCrossed className="h-3 w-3 shrink-0 text-[#0B7A57]" aria-hidden="true" />
            <span className="truncate">
              Decay ladder:{" "}
              {sortedTiers.map((tier, idx) => {
                const isActive =
                  dynamicPrice.active_rule?.threshold_minutes === tier.threshold_minutes;
                return (
                  <React.Fragment key={tier.threshold_minutes}>
                    {idx > 0 && <span className="mx-1 text-[#9CA3AF]">→</span>}
                    <span className={isActive ? "font-bold text-[#0B7A57]" : ""}>
                      {Math.round(Number(tier.discount_percent))}%
                    </span>
                  </React.Fragment>
                );
              })}
            </span>
          </div>
        )}

        {/* Footer: BDT Pricing + Reserve CTA */}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold leading-none text-[#162040] tabular-nums">
              {formatBDT(effectiveMinor)}
            </span>
            <span className="font-mono text-xs text-[#667085] line-through tabular-nums">
              {formatBDT(listing.original_price_minor)}
            </span>
          </div>

          <Link
            href={`/listings/${listing.id}`}
            className={`inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              isSoldOut
                ? "border border-[#E5E0D6] bg-[#F2EFE9] text-[#646B7A]"
                : "bg-[#E6484D] text-white shadow-xs hover:bg-[#C9363B]"
            }`}
          >
            {isSoldOut ? "View Lot" : "Reserve Lot"}
          </Link>
        </div>
      </div>
    </article>
  );
}

export default FoodDealCard;
