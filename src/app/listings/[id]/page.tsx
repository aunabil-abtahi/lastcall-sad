"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bus,
  CheckCircle2,
  Clock,
  Flag,
  Heart,
  Lock,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  Ticket,
  UtensilsCrossed,
} from "lucide-react";
import type { Listing } from "@/lib/types";
import {
  calcDiscountPercent,
  computeActiveFoodPrice,
  formatBDT,
  formatDhakaDateTime,
  formatDhakaTime,
} from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CountdownBadge } from "@/components/CountdownBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { cityToCode } from "@/components/TicketStubCard";
import { ReportModal } from "@/components/ReportModal";
import {
  DetailSkeleton,
  EmptyState,
  ErrorBanner,
  NidComplianceCallout,
  SuccessToast,
} from "@/components/StateViews";

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { authenticated, user, apiFetch } = useAuth();

  const [listing, setListing] = useState<Listing | null>(null);
  const [serverNow, setServerNow] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [quantity, setQuantity] = useState(1);
  const [reserving, setReserving] = useState(false);
  const [reserveError, setReserveError] = useState<string | null>(null);

  const [following, setFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [followNotice, setFollowNotice] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const loadListing = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ listing: Listing; serverNow: string }>(
        `/api/listings/${params.id}`
      );
      setListing(data.listing);
      setServerNow(data.serverNow);
      setFollowing(Boolean(data.listing.is_following_seller));
      setQuantity((q) =>
        Math.max(1, Math.min(q, Math.max(1, data.listing.available_units || 1)))
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "This listing could not be loaded or is no longer available."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, params.id]);

  useEffect(() => {
    setLoading(true);
    void loadListing();
  }, [loadListing]);

  const handleReserve = async () => {
    if (!listing) return;
    setReserveError(null);

    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(`/listings/${listing.id}`)}`);
      return;
    }

    setReserving(true);
    try {
      const qty = listing.category === "food" ? quantity : 1;
      const res = await apiFetch<{ order: { id: number } }>("/api/orders/reserve", {
        method: "POST",
        json: {
          listing_id: listing.id,
          quantity: qty,
        },
      });
      router.push(`/checkout/${res.order.id}`);
    } catch (err) {
      setReserveError(
        err instanceof ApiError
          ? err.message
          : "Could not acquire an exclusive hold. Units may have just been reserved."
      );
      void loadListing();
    } finally {
      setReserving(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!listing) return;
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(`/listings/${listing.id}`)}`);
      return;
    }
    setFollowLoading(true);
    setFollowNotice(null);
    try {
      if (following) {
        await apiFetch(`/api/follows/${listing.seller_id}`, { method: "DELETE" });
        setFollowing(false);
        setFollowNotice(`Unfollowed ${listing.seller_display_name}.`);
      } else {
        await apiFetch("/api/follows", {
          method: "POST",
          json: { seller_id: listing.seller_id },
        });
        setFollowing(true);
        setFollowNotice(`Now following ${listing.seller_display_name}.`);
      }
    } catch (err) {
      setReserveError(err instanceof ApiError ? err.message : "Could not update follow status.");
    } finally {
      setFollowLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <DetailSkeleton />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#162040]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Marketplace</span>
        </Link>
        <ErrorBanner
          title="Listing unavailable"
          message={error ?? "This listing may have expired or been withdrawn."}
          onRetry={() => {
            setLoading(true);
            void loadListing();
          }}
        />
      </div>
    );
  }

  const nowMs = serverNow ? Date.parse(serverNow) : Date.now();
  const isFood = listing.category === "food";
  const isBus = listing.category === "bus_ticket";
  const isEvent = listing.category === "event_ticket";
  const isDraftOnly =
    listing.category === "train_ticket" ||
    listing.category === "coupon" ||
    listing.category === "voucher";

  const dynamicPrice = isFood
    ? computeActiveFoodPrice(
        listing.sale_price_minor,
        listing.original_price_minor,
        listing.discount_rules,
        listing.sales_cutoff_at,
        Number.isNaN(nowMs) ? Date.now() : nowMs
      )
    : null;

  const effectiveUnitMinor =
    listing.effective_price_minor ||
    dynamicPrice?.effective_price_minor ||
    listing.sale_price_minor;
  const discountPct = calcDiscountPercent(listing.original_price_minor, effectiveUnitMinor);
  const totalMinor = effectiveUnitMinor * (isFood ? quantity : 1);

  const isExpired = Date.parse(listing.sales_cutoff_at) <= (Number.isNaN(nowMs) ? Date.now() : nowMs);
  const isOwnListing = user?.id === listing.seller_id;
  const canReserve =
    listing.listing_status === "published" &&
    !isDraftOnly &&
    !isExpired &&
    listing.available_units > 0 &&
    !isOwnListing;

  const sortedTiers = [...(listing.discount_rules ?? [])].sort(
    (a, b) => b.threshold_minutes - a.threshold_minutes
  );

  const categoryBreadcrumb = isFood
    ? "Food Rescue"
    : isBus
      ? "Intercity Bus Tickets"
      : isEvent
        ? "Event Tickets"
        : "Draft-Only Entitlement";

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[#667085]">
        <Link href="/" className="font-medium text-[#4B5563] hover:text-[#162040]">
          Marketplace
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-[#4B5563]">{categoryBreadcrumb}</span>
        <span aria-hidden="true">/</span>
        <span className="font-semibold text-[#162040] truncate max-w-[260px] sm:max-w-md">
          {isBus && listing.bus_details
            ? `${cityToCode(listing.bus_details.origin_city)} → ${cityToCode(listing.bus_details.destination_city)}`
            : listing.title}
        </span>
      </nav>

      {reserveError && (
        <ErrorBanner
          title="Could not lock hold"
          message={reserveError}
          className="mb-5"
        />
      )}

      {followNotice && (
        <SuccessToast
          title={followNotice}
          onDismiss={() => setFollowNotice(null)}
          className="mb-5"
        />
      )}

      {isDraftOnly && (
        <div className="mb-6 space-y-4">
          <NidComplianceCallout />
          <EmptyState
            title="Publication Blocked (Draft-Only Category)"
            description="Train Tickets, Coupons, and Gift Vouchers are strictly Draft-Only in LastCall v0.2 and cannot be reserved or purchased."
            actionLabel="Return to Live Marketplace"
            actionHref="/"
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* BUS TICKET DETAIL — Full Perforated Boarding-Pass Layout              */}
      {/* ===================================================================== */}
      {isBus && listing.bus_details && (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-[#E5E0D6] bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C97A10]/25 bg-[#FEF6E6] px-5 py-3 text-[#8A5106]">
              <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-wide uppercase">
                <Bus className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
                <span>
                  INTERCITY BUS · {listing.bus_details.operator_name} · COACH{" "}
                  {listing.bus_details.coach_number} · {listing.bus_details.coach_class}
                </span>
              </div>
              <CountdownBadge
                deadline={listing.sales_cutoff_at}
                serverNow={serverNow}
                variant="subtle"
                prefix="Transfer closes in"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3">
              {/* Left 2 Columns: Route & Departure Specs */}
              <div className="p-6 lg:col-span-2 lg:border-r lg:border-dashed lg:border-[#E5E0D6]">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-4xl font-bold tracking-tight text-[#162040] tabular-nums">
                      {cityToCode(listing.bus_details.origin_city)}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#4B5563]">
                      {listing.bus_details.origin_city} · {listing.bus_details.boarding_point}
                    </p>
                  </div>

                  <div className="flex flex-1 flex-col items-center justify-center px-2">
                    <div className="flex w-full items-center gap-2 text-[#C97A10]">
                      <span className="h-px flex-1 border-t border-dashed border-[#C97A10]/50" />
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E0D6] bg-[#FAF8F5] text-[#162040]">
                        <Bus className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="h-px flex-1 border-t border-dashed border-[#C97A10]/50" />
                    </div>
                    <span className="mt-1 font-mono text-[11px] text-[#667085]">
                      {cityToCode(listing.bus_details.origin_city)} →{" "}
                      {cityToCode(listing.bus_details.destination_city)}
                    </span>
                  </div>

                  <div className="sm:text-right">
                    <p className="font-mono text-4xl font-bold tracking-tight text-[#162040] tabular-nums">
                      {cityToCode(listing.bus_details.destination_city)}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#4B5563]">
                      {listing.bus_details.destination_city} Terminal
                    </p>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                      Departure (BST)
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#162040] tabular-nums">
                      {formatDhakaDateTime(listing.bus_details.departure_at)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                      Transfer Cutoff
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#B9282E] tabular-nums">
                      {formatDhakaTime(listing.bus_details.transfer_deadline_at)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                      Boarding Counter
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#162040]">
                      {listing.bus_details.boarding_point}
                    </p>
                  </div>
                </div>

                {listing.description && (
                  <p className="mt-5 text-sm leading-relaxed text-[#4B5563]">
                    {listing.description}
                  </p>
                )}
              </div>

              {/* Right Stub Column: Seat, Eligibility Stamp & Reserve CTA */}
              <div className="flex flex-col items-center justify-between bg-[#FAF8F5]/60 p-6 text-center">
                <div className="space-y-3">
                  <span className="inline-block rounded-lg border border-[#E5E0D6] bg-white px-4 py-1.5 font-mono text-sm font-bold tracking-wider text-[#162040] tabular-nums">
                    SEAT {listing.bus_details.seat_number}
                  </span>
                  <div>
                    <StatusBadge
                      status="verified_transfer"
                      label="Operator Transfer Verified"
                      size="md"
                    />
                  </div>
                </div>

                <div className="my-5">
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-mono text-sm text-[#667085] line-through tabular-nums">
                      {formatBDT(listing.original_price_minor)}
                    </span>
                    <span className="rounded bg-[#E9F7F1] px-2 py-0.5 font-mono text-xs font-bold text-[#0B7A57] tabular-nums">
                      -{discountPct}% OFF
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-3xl font-bold text-[#162040] tabular-nums">
                    {formatBDT(effectiveUnitMinor)}{" "}
                    <span className="text-base font-semibold text-[#4B5563]">BDT</span>
                  </p>
                </div>

                <div className="w-full space-y-2.5">
                  <button
                    type="button"
                    disabled={!canReserve || reserving}
                    onClick={handleReserve}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E6484D] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#C9363B] disabled:cursor-not-allowed disabled:bg-[#E5E0D6] disabled:text-[#667085] cursor-pointer"
                  >
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {reserving
                        ? "Locking Exclusive Hold..."
                        : isOwnListing
                          ? "Your Own Listing"
                          : !canReserve
                            ? "Seat Unavailable"
                            : `Reserve Seat ${listing.bus_details.seat_number} — ${formatBDT(effectiveUnitMinor)}`}
                    </span>
                  </button>
                  <p className="font-mono text-[11px] text-[#667085] tabular-nums">
                    1 discrete unit · 10:00 exclusive hold (FR-ORDER-02)
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Lower 2-Column Vault + Seller Trust */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4 rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#162040]">
                  Operator Transfer Policy &amp; Verification Vault
                </h2>
              </div>

              <ul className="space-y-2.5 text-sm text-[#4B5563]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                  <span>
                    <strong>Permitted Handover:</strong> {listing.bus_details.permitted_handover_method}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                  <span>
                    <strong>Canonical PNR Duplicate Check:</strong> Clear across all active and previously
                    sold units (FR-BUS-01).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                  <span>
                    <strong>Admin Eligibility Stamp:</strong>{" "}
                    {listing.latest_eligibility
                      ? `Approved (${listing.latest_eligibility.issuer_source}) on ${formatDhakaDateTime(listing.latest_eligibility.decided_at)}.`
                      : "Verified by LastCall Eligibility Review Desk prior to publication."}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#162040]" aria-hidden="true" />
                  <span>
                    <strong>Privacy Protection (NFR-PRIV-01):</strong> Private PNR &amp; booking proofs
                    remain hidden from public discovery; custody seals in{" "}
                    <code className="font-mono text-xs">ticket_ownership_history</code> upon Fulfilled handover.
                  </span>
                </li>
              </ul>

              <NidComplianceCallout compact />
            </div>

            <SellerSidebarCard
              listing={listing}
              following={following}
              followLoading={followLoading}
              isOwnListing={isOwnListing}
              onToggleFollow={handleToggleFollow}
              onReport={() => setReportOpen(true)}
              handoverSteps={[
                "Hold & Pay within 10:00 via Dual Checkout",
                "Digital Pass unlocks in Ticket Wallet (Pending Handover)",
                `Complete counter handover before ${formatDhakaTime(listing.bus_details.transfer_deadline_at)}`,
              ]}
            />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* EVENT TICKET DETAIL — Perforated Event Pass Hero                      */}
      {/* ===================================================================== */}
      {isEvent && listing.event_details && (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-[#E5E0D6] bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#162040] px-5 py-3 text-white">
              <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-wide uppercase">
                <Ticket className="h-4 w-4 text-[#F5B942]" aria-hidden="true" />
                <span>
                  EVENT PASS · {listing.event_details.issuer_name} ·{" "}
                  {listing.event_details.venue_name}
                </span>
              </div>
              <CountdownBadge
                deadline={listing.sales_cutoff_at}
                serverNow={serverNow}
                variant="dark"
                prefix="Transfer closes in"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3">
              <div className="p-6 lg:col-span-2 lg:border-r lg:border-dashed lg:border-[#E5E0D6]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="verified_transfer" label="Admin Eligibility Approved" />
                  <span className="rounded-md border border-[#E5E0D6] bg-[#F2EFE9] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#162040]">
                    {listing.event_details.seat_or_tier}
                  </span>
                </div>

                <h1 className="mt-3 font-display text-2xl font-bold text-[#162040] sm:text-3xl">
                  {listing.event_details.event_name}
                </h1>

                {listing.description && (
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">
                    {listing.description}
                  </p>
                )}

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                      Event Date &amp; Time
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#162040] tabular-nums">
                      {formatDhakaDateTime(listing.event_details.event_start_at)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                      Venue &amp; Area
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#162040]">
                      {listing.event_details.venue_name}
                    </p>
                    <p className="text-xs text-[#667085]">
                      {listing.area}, {listing.city}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#667085] uppercase">
                      Transfer Cutoff
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#B9282E] tabular-nums">
                      {formatDhakaTime(listing.event_details.transfer_deadline_at)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-between bg-[#FAF8F5]/60 p-6 text-center">
                <div className="space-y-2.5">
                  <span className="inline-block rounded-lg border border-[#E5E0D6] bg-white px-4 py-1.5 font-mono text-xs font-bold tracking-wider text-[#162040]">
                    {listing.event_details.seat_or_tier}
                  </span>
                  <div>
                    <StatusBadge status="verified_transfer" label="Verified Custody Chain" size="md" />
                  </div>
                </div>

                <div className="my-5">
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-mono text-sm text-[#667085] line-through tabular-nums">
                      {formatBDT(listing.original_price_minor)}
                    </span>
                    <span className="rounded bg-[#E9F7F1] px-2 py-0.5 font-mono text-xs font-bold text-[#0B7A57] tabular-nums">
                      -{discountPct}% OFF
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-3xl font-bold text-[#162040] tabular-nums">
                    {formatBDT(effectiveUnitMinor)}{" "}
                    <span className="text-base font-semibold text-[#4B5563]">BDT</span>
                  </p>
                </div>

                <div className="w-full space-y-2.5">
                  <button
                    type="button"
                    disabled={!canReserve || reserving}
                    onClick={handleReserve}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#162040] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:cursor-not-allowed disabled:bg-[#E5E0D6] disabled:text-[#667085] cursor-pointer"
                  >
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {reserving
                        ? "Locking Exclusive Hold..."
                        : isOwnListing
                          ? "Your Own Listing"
                          : !canReserve
                            ? "Pass Unavailable"
                            : `Reserve Pass — ${formatBDT(effectiveUnitMinor)}`}
                    </span>
                  </button>
                  <p className="font-mono text-[11px] text-[#667085] tabular-nums">
                    1 discrete ticket · 10:00 exclusive hold (FR-ORDER-02)
                  </p>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4 rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#162040]">
                  Issuer Eligibility &amp; Custody Verification
                </h2>
              </div>
              <ul className="space-y-2.5 text-sm text-[#4B5563]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                  <span>
                    <strong>Approved Handover Method:</strong>{" "}
                    {listing.event_details.permitted_handover_method}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                  <span>
                    <strong>Duplicate-Sale Guard:</strong> Canonical ticket reference verified unique
                    across active and sold listings (FR-EVENT-03).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                  <span>
                    <strong>Immutable Provenance:</strong> Custody remains <em>Pending Handover</em>{" "}
                    while Payment Verified and seals in{" "}
                    <code className="font-mono text-xs">ticket_ownership_history</code> upon Fulfilled
                    handover (FR-TCKT-02).
                  </span>
                </li>
              </ul>
            </div>

            <SellerSidebarCard
              listing={listing}
              following={following}
              followLoading={followLoading}
              isOwnListing={isOwnListing}
              onToggleFollow={handleToggleFollow}
              onReport={() => setReportOpen(true)}
              handoverSteps={[
                "Reserve Pass & complete Dual Checkout within 10:00",
                "Inspect Digital Pass in Ticket Wallet (Pending Handover)",
                `Complete authorised transfer before ${formatDhakaTime(listing.event_details.transfer_deadline_at)}`,
              ]}
            />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SURPLUS FOOD RESCUE DETAIL — Dynamic Time-Decay Ladder & Multi-Unit   */}
      {/* ===================================================================== */}
      {isFood && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left 2 Columns */}
          <div className="space-y-6 lg:col-span-2">
            {/* Hero Image with Zoom-on-Hover & Floating Badges */}
            <div className="group relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#E5E0D6] bg-[#F2EFE9] shadow-xs">
              <Image
                src={listing.image_url || "/images/listings/biryani_feast.jpg"}
                alt={listing.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 66vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#162040]/70 to-transparent" />
              <div className="absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 p-4">
                <CountdownBadge
                  deadline={listing.sales_cutoff_at}
                  serverNow={serverNow}
                  variant="dark"
                  suffix="until sales cutoff"
                />
                <span className="rounded-full bg-[#0B7A57] px-3 py-1 font-mono text-xs font-bold text-white shadow-xs tabular-nums">
                  {listing.available_units} of {listing.total_units} units available
                </span>
              </div>
              {discountPct > 0 && (
                <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-2">
                  <span className="rounded-md bg-white/95 px-2.5 py-1 font-mono text-xs font-bold text-[#0B7A57] shadow-xs tabular-nums">
                    -{discountPct}% OFF · SAVE {formatBDT(Math.max(0, listing.original_price_minor - effectiveUnitMinor))}
                  </span>
                </div>
              )}
            </div>

            {/* Title & Dietary Chips */}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F7F1] px-3 py-1 text-xs font-semibold text-[#0B7A57]">
                  <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                  Surplus Food Rescue
                </span>
                {listing.food_details?.food_category && (
                  <span className="rounded-full border border-[#E5E0D6] bg-white px-3 py-1 text-xs font-medium text-[#4B5563] capitalize">
                    {listing.food_details.food_category}
                  </span>
                )}
                {listing.food_details?.dietary_tags?.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#E5E0D6] bg-[#F2EFE9] px-2.5 py-1 text-xs font-medium text-[#162040]"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <h1 className="mt-3 font-display text-2xl font-bold text-[#162040] sm:text-3xl">
                {listing.title}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#4B5563]">
                <MapPin className="h-4 w-4 text-[#667085]" aria-hidden="true" />
                <span>
                  {listing.food_details?.pickup_address ||
                    `${listing.seller_display_name} · ${listing.area}, ${listing.city}`}
                </span>
              </p>
              {listing.description && (
                <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
                  {listing.description}
                </p>
              )}
            </div>

            {/* Dynamic Time-Decay Discount Ladder */}
            {sortedTiers.length > 0 && (
              <section className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#162040]">
                      Dynamic Time-Decay Discount Ladder
                    </h2>
                    <p className="text-xs text-[#667085]">
                      Automatic closing-hour markdowns (FR-PRICE-01..03). Reserving locks your tier.
                    </p>
                  </div>
                  <span className="rounded-md border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1 font-mono text-xs text-[#4B5563] tabular-nums">
                    Original: {formatBDT(listing.original_price_minor)}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {sortedTiers.map((tier) => {
                    const isActive =
                      dynamicPrice?.active_rule?.threshold_minutes === tier.threshold_minutes;
                    const tierPrice = Math.max(
                      100,
                      Math.round(
                        listing.original_price_minor * (1 - Number(tier.discount_percent) / 100)
                      )
                    );
                    const remainingMin = Math.max(
                      0,
                      (Date.parse(listing.sales_cutoff_at) -
                        (Number.isNaN(nowMs) ? Date.now() : nowMs)) /
                        60000
                    );
                    const statusLabel = isActive
                      ? "ACTIVE NOW"
                      : remainingMin < tier.threshold_minutes
                        ? "PASSED"
                        : "UPCOMING";

                    return (
                      <div
                        key={tier.threshold_minutes}
                        className={`rounded-xl border p-3.5 transition-all ${
                          isActive
                            ? "border-2 border-[#0B7A57] bg-[#E9F7F1]/55"
                            : "border-dashed border-[#E5E0D6] bg-[#FAF8F5]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#4B5563] tabular-nums">
                            ≤ {tier.threshold_minutes}m left
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              isActive
                                ? "bg-[#0B7A57] text-white"
                                : statusLabel === "PASSED"
                                  ? "bg-[#E5E0D6] text-[#4B5563]"
                                  : "bg-[#FEF6E6] text-[#8A5106]"
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-2 font-mono text-xl font-bold text-[#162040] tabular-nums">
                          {formatBDT(tierPrice)}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-[#0B7A57]">
                          {Math.round(Number(tier.discount_percent))}% OFF
                          {isActive ? " · FROZEN AT RESERVATION" : ""}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Pickup & Suitability Window Card */}
            {listing.food_details && (
              <section className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#0B7A57]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-[#162040]">
                      Pickup Window &amp; Suitability Safety
                    </h2>
                  </div>
                  <span className="rounded-md bg-[#F2EFE9] px-2.5 py-1 font-mono text-xs font-semibold text-[#162040] tabular-nums">
                    Asia/Dhaka (+06:00)
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3">
                    <p className="font-mono text-[10px] font-semibold text-[#667085] uppercase">
                      Window Opens
                    </p>
                    <p className="mt-1 font-mono text-xs font-bold text-[#162040] tabular-nums">
                      {formatDhakaTime(listing.food_details.pickup_start_at)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3">
                    <p className="font-mono text-[10px] font-semibold text-[#667085] uppercase">
                      Pickup Cutoff
                    </p>
                    <p className="mt-1 font-mono text-xs font-bold text-[#B9282E] tabular-nums">
                      {formatDhakaTime(listing.food_details.pickup_end_at)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3">
                    <p className="font-mono text-[10px] font-semibold text-[#667085] uppercase">
                      Suitability Limit
                    </p>
                    <p className="mt-1 font-mono text-xs font-bold text-[#162040] tabular-nums">
                      {formatDhakaTime(listing.food_details.suitability_limit_at)}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs text-[#4B5563]">
                  Each unit contains{" "}
                  <strong>
                    {listing.food_details.portions_per_unit}{" "}
                    {listing.food_details.portions_per_unit === 1 ? "portion" : "portions"}
                  </strong>
                  . Present your LastCall order ID at{" "}
                  <strong>{listing.food_details.pickup_address}</strong> before pickup cutoff.
                  Uncollected paid orders transition to Missed with no automatic restock or refund.
                </p>
              </section>
            )}

            {/* Verified Photo Reviews */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#162040]">
                  Verified Buyer Reviews
                </h2>
                {listing.seller_review_count ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F7F1] px-3 py-1 font-mono text-xs font-semibold text-[#0B7A57] tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-[#0B7A57]" aria-hidden="true" />
                    {Number(listing.seller_rating ?? 0).toFixed(1)} from {listing.seller_review_count}{" "}
                    verified pickups
                  </span>
                ) : null}
              </div>

              {listing.reviews && listing.reviews.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {listing.reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-xl border border-[#E5E0D6] bg-white p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#162040]">{rev.buyer_name}</p>
                          <p className="font-mono text-[11px] text-[#667085] tabular-nums">
                            {formatDhakaTime(rev.created_at)}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F7F1] px-2 py-0.5 text-[11px] font-semibold text-[#0B7A57]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Verified Order
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 text-[#C97A10]" aria-label={`${rev.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < rev.rating ? "fill-[#C97A10] text-[#C97A10]" : "text-[#E5E0D6]"
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>

                      {rev.review_image_url && (
                        <div className="relative h-36 w-full overflow-hidden rounded-lg border border-[#E5E0D6] bg-[#F2EFE9]">
                          <Image
                            src={rev.review_image_url}
                            alt={`Photo review by ${rev.buyer_name}`}
                            fill
                            sizes="(max-width: 640px) 100vw, 320px"
                            className="object-cover"
                          />
                        </div>
                      )}

                      {rev.review_text && (
                        <p className="text-sm text-[#4B5563]">{rev.review_text}</p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5E0D6] bg-white p-5 text-sm text-[#667085]">
                  No buyer reviews yet for this lot. Reviews unlock only after a verified Fulfilled
                  pickup (FR-REVIEW-01).
                </div>
              )}
            </section>
          </div>

          {/* Right Sticky Reserve & Seller Sidebar */}
          <aside className="space-y-5">
            <div className="lg:sticky lg:top-24 space-y-5">
              <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5 shadow-sm">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-[#667085] uppercase">
                  Price per unit ({listing.food_details?.portions_per_unit ?? 1} portions)
                </p>
                <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-3xl font-bold text-[#162040] tabular-nums">
                    {formatBDT(effectiveUnitMinor)}
                  </span>
                  <span className="font-mono text-sm text-[#667085] line-through tabular-nums">
                    {formatBDT(listing.original_price_minor)}
                  </span>
                  {discountPct > 0 && (
                    <span className="rounded bg-[#0B7A57] px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
                      -{discountPct}% OFF
                    </span>
                  )}
                </div>

                {/* Quantity Selector */}
                <div className="mt-4 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#162040]">Reserve Quantity</span>
                    <span className="font-mono text-xs font-semibold text-[#0B7A57] tabular-nums">
                      {listing.available_units} available
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-3">
                    <div className="inline-flex items-center rounded-lg border border-[#E5E0D6] bg-white">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={quantity <= 1}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="flex h-9 w-9 items-center justify-center text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span className="w-10 text-center font-mono text-sm font-bold text-[#162040] tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={quantity >= Math.max(1, listing.available_units)}
                        onClick={() =>
                          setQuantity((q) => Math.min(Math.max(1, listing.available_units), q + 1))
                        }
                        className="flex h-9 w-9 items-center justify-center text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-[#667085]">Frozen Quote</p>
                      <p className="font-mono text-base font-bold text-[#162040] tabular-nums">
                        {formatBDT(totalMinor)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 flex items-start gap-2 rounded-lg bg-[#F2EFE9] p-3 text-xs text-[#4B5563]">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#162040]" aria-hidden="true" />
                  <span>
                    Reserving locks {quantity} {quantity === 1 ? "unit" : "units"} exclusively for
                    10 min &amp; freezes your {formatBDT(totalMinor)} quote (FR-ORDER-04).
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!canReserve || reserving}
                  onClick={handleReserve}
                  className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#E6484D] px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#C9363B] disabled:cursor-not-allowed disabled:bg-[#E5E0D6] disabled:text-[#646B7A] cursor-pointer"
                >
                  <span>
                    {reserving
                      ? "Locking Exclusive Hold..."
                      : isOwnListing
                        ? "Your Own Listing"
                        : !canReserve
                          ? isExpired
                            ? "Sales Cutoff Passed"
                            : "All Units Reserved"
                          : `Reserve & Lock Price — ${formatBDT(totalMinor)}`}
                  </span>
                </button>

                <ul className="mt-4 space-y-1.5 border-t border-[#E5E0D6] pt-3 text-xs text-[#4B5568]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                    <span>Exclusive 10-Minute Hold Lock</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                    <span>SSLCOMMERZ Sandbox Protected</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                    <span>Admin-Verified Seller &amp; Custody</span>
                  </li>
                </ul>

                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[#667085] hover:text-[#B9282E] cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Report this listing</span>
                </button>
              </div>

              <SellerSidebarCard
                listing={listing}
                following={following}
                followLoading={followLoading}
                isOwnListing={isOwnListing}
                onToggleFollow={handleToggleFollow}
                onReport={() => setReportOpen(true)}
              />
            </div>
          </aside>
        </div>
      )}

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetLabel={listing.title}
        listingId={listing.id}
        reportedUserId={listing.seller_id}
      />
    </div>
  );
}

function SellerSidebarCard({
  listing,
  following,
  followLoading,
  isOwnListing,
  onToggleFollow,
  onReport,
  handoverSteps,
}: {
  listing: Listing;
  following: boolean;
  followLoading: boolean;
  isOwnListing: boolean;
  onToggleFollow: () => void;
  onReport: () => void;
  handoverSteps?: string[];
}) {
  return (
    <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5 space-y-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#162040]">
              {listing.seller_display_name}
            </h3>
            <p className="text-xs text-[#667085] capitalize">
              {listing.seller_type.replace(/_/g, " ")} · {listing.area}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F7F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7A57]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            KYC Verified
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] p-2.5 text-center">
            <p className="font-mono text-sm font-bold text-[#162040] tabular-nums">
              {listing.seller_rating ? Number(listing.seller_rating).toFixed(1) : "5.0"} ★
            </p>
            <p className="text-[11px] text-[#667085]">
              {listing.seller_review_count ?? 0} Reviews
            </p>
          </div>
          <div className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] p-2.5 text-center">
            <p className="font-mono text-sm font-bold text-[#162040] tabular-nums">
              {listing.seller_follower_count ?? 0}
            </p>
            <p className="text-[11px] text-[#667085]">Followers</p>
          </div>
        </div>
      </div>

      {!isOwnListing && (
        <button
          type="button"
          disabled={followLoading}
          onClick={onToggleFollow}
          className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            following
              ? "border-[#0B7A57]/35 bg-[#E9F7F1] text-[#0B7A57] hover:bg-[#D5EFE4]"
              : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${following ? "fill-[#0B7A57]" : ""}`} aria-hidden="true" />
          <span>{following ? "Following Seller" : "Follow Seller"}</span>
        </button>
      )}

      {handoverSteps && handoverSteps.length > 0 && (
        <div className="border-t border-[#E5E0D6] pt-4 space-y-2.5">
          <p className="text-xs font-semibold text-[#162040]">Authorised Handover Steps</p>
          <ol className="space-y-2 text-xs text-[#4B5563]">
            {handoverSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F2EFE9] font-mono text-[11px] font-bold text-[#162040]">
                  {idx + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>

          <button
            type="button"
            onClick={onReport}
            className="mt-2 flex w-full items-center justify-center gap-1.5 border-t border-[#E5E0D6] pt-3 text-xs font-medium text-[#667085] hover:text-[#B9282E] cursor-pointer"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Report Listing</span>
          </button>
        </div>
      )}
    </div>
  );
}
