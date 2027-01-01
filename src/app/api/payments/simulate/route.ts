import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { revalidateImpactStats } from "@/lib/impact-stats";
import { hydrateOrderDetail } from "@/lib/orders-query";
import { runSimulatedPayment } from "@/lib/payment-simulator";
import { simulatorPaymentSchema } from "@/lib/validators";

/**
 * POST /api/payments/simulate
 * Deterministic Academic Payment Simulator exercising all 5 SRS FR-PAY outcomes
 * through the identical ACID state machine used by SSLCOMMERZ Sandbox V4.
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const simulatorEnabled =
      process.env.ENABLE_PAYMENT_SIMULATOR === "true" ||
      authRes.auth.user.role === "admin";
    if (!simulatorEnabled) {
      return NextResponse.json(
        {
          error: "Academic Payment Simulator is disabled on this environment.",
          code: "SIMULATOR_DISABLED",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = simulatorPaymentSchema.parse(body);

    // Ensure caller owns the order or is admin
    const ordCheck = await query<{ buyer_id: number }>(
      `SELECT buyer_id FROM public.orders WHERE id = $1`,
      [parsed.order_id]
    );
    const ord = ordCheck.rows[0];
    if (!ord) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (ord.buyer_id !== authRes.auth.user.id && authRes.auth.user.role !== "admin") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const result = await runSimulatedPayment({
      orderId: parsed.order_id,
      scenario: parsed.scenario,
      idempotencyKey: parsed.idempotency_key,
      actorId: authRes.auth.user.id,
    });

    if (result.disposition === "applied") {
      revalidateImpactStats();
    }

    const order = await hydrateOrderDetail(parsed.order_id);
    const nowRes = await query<{ now: string }>("SELECT NOW()::TEXT AS now");

    return NextResponse.json({
      order,
      attempt: result.attempt,
      disposition: result.disposition,
      replayed: result.replayed,
      refundReview: result.refundReview,
      message: result.message,
      serverNow: nowRes.rows[0]?.now ?? new Date().toISOString(),
    });
  } catch (err) {
    if (
      err instanceof Error &&
      !(err instanceof ZodError) &&
      !(err instanceof SyntaxError) &&
      !("code" in err) &&
      !("httpStatus" in err)
    ) {
      return handleApiError(
        Object.assign(err, { httpStatus: 409, code: "PAYMENT_SIMULATION_CONFLICT" })
      );
    }
    return handleApiError(err);
  }
}
