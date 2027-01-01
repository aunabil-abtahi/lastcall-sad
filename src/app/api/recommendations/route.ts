import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { ACTIVE_SELLER_CONDITION } from "@/lib/catalogue";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { hydratePublicListings } from "@/lib/listings-query";

/**
 * GET /api/recommendations
 * FR-RECOM-01: 4-tier personalized "For You" ranking up to 12 reservable listings:
 * Tier 4 = Followed Seller, Tier 3 = Saved Preferences, Tier 2 = Historical Completed Purchases,
 * Tier 1 = City/Area Proximity, tie-broken by nearest sales_cutoff_at.
 */
export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const uid = authRes.auth.user.id;
    const res = await query<{
      listing_id: number;
      tier: number;
      reason: string;
    }>(
      `
      WITH prefs AS (
        SELECT preferred_category, preferred_city, preferred_area
        FROM public.user_preferences
        WHERE user_id = $1
      ),
      user_loc AS (
        SELECT loc.city, loc.area
        FROM public.users u
        LEFT JOIN public.locations loc ON loc.id = u.location_id
        WHERE u.id = $1
      ),
      past_cats AS (
        SELECT DISTINCT l.category
        FROM public.orders o
        JOIN public.listings l ON l.id = o.listing_id
        WHERE o.buyer_id = $1 AND o.order_status IN ('confirmed', 'fulfilled')
      )
      SELECT
        vc.listing_id,
        CASE
          WHEN EXISTS (
            SELECT 1 FROM public.followed_sellers fs
            WHERE fs.follower_id = $1 AND fs.seller_id = vc.seller_id
          ) THEN 4
          WHEN EXISTS (
            SELECT 1 FROM prefs p
            WHERE (p.preferred_category IS NOT NULL AND (
                     vc.category = p.preferred_category OR
                     EXISTS (SELECT 1 FROM public.food_offer_details fod WHERE fod.listing_id = vc.listing_id AND fod.food_category = p.preferred_category)
                   ))
               OR (p.preferred_area IS NOT NULL AND LOWER(vc.area) = LOWER(p.preferred_area))
               OR (p.preferred_city IS NOT NULL AND LOWER(vc.city) = LOWER(p.preferred_city))
          ) THEN 3
          WHEN EXISTS (SELECT 1 FROM past_cats pc WHERE pc.category = vc.category) THEN 2
          WHEN EXISTS (
            SELECT 1 FROM user_loc ul
            WHERE (ul.area IS NOT NULL AND LOWER(vc.area) = LOWER(ul.area))
               OR (ul.city IS NOT NULL AND LOWER(vc.city) = LOWER(ul.city))
          ) THEN 1
          ELSE 0
        END AS tier,
        CASE
          WHEN EXISTS (
            SELECT 1 FROM public.followed_sellers fs
            WHERE fs.follower_id = $1 AND fs.seller_id = vc.seller_id
          ) THEN 'From a vendor you follow'
          WHEN EXISTS (
            SELECT 1 FROM prefs p
            WHERE (p.preferred_category IS NOT NULL AND (
                     vc.category = p.preferred_category OR
                     EXISTS (SELECT 1 FROM public.food_offer_details fod WHERE fod.listing_id = vc.listing_id AND fod.food_category = p.preferred_category)
                   ))
               OR (p.preferred_area IS NOT NULL AND LOWER(vc.area) = LOWER(p.preferred_area))
               OR (p.preferred_city IS NOT NULL AND LOWER(vc.city) = LOWER(p.preferred_city))
          ) THEN 'Matches your saved discovery preferences'
          WHEN EXISTS (SELECT 1 FROM past_cats pc WHERE pc.category = vc.category) THEN 'Based on your completed rescues'
          WHEN EXISTS (
            SELECT 1 FROM user_loc ul
            WHERE (ul.area IS NOT NULL AND LOWER(vc.area) = LOWER(ul.area))
               OR (ul.city IS NOT NULL AND LOWER(vc.city) = LOWER(ul.city))
          ) THEN 'Near your area'
          ELSE 'Ending soon on LastCall'
        END AS reason
      FROM public.view_public_catalogue vc
      WHERE vc.seller_id <> $1
        AND ${ACTIVE_SELLER_CONDITION}
      ORDER BY tier DESC, vc.sales_cutoff_at ASC
      LIMIT 12
      `,
      [uid]
    );

    const nowRes = await query<{ now: string }>("SELECT NOW()::TEXT AS now");
    const serverNow = nowRes.rows[0]?.now ?? new Date().toISOString();

    const listings = await hydratePublicListings(
      res.rows.map((r) => r.listing_id),
      { currentUserId: uid, nowMs: new Date(serverNow).getTime() }
    );

    const metaMap = new Map(res.rows.map((r) => [r.listing_id, r]));
    for (const l of listings) {
      const m = metaMap.get(l.id);
      if (m) {
        l.recommendation_tier = m.tier;
        l.recommendation_reason = m.reason;
      }
    }

    return NextResponse.json({ listings, serverNow });
  } catch (err) {
    return handleApiError(err);
  }
}
