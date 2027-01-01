import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { FollowedSellerSummary } from "@/lib/types";

async function listFollowedSellers(userId: number): Promise<FollowedSellerSummary[]> {
  const res = await query<FollowedSellerSummary>(
    `
    SELECT
      fs.seller_id,
      COALESCE(sp.business_name, u.full_name) AS seller_display_name,
      COALESCE(sp.seller_type, 'individual_ticket_seller') AS seller_type,
      loc.city,
      loc.area,
      COALESCE(vsa.active_listings, 0)::INT AS active_listings,
      COALESCE(vsa.average_rating, 0.0) AS average_rating,
      COALESCE(vsa.review_count, 0)::INT AS review_count,
      fs.followed_at
    FROM public.followed_sellers fs
    JOIN public.users u ON u.id = fs.seller_id
    LEFT JOIN public.seller_profiles sp ON sp.user_id = fs.seller_id
    LEFT JOIN public.locations loc ON loc.id = u.location_id
    LEFT JOIN public.view_seller_analytics vsa ON vsa.seller_id = fs.seller_id
    WHERE fs.follower_id = $1
    ORDER BY fs.followed_at DESC
    `,
    [userId]
  );
  return res.rows;
}

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const follows = await listFollowedSellers(authRes.auth.user.id);
    return NextResponse.json({ follows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = (await req.json()) as { seller_id?: number };
    const sellerId = Number(body.seller_id);
    if (!Number.isInteger(sellerId) || sellerId <= 0) {
      return NextResponse.json({ error: "Valid seller_id is required." }, { status: 400 });
    }
    if (sellerId === authRes.auth.user.id) {
      return NextResponse.json({ error: "You cannot follow yourself." }, { status: 400 });
    }

    const sellerRes = await query(
      `
      SELECT 1
      FROM public.users u
      WHERE u.id = $1
        AND u.account_status = 'active'
        AND (
          u.can_sell_individual
          OR EXISTS (
            SELECT 1 FROM public.seller_profiles sp
            WHERE sp.user_id = u.id AND sp.verification_status = 'approved'
          )
        )
      `,
      [sellerId]
    );
    if (sellerRes.rows.length === 0) {
      return NextResponse.json({ error: "Seller not found." }, { status: 404 });
    }

    // Idempotent insert protected by composite PK (follower_id, seller_id) (FR-FOLLOW-01)
    await query(
      `
      INSERT INTO public.followed_sellers (follower_id, seller_id)
      VALUES ($1, $2)
      ON CONFLICT (follower_id, seller_id) DO NOTHING
      `,
      [authRes.auth.user.id, sellerId]
    );

    const follows = await listFollowedSellers(authRes.auth.user.id);
    return NextResponse.json({ follows }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
