import { revalidateTag, unstable_cache } from "next/cache";
import { isDatabaseConfigured, query } from "@/lib/db";

export const IMPACT_STATS_TAG = "impact-stats";

export interface ImpactStats {
  mealsRescued: number;
  totalSavedMinor: number;
}

const ZERO_STATS: ImpactStats = {
  mealsRescued: 0,
  totalSavedMinor: 0,
};

async function fetchImpactStatsFromDb(): Promise<ImpactStats> {
  const res = await query<{
    meals_rescued: number | string;
    total_saved_minor: number | string;
  }>(
    `
    SELECT
      COALESCE(SUM(CASE WHEN l.category = 'food' THEN o.quantity ELSE 0 END), 0)::BIGINT AS meals_rescued,
      COALESCE(SUM(GREATEST((l.original_price_minor * o.quantity) - o.quoted_amount_minor, 0)), 0)::BIGINT AS total_saved_minor
    FROM public.orders o
    JOIN public.listings l ON l.id = o.listing_id
    WHERE o.order_status = 'fulfilled'
    `
  );
  const row = res.rows[0];
  return {
    mealsRescued: Number(row?.meals_rescued ?? 0),
    totalSavedMinor: Number(row?.total_saved_minor ?? 0),
  };
}

const getCachedImpactStats = unstable_cache(
  fetchImpactStatsFromDb,
  ["lastcall-impact-stats"],
  { revalidate: 60, tags: [IMPACT_STATS_TAG] }
);

/** Falls back to zeros outside the cache, so one failed query is not shown for a whole minute. */
export async function getImpactStats(): Promise<ImpactStats> {
  if (!isDatabaseConfigured()) return ZERO_STATS;
  try {
    return await getCachedImpactStats();
  } catch {
    return ZERO_STATS;
  }
}

export function revalidateImpactStats(): void {
  try {
    revalidateTag(IMPACT_STATS_TAG);
  } catch {
    // Safe outside Next.js request context (e.g. Vitest)
  }
}
