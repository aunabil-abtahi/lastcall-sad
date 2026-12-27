import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweep } from "@/lib/maintenance";
import { hydrateOrderSummaries } from "@/lib/orders-query";
import type { ExceptionCase, RefundReview } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    try {
      await runMaintenanceSweep();
    } catch {
      // Non-fatal
    }

    const statusFilter = req.nextUrl.searchParams.get("status")?.trim() || "";
    const params: unknown[] = [];
    const whereSql = statusFilter ? (params.push(statusFilter), `WHERE o.order_status = $1`) : "";

    const [orderIdsRes, refundRes, exceptionRes, nowRes] = await Promise.all([
      query<{ id: number }>(
        `SELECT o.id FROM public.orders o ${whereSql} ORDER BY o.created_at DESC LIMIT 100`,
        params
      ),
      query<RefundReview>(
        `
        SELECT
          rr.id, rr.order_id, rr.payment_attempt_id, rr.amount_minor, rr.currency,
          rr.reason, rr.review_status, rr.reviewer_id, rev.full_name AS reviewer_name,
          rr.resolution_note, rr.created_at, rr.updated_at,
          buyer.full_name AS buyer_name, l.title AS listing_title, o.order_status
        FROM public.refund_reviews rr
        JOIN public.orders o ON o.id = rr.order_id
        JOIN public.users buyer ON buyer.id = o.buyer_id
        JOIN public.listings l ON l.id = o.listing_id
        LEFT JOIN public.users rev ON rev.id = rr.reviewer_id
        ORDER BY (rr.review_status = 'pending_review') DESC, rr.created_at DESC
        LIMIT 80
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
        ORDER BY (ec.case_status = 'open_blocking') DESC, ec.created_at DESC
        LIMIT 80
        `
      ),
      query<{ now: string }>("SELECT NOW()::TEXT AS now"),
    ]);

    const orders = await hydrateOrderSummaries(orderIdsRes.rows.map((r) => r.id));

    return NextResponse.json({
      orders,
      refundReviews: refundRes.rows,
      exceptionCases: exceptionRes.rows,
      serverNow: nowRes.rows[0]?.now ?? new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
