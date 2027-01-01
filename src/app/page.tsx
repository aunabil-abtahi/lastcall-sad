import React from "react";
import { ACTIVE_SELLER_CONDITION } from "@/lib/catalogue";
import { isDatabaseConfigured, query } from "@/lib/db";
import { hydratePublicListings } from "@/lib/listings-query";
import type { Location } from "@/lib/types";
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
        WHERE ${ACTIVE_SELLER_CONDITION}
        ORDER BY vc.sales_cutoff_at ASC
        LIMIT 150
        `
      ),
      query<{ listing_id: number; server_now: string }>(
        `
        SELECT vc.listing_id, NOW()::TEXT AS server_now
        FROM public.view_public_catalogue vc
        WHERE vc.sales_cutoff_at <= NOW() + INTERVAL '60 minutes'
          AND ${ACTIVE_SELLER_CONDITION}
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
  } catch (err) {
    // The client component retries through /api/listings and shows its own error state
    console.error("[home] initial marketplace load failed:", err);
    return undefined;
  }
}

export default async function MarketplaceHomePage() {
  const initialData = await loadInitialMarketplaceData();
  return <MarketplaceHomeClient initialData={initialData} />;
}
