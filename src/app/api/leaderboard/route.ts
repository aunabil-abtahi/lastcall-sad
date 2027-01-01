import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { LeaderboardRow, VendorSummary } from "@/lib/types";

/**
 * GET /api/leaderboard
 * Public Food Savings Leaderboard (FR-GAME-01) backed by view_food_savings_leaderboard
 * plus verified vendor impact summary from view_seller_analytics.
 */
export async function GET() {
  try {
    const [lbRes, vendorRes] = await Promise.all([
      query<LeaderboardRow>(
        `
        SELECT rank, buyer_id, buyer_name, buyer_avatar_url, fulfilled_orders,
               rescued_units, total_spent_minor, total_saved_minor, currency
        FROM public.view_food_savings_leaderboard
        ORDER BY rank ASC
        LIMIT 10
        `
      ),
      query<VendorSummary>(
        `
        SELECT vsa.seller_id, vsa.seller_type,
               COALESCE(vsa.business_name, vsa.seller_name) AS business_name,
               vsa.active_listings, vsa.fulfilled_orders, vsa.total_units_sold,
               vsa.average_rating, vsa.review_count
        FROM public.view_seller_analytics vsa
        JOIN public.users u ON u.id = vsa.seller_id
        JOIN public.seller_profiles sp ON sp.user_id = vsa.seller_id
        WHERE sp.verification_status = 'approved'
          AND u.account_status = 'active'
        ORDER BY vsa.total_units_sold DESC, vsa.average_rating DESC
        LIMIT 10
        `
      ),
    ]);

    return NextResponse.json({
      leaderboard: lbRes.rows,
      vendors: vendorRes.rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
