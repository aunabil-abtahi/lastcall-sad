import React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  Clock,
  CreditCard,
  Flame,
  LayoutGrid,
  ShieldCheck,
  Ticket,
  UtensilsCrossed,
} from "lucide-react";
import { isDatabaseConfigured, query } from "@/lib/db";
import { hydratePublicListings } from "@/lib/listings-query";
import { calcDiscountPercent, formatBDT } from "@/lib/format";
import type { Listing, Location } from "@/lib/types";
import { CountdownBadge } from "@/components/CountdownBadge";
import {
  MarketplaceHomeClient,
  type MarketplaceInitialData,
} from "@/components/MarketplaceHomeClient";

export const dynamic = "force-dynamic";

async function loadInitialMarketplaceData(): Promise<MarketplaceInitialData | undefined> {
  if (!isDatabaseConfigured()) return undefined;

  try {
    const [idRes, expRes, locRes] = await Promise.all([
      query<{ listing_id: number; server_now: string }>(
        `
        SELECT vc.listing_id, NOW()::TEXT AS server_now
        FROM public.view_public_catalogue vc
        ORDER BY vc.sales_cutoff_at ASC
        LIMIT 150
        `
      ),
      query<{ listing_id: number; server_now: string }>(
        `
        SELECT vc.listing_id, NOW()::TEXT AS server_now
        FROM public.view_public_catalogue vc
        WHERE vc.sales_cutoff_at <= NOW() + INTERVAL '60 minutes'
        ORDER BY vc.sales_cutoff_at ASC
        LIMIT 12
        `
      ),
      query<Location>(
        `
        SELECT id, city, area, address_line
        FROM public.locations
        ORDER BY city ASC, area ASC
        `
      ),
    ]);

    const serverNow =
      idRes.rows[0]?.server_now ?? expRes.rows[0]?.server_now ?? new Date().toISOString();
    const nowMs = new Date(serverNow).getTime();

    const catalogueIds = idRes.rows.map((r) => r.listing_id);
    const expiringIds = expRes.rows.map((r) => r.listing_id);
    const unionIds = Array.from(new Set([...catalogueIds, ...expiringIds]));

    const hydratedAll = await hydratePublicListings(unionIds, {
      currentUserId: null,
      includeDraftDetails: false,
      nowMs,
    });
    const hydratedById = new Map(hydratedAll.map((item) => [item.id, item]));

    const listings = catalogueIds
      .map((id) => hydratedById.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
    const expiringSoon = expiringIds
      .map((id) => hydratedById.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    return {
      listings,
      expiringSoon,
      locations: locRes.rows,
      serverNow,
    };
  } catch {
    return undefined;
  }
}

function pickSpotlightDeal(data?: MarketplaceInitialData): Listing | null {
  if (!data) return null;
  const pool = data.expiringSoon.length > 0 ? data.expiringSoon : data.listings;
  const active = pool.filter((l) => l.available_units > 0);
  if (active.length === 0) return pool[0] ?? null;
  return [...active].sort(
    (a, b) =>
      calcDiscountPercent(b.original_price_minor, b.effective_price_minor || b.sale_price_minor) -
      calcDiscountPercent(a.original_price_minor, a.effective_price_minor || a.sale_price_minor)
  )[0];
}

export default async function MarketplaceHomePage() {
  const initialData = await loadInitialMarketplaceData();
  const spotlight = pickSpotlightDeal(initialData);
  const allListings = initialData?.listings ?? [];
  const foodCount = allListings.filter((l) => l.category === "food").length;
  const busCount = allListings.filter((l) => l.category === "bus_ticket").length;
  const eventCount = allListings.filter((l) => l.category === "event_ticket").length;

  const spotlightPrice = spotlight
    ? spotlight.effective_price_minor || spotlight.sale_price_minor
    : 0;
  const spotlightDiscount = spotlight
    ? calcDiscountPercent(spotlight.original_price_minor, spotlightPrice)
    : 0;

  return (
    <div>
      {/* Rich Asymmetric 2-Column Merchandising Hero (.hero-mesh-navy) */}
      <section className="hero-mesh-navy overflow-hidden border-b border-white/10 text-white">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-12">
          {/* Left Column: Value Prop + Quick Jump + Trust Badges */}
          <div className="animate-fade-slide-up space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#34D399]/35 bg-[#0B7A57]/20 px-3 py-1 font-mono text-[11px] font-bold tracking-wider text-[#6EE7B7] uppercase">
              <span className="h-2 w-2 rounded-full bg-[#34D399]" aria-hidden="true" />
              Live Across Bangladesh
            </span>

            <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-4xl lg:text-[46px]">
              Time-sensitive surplus food &amp; verified seats, before cutoff.
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
              Lock dynamic closing-hour meal markdowns and admin-verified Event &amp; Intercity Bus
              tickets nationwide with exclusive 10-minute holds and SSLCOMMERZ protection.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#live-marketplace"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E6484D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C9363B]"
              >
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span>Explore Live Deals</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <Link
                href="/seller/listings/new"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/15"
              >
                <span>Sell Surplus / Ticket</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-medium text-white/80">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                KYC-Verified Sellers
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#F5B942]" aria-hidden="true" />
                10-Min Exclusive Hold
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CreditCard className="h-4 w-4 text-[#6EE7B7]" aria-hidden="true" />
                SSLCOMMERZ Checkout
              </span>
            </div>
          </div>

          {/* Right Column: Featured Flash Deal Spotlight Card */}
          <div className="animate-fade-slide-up lg:col-span-5" style={{ animationDelay: "80ms" }}>
            {spotlight ? (
              <Link
                href={`/listings/${spotlight.id}`}
                className="card-commerce group block overflow-hidden rounded-2xl border border-white/15 bg-white text-[#162040]"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#F2EFE9]">
                  <Image
                    src={spotlight.image_url || "/images/listings/biryani_feast.jpg"}
                    alt={spotlight.title}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 420px"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#162040]/75 via-[#162040]/15 to-transparent" />
                  <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6484D] px-2.5 py-1 font-mono text-[11px] font-bold text-white uppercase">
                      <Flame className="h-3 w-3" aria-hidden="true" />
                      Flash Spotlight
                    </span>
                    {spotlightDiscount > 0 && (
                      <span className="rounded-md bg-[#0B7A57] px-2.5 py-1 font-mono text-xs font-bold text-white tabular-nums">
                        -{spotlightDiscount}% OFF
                      </span>
                    )}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-3">
                    <CountdownBadge
                      deadline={spotlight.sales_cutoff_at}
                      serverNow={initialData?.serverNow}
                      variant="dark"
                    />
                    <span className="font-mono text-[11px] font-semibold text-white/95">
                      {spotlight.area}, {spotlight.city}
                    </span>
                  </div>
                </div>

                <div className="p-4">
                  <p className="text-[11px] font-semibold tracking-wider text-[#0B7A57] uppercase">
                    {spotlight.seller_display_name} · Verified Deal
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold leading-snug text-[#162040] line-clamp-1">
                    {spotlight.title}
                  </h2>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-bold text-[#162040] tabular-nums">
                        {formatBDT(spotlightPrice)}
                      </span>
                      <span className="font-mono text-xs text-[#646B7A] line-through tabular-nums">
                        {formatBDT(spotlight.original_price_minor)}
                      </span>
                    </div>
                    <span className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#E6484D] px-4 py-2 text-xs font-semibold text-white transition-colors group-hover:bg-[#C9363B]">
                      <span>Claim Now</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            ) : (
              <div className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-xs">
                <p className="font-mono text-xs font-bold tracking-wider text-[#6EE7B7] uppercase">
                  Ready for Live Drops
                </p>
                <p className="mt-2 font-display text-xl font-bold text-white">
                  Fresh closing-hour deals drop daily across Bangladesh.
                </p>
                <p className="mt-2 text-sm text-white/75">
                  Browse verified food rescue lots, event passes, and intercity bus seats below.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Visual Category Tiles Row */}
      <section className="mx-auto max-w-[1200px] px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <a
            href="#live-marketplace"
            className="card-commerce flex items-center gap-3 rounded-xl border border-[#E5E0D6] bg-white p-3.5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#162040] text-white">
              <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-[#162040]">
                All Live Deals
              </p>
              <p className="font-mono text-xs text-[#646B7A] tabular-nums">
                {allListings.length} active
              </p>
            </div>
          </a>

          <a
            href="#live-marketplace"
            className="card-commerce flex items-center gap-3 rounded-xl border border-[#0B7A57]/25 bg-[#E9F7F1]/55 p-3.5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B7A57] text-white">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-[#162040]">
                Surplus Food Rescue
              </p>
              <p className="font-mono text-xs text-[#0B7A57] tabular-nums">
                {foodCount} lots live
              </p>
            </div>
          </a>

          <a
            href="#live-marketplace"
            className="card-commerce flex items-center gap-3 rounded-xl border border-[#C97A10]/25 bg-[#FEF6E6]/70 p-3.5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C97A10] text-white">
              <Bus className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-[#162040]">
                Intercity Bus Seats
              </p>
              <p className="font-mono text-xs text-[#8A5106] tabular-nums">
                {busCount} verified
              </p>
            </div>
          </a>

          <a
            href="#live-marketplace"
            className="card-commerce flex items-center gap-3 rounded-xl border border-[#E5E0D6] bg-[#F2EFE9]/80 p-3.5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1E2954] text-[#F5B942]">
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-[#162040]">
                Verified Event Passes
              </p>
              <p className="font-mono text-xs text-[#4B5568] tabular-nums">
                {eventCount} verified
              </p>
            </div>
          </a>
        </div>
      </section>

      {/* Main Live Catalogue (preserves full interactive search, filters, sorting & polling) */}
      <div id="live-marketplace" className="scroll-mt-20">
        <MarketplaceHomeClient initialData={initialData} />
      </div>

      {/* E-Commerce Trust & How-It-Works Strip */}
      <section className="mx-auto max-w-[1200px] px-4 pt-6 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-bold tracking-wider text-[#0B7A57] uppercase">
                How LastCall Protects Every Deal
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#162040]">
                Three steps to verified savings
              </h2>
            </div>
            <Link
              href="/terms"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#162040] hover:underline"
            >
              <span>Read Verification &amp; Custody Policy</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#162040] font-mono text-sm font-bold text-white">
                01
              </span>
              <h3 className="mt-3 font-display text-base font-bold text-[#162040]">
                Lock Your Deal
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4B5568]">
                Reserve surplus meal lots or verified ticket seats with an atomic row lock that freezes your discounted ৳ price for 10 minutes.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6484D] font-mono text-sm font-bold text-white">
                02
              </span>
              <h3 className="mt-3 font-display text-base font-bold text-[#162040]">
                Pay Safely via SSLCOMMERZ
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4B5568]">
                Complete checkout through SSLCOMMERZ Sandbox (bKash, Nagad, Rocket, or Cards) with server-to-server validation and idempotent callbacks.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B7A57] font-mono text-sm font-bold text-white">
                03
              </span>
              <h3 className="mt-3 font-display text-base font-bold text-[#162040]">
                Verified Pickup / Custody Handover
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4B5568]">
                Show your handover code at pickup or counter reassignment. Ticket ownership seals permanently in your Digital Ticket Wallet once Fulfilled.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0B7A57]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Zero duplicate-PNR resales
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
