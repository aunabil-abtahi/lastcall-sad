"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Bus, Calendar, MapPin, ShieldCheck, Ticket } from "lucide-react";
import type { Listing } from "@/lib/types";
import { formatBDT, formatDhakaTime } from "@/lib/format";
import { CountdownBadge } from "./CountdownBadge";

export interface TicketStubCardProps {
  listing: Listing;
  serverNow?: string;
  /** Set to true when card sits on a white surface instead of Warm Alabaster canvas. */
  onSurface?: boolean;
}

const CITY_CODES: Record<string, string> = {
  dhaka: "DHK",
  "cox's bazar": "CXB",
  "coxs bazar": "CXB",
  chattogram: "CTG",
  chittagong: "CTG",
  sylhet: "SYL",
  rajshahi: "RJH",
  khulna: "KHL",
  barishal: "BZL",
  rangpur: "RNG",
};

export function cityToCode(city: string): string {
  const key = city.trim().toLowerCase();
  return CITY_CODES[key] ?? city.trim().slice(0, 3).toUpperCase();
}

export function TicketStubCard({
  listing,
  serverNow,
  onSurface = false,
}: TicketStubCardProps) {
  const isBus = listing.category === "bus_ticket";
  const bus = listing.bus_details;
  const evt = listing.event_details;
  const isAvailable = (listing.available_units ?? 0) > 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#E5E0D6] bg-white transition-all hover:border-[#162040]/40 hover:shadow-md">
      {/* Header Band — Warm Ochre for Bus, Deep Harbor Navy for Event */}
      {isBus ? (
        <div className="flex items-center justify-between gap-2 border-b border-[#C97A10]/25 bg-[#FEF6E6] px-4 py-2.5 text-[#8A5106]">
          <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-bold tracking-wide uppercase">
            <Bus className="h-3.5 w-3.5 shrink-0 text-[#C97A10]" aria-hidden="true" />
            <span className="truncate">
              INTERCITY BUS · {bus?.operator_name ?? listing.seller_display_name}
            </span>
          </div>
          <CountdownBadge
            deadline={listing.sales_cutoff_at}
            serverNow={serverNow}
            variant="subtle"
            compact
            showDot={false}
            className="shrink-0"
          />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 bg-[#162040] px-4 py-2.5 text-white">
          <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-bold tracking-wide uppercase">
            <Ticket className="h-3.5 w-3.5 shrink-0 text-[#F5B942]" aria-hidden="true" />
            <span className="truncate">
              EVENT PASS · {evt?.venue_name ?? listing.area}
            </span>
          </div>
          <CountdownBadge
            deadline={listing.sales_cutoff_at}
            serverNow={serverNow}
            variant="dark"
            compact
            showDot={false}
            className="shrink-0"
          />
        </div>
      )}

      {!isBus && listing.image_url && (
        <div className="relative aspect-[16/7] w-full bg-[#F2EFE9]">
          <Image
            src={listing.image_url}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover"
          />
        </div>
      )}

      {/* Upper Ticket Section */}
      <Link href={`/listings/${listing.id}`} className="flex-1 px-4 pt-4 pb-3.5">
        {isBus && bus ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-mono text-2xl font-bold tracking-tight text-[#162040] tabular-nums">
                {cityToCode(bus.origin_city)}{" "}
                <span className="text-[#C97A10]" aria-hidden="true">→</span>{" "}
                {cityToCode(bus.destination_city)}
              </h3>
              <span className="rounded-md border border-[#E5E0D6] bg-[#FAF8F5] px-2 py-1 font-mono text-xs font-bold text-[#162040] tabular-nums">
                SEAT {bus.seat_number}
              </span>
            </div>

            <p className="mt-1.5 text-xs text-[#4B5563]">
              {bus.boarding_point} to {bus.destination_city} · Coach{" "}
              <span className="font-mono font-medium text-[#162040]">{bus.coach_number}</span>
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded border border-[#E5E0D6] bg-[#F2EFE9] px-2 py-0.5 font-medium text-[#162040]">
                {bus.coach_class}
              </span>
              <span className="font-mono text-[11px] text-[#4B5563] tabular-nums">
                Dep: {formatDhakaTime(bus.departure_at)}
              </span>
            </div>

            <p className="mt-2 font-mono text-[11px] text-[#667085] tabular-nums">
              Transfer cutoff: {formatDhakaTime(bus.transfer_deadline_at)}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-lg font-bold leading-snug text-[#162040] group-hover:text-[#1E2954] line-clamp-2">
                {evt?.event_name ?? listing.title}
              </h3>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#4B5563]">
              <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                {formatDhakaTime(evt?.event_start_at ?? listing.sales_cutoff_at)}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded border border-[#E5E0D6] bg-[#F2EFE9] px-2 py-0.5 font-mono font-semibold text-[#162040]">
                {evt?.seat_or_tier ?? "Event Pass"}
              </span>
              <span className="inline-flex items-center gap-1 text-[#4B5563]">
                <MapPin className="h-3 w-3 text-[#667085]" aria-hidden="true" />
                {listing.area}, {listing.city}
              </span>
            </div>

            {evt?.transfer_deadline_at && (
              <p className="mt-2 font-mono text-[11px] text-[#667085] tabular-nums">
                Transfer cutoff: {formatDhakaTime(evt.transfer_deadline_at)}
              </p>
            )}
          </>
        )}
      </Link>

      {/* Authentic Perforated Tear Line with Side Punch Notches */}
      <div
        className={`ticket-perforation ${
          onSurface ? "ticket-perforation-surface" : ""
        } px-4 pt-3.5 pb-4`}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#0B7A57]/25 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#0B7A57]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Checked by Admin</span>
          </span>
          <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
            {isAvailable ? "1 ticket available" : "No longer available"}
          </span>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold leading-none text-[#18181B] tabular-nums">
              {formatBDT(listing.effective_price_minor || listing.sale_price_minor)}
            </span>
            <span className="font-mono text-xs text-[#71717A] line-through tabular-nums">
              {formatBDT(listing.original_price_minor)}
            </span>
          </div>

          <Link
            href={`/listings/${listing.id}`}
            className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              !isAvailable
                ? "border border-[#E5E0D6] bg-[#F5EFE6] text-[#71717A]"
                : "bg-[#C2410C] text-white hover:bg-[#9A3412]"
            }`}
          >
            {!isAvailable ? "Unavailable" : isBus ? "Reserve Seat" : "Reserve Pass"}
          </Link>
        </div>
      </div>
    </article>
  );
}

export default TicketStubCard;
