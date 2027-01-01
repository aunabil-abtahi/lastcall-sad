import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { getHandoverCode } from "@/lib/handover-code";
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

    let order = await hydrateOrderDetail(orderId);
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
    const serverNow = nowRes.rows[0]?.now ?? new Date().toISOString();

    // Close an overdue hold or missed pickup now, so the page never shows a stale status
    const overdueAt =
      order.order_status === "held"
        ? order.hold_expires_at
        : order.order_status === "confirmed"
          ? order.fulfilment_deadline_at
          : null;
    if (overdueAt && new Date(overdueAt).getTime() <= new Date(serverNow).getTime()) {
      await runMaintenanceSweep();
      order = (await hydrateOrderDetail(orderId)) ?? order;
    }

    const isBuyer = order.buyer_id === uid;
    const isAdmin = authRes.auth.user.role === "admin";

    // Raw gateway data stays on the server; a seller also never sees the buyer's payment references
    order.payment_attempts = (order.payment_attempts ?? []).map((attempt) => ({
      ...attempt,
      gateway_payload: isAdmin ? attempt.gateway_payload : null,
      idempotency_key: isBuyer || isAdmin ? attempt.idempotency_key : "",
      transaction_reference: isBuyer || isAdmin ? attempt.transaction_reference : null,
    }));
    order.handover_code =
      isBuyer && order.order_status === "confirmed" ? getHandoverCode(order.id) : null;

    return NextResponse.json({
      order,
      serverNow,
      simulatorEnabled: isAdmin || process.env.ENABLE_PAYMENT_SIMULATOR === "true",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
