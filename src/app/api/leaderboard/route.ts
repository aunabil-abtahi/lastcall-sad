import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { LeaderboardRow, SellerAnalytics } from "@/lib/types";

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
      query<SellerAnalytics>(
        `
        SELECT *
        FROM public.view_seller_analytics
        WHERE verification_status = 'approved'
        ORDER BY total_units_sold DESC, average_rating DESC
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
