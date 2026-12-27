import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { Report } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const res = await query<Report>(
      `
      SELECT
        r.id, r.reporter_id, rep.full_name AS reporter_name,
        r.reported_user_id, ru.full_name AS reported_user_name,
        r.listing_id, l.title AS listing_title,
        r.post_id, p.title AS post_title,
        r.report_reason, r.report_status, r.reviewed_by,
        rev.full_name AS reviewed_by_name, r.resolution_note,
        r.created_at, r.reviewed_at,
        COALESCE((
          SELECT COUNT(*)::INT
          FROM public.orders o
          WHERE o.listing_id = r.listing_id
            AND o.order_status IN ('confirmed', 'fulfilled')
        ), 0) AS affected_paid_orders
      FROM public.reports r
      JOIN public.users rep ON rep.id = r.reporter_id
      LEFT JOIN public.users ru ON ru.id = r.reported_user_id
      LEFT JOIN public.listings l ON l.id = r.listing_id
      LEFT JOIN public.community_posts p ON p.id = r.post_id
      LEFT JOIN public.users rev ON rev.id = r.reviewed_by
      ORDER BY (r.report_status IN ('open', 'reviewing')) DESC, r.created_at DESC
      LIMIT 100
      `
    );

    return NextResponse.json({ reports: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}
