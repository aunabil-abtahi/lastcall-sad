import { NextResponse, type NextRequest } from "next/server";
import { requireSeller } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { hydratePublicListings } from "@/lib/listings-query";
import { runMaintenanceSweep } from "@/lib/maintenance";
import { hydrateOrderSummaries } from "@/lib/orders-query";
import type { Review, SellerAnalytics } from "@/lib/types";

/**
 * GET /api/seller/dashboard
 * FR-BI-01: Real-time Seller BI Analytics backed by PostgreSQL view `view_seller_analytics`
 * with clean zero-state defaults for newly onboarded sellers.
 */
export async function GET(req: NextRequest) {
  try {
    const authRes = await requireSeller(req, { csrf: false });
    if (authRes.response) return authRes.response;

    try {
      await runMaintenanceSweep();
    } catch {
      // Non-fatal
    }

    const uid = authRes.auth.user.id;
    const [analyticsRes, listingIdsRes, orderIdsRes, reviewsRes, nowRes] = await Promise.all([
      query<SellerAnalytics>(
        `SELECT * FROM public.view_seller_analytics WHERE seller_id = $1 LIMIT 1`,
        [uid]
      ),
      query<{ id: number }>(
        `SELECT id FROM public.listings WHERE seller_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [uid]
      ),
      query<{ id: number }>(
        `
        SELECT o.id
        FROM public.orders o
        JOIN public.listings l ON l.id = o.listing_id
        WHERE l.seller_id = $1
        ORDER BY o.created_at DESC
        LIMIT 50
        `,
        [uid]
      ),
      query<Review>(
        `
        SELECT review_id AS id, order_id, listing_id, listing_title, listing_category,
               buyer_id, buyer_name, buyer_avatar_url, seller_id, seller_display_name,
               rating, review_text, review_image_url, created_at
        FROM public.view_listing_reviews
        WHERE seller_id = $1
        ORDER BY created_at DESC
        LIMIT 50
        `,
        [uid]
      ),
      query<{ now: string }>("SELECT NOW()::TEXT AS now"),
    ]);

    const serverNow = nowRes.rows[0]?.now ?? new Date().toISOString();

    const analytics: SellerAnalytics = analyticsRes.rows[0] ?? {
      seller_id: uid,
      seller_name: authRes.auth.user.full_name,
      seller_type: authRes.auth.user.seller_profile?.seller_type ?? "individual_ticket_seller",
      business_name: authRes.auth.user.seller_profile?.business_name ?? authRes.auth.user.full_name,
      verification_status: authRes.auth.user.seller_profile?.verification_status ?? "approved",
      total_listings: 0,
      active_listings: 0,
      total_revenue_minor: 0,
      fulfilled_revenue_minor: 0,
      paid_orders: 0,
      fulfilled_orders: 0,
      total_units_sold: 0,
      average_rating: 0,
      review_count: 0,
      follower_count: 0,
    };

    const [listings, recentOrders] = await Promise.all([
      hydratePublicListings(
        listingIdsRes.rows.map((r) => r.id),
        { currentUserId: uid, includeDraftDetails: true, nowMs: new Date(serverNow).getTime() }
      ),
      hydrateOrderSummaries(orderIdsRes.rows.map((r) => r.id)),
    ]);

    return NextResponse.json({
      analytics,
      listings,
      recentOrders,
      reviews: reviewsRes.rows,
      serverNow,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
