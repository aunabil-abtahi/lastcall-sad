import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweep } from "@/lib/maintenance";
import type { AdminOverviewStats, ExceptionCase } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    try {
      await runMaintenanceSweep();
    } catch {
      // Non-fatal
    }

    const [statsRes, excRes, nowRes] = await Promise.all([
      query<{
        gross_rescued_volume_minor: number;
        active_exclusive_holds: number;
        pending_eligibility_count: number;
        pending_seller_kyc_count: number;
        open_reports_count: number;
        open_blocking_exceptions_count: number;
        pending_refund_reviews_count: number;
        published_live_listings: number;
        total_users: number;
      }>(
        `
        SELECT
          COALESCE((
            SELECT SUM(quoted_amount_minor)
            FROM public.orders
            WHERE order_status IN ('confirmed', 'fulfilled', 'missed')
          ), 0)::BIGINT AS gross_rescued_volume_minor,
          (SELECT COUNT(*)::INT FROM public.orders WHERE order_status = 'held' AND hold_expires_at > NOW()) AS active_exclusive_holds,
          (SELECT COUNT(*)::INT FROM public.listings WHERE listing_status = 'pending_review') AS pending_eligibility_count,
          (SELECT COUNT(*)::INT FROM public.seller_profiles WHERE verification_status = 'pending') AS pending_seller_kyc_count,
          (SELECT COUNT(*)::INT FROM public.reports WHERE report_status IN ('open', 'reviewing')) AS open_reports_count,
          (SELECT COUNT(*)::INT FROM public.exception_cases WHERE case_status = 'open_blocking') AS open_blocking_exceptions_count,
          (SELECT COUNT(*)::INT FROM public.refund_reviews WHERE review_status = 'pending_review') AS pending_refund_reviews_count,
          (SELECT COUNT(*)::INT FROM public.view_public_catalogue) AS published_live_listings,
          (SELECT COUNT(*)::INT FROM public.users) AS total_users
        `
      ),
      query<ExceptionCase>(
        `
        SELECT
          ec.id, ec.order_id, ec.report_id, ec.opened_by, op.full_name AS opened_by_name,
          ec.case_status, ec.reason, ec.resolution_note, ec.resolved_by,
          res_u.full_name AS resolved_by_name, ec.created_at, ec.resolved_at,
          o.order_status, l.title AS listing_title, buyer.full_name AS buyer_name
        FROM public.exception_cases ec
        JOIN public.orders o ON o.id = ec.order_id
        JOIN public.listings l ON l.id = o.listing_id
        JOIN public.users buyer ON buyer.id = o.buyer_id
        JOIN public.users op ON op.id = ec.opened_by
        LEFT JOIN public.users res_u ON res_u.id = ec.resolved_by
        WHERE ec.case_status = 'open_blocking'
        ORDER BY ec.created_at DESC
        LIMIT 10
        `
      ),
      query<{ now: string }>("SELECT NOW()::TEXT AS now"),
    ]);

    const s = statsRes.rows[0];
    const overview: AdminOverviewStats = {
      gross_rescued_volume_minor: Number(s?.gross_rescued_volume_minor ?? 0),
      active_exclusive_holds: Number(s?.active_exclusive_holds ?? 0),
      pending_eligibility_count: Number(s?.pending_eligibility_count ?? 0),
      pending_seller_kyc_count: Number(s?.pending_seller_kyc_count ?? 0),
      open_reports_count: Number(s?.open_reports_count ?? 0),
      open_blocking_exceptions_count: Number(s?.open_blocking_exceptions_count ?? 0),
      pending_refund_reviews_count: Number(s?.pending_refund_reviews_count ?? 0),
      published_live_listings: Number(s?.published_live_listings ?? 0),
      total_users: Number(s?.total_users ?? 0),
      recent_blocking_exceptions: excRes.rows,
      serverNow: nowRes.rows[0]?.now ?? new Date().toISOString(),
    };

    return NextResponse.json(overview);
  } catch (err) {
    return handleApiError(err);
  }
}
