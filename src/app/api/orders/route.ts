import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweep } from "@/lib/maintenance";
import { hydrateOrderSummaries } from "@/lib/orders-query";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    try {
      await runMaintenanceSweep();
    } catch {
      // Non-fatal
    }

    const sp = req.nextUrl.searchParams;
    const scope = sp.get("scope") === "seller" ? "seller" : "buyer";
    const status = sp.get("status")?.trim() || "";

    const params: unknown[] = [authRes.auth.user.id];
    const conds: string[] = [];

    if (scope === "seller") {
      conds.push(`l.seller_id = $1`);
    } else {
      conds.push(`o.buyer_id = $1`);
    }

    if (status) {
      params.push(status);
      conds.push(`o.order_status = $${params.length}`);
    }

    const idRes = await query<{ id: number }>(
      `
      SELECT o.id
      FROM public.orders o
      JOIN public.listings l ON l.id = o.listing_id
      WHERE ${conds.join(" AND ")}
      ORDER BY o.created_at DESC
      LIMIT 100
      `,
      params
    );

    const orders = await hydrateOrderSummaries(idRes.rows.map((r) => r.id));
    const nowRes = await query<{ now: string }>("SELECT NOW()::TEXT AS now");

    return NextResponse.json({
      orders,
      serverNow: nowRes.rows[0]?.now ?? new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
