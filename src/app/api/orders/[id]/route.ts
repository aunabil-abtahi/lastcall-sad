import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { runMaintenanceSweep } from "@/lib/maintenance";
import { hydrateOrderDetail } from "@/lib/orders-query";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const orderId = parsePositiveIntId(rawId);
    if (!orderId) {
      return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
    }

    try {
      await runMaintenanceSweep();
    } catch {
      // Non-fatal
    }

    const order = await hydrateOrderDetail(orderId);
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const uid = authRes.auth.user.id;
    const isAllowed =
      authRes.auth.user.role === "admin" ||
      order.buyer_id === uid ||
      order.seller_id === uid;

    if (!isAllowed) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const nowRes = await query<{ now: string }>("SELECT NOW()::TEXT AS now");
    return NextResponse.json({
      order,
      serverNow: nowRes.rows[0]?.now ?? new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
