import { NextResponse, type NextRequest } from "next/server";
import { query, withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { revalidateImpactStats } from "@/lib/impact-stats";
import { settlePaymentInTransaction } from "@/lib/payment-simulator";
import { validateSslcommerzPayment } from "@/lib/sslcommerz";

async function extractCallbackParams(req: NextRequest): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [k, v] of req.nextUrl.searchParams.entries()) {
    out[k] = v;
  }

  if (req.method === "POST") {
    const contentType = req.headers.get("content-type") ?? "";
    try {
      if (contentType.includes("application/json")) {
        const json = (await req.json()) as Record<string, unknown>;
        for (const [k, v] of Object.entries(json)) {
          if (v !== undefined && v !== null) out[k] = String(v);
        }
      } else {
        const text = await req.text();
        const form = new URLSearchParams(text);
        for (const [k, v] of form.entries()) {
          out[k] = v;
        }
      }
    } catch {
      // Fall back to query params
    }
  }
  return out;
}

/**
 * SSLCOMMERZ Sandbox V4 callback & IPN handler (FR-PAY-04, FR-PAY-06, FR-PAY-14).
 * Authenticates via SSLCOMMERZ Server-to-Server Order Validation API (never relies on browser CSRF cookies).
 */
async function handleCallback(req: NextRequest) {
  try {
    const params = await extractCallbackParams(req);
    const tranId = params.tran_id?.trim() || "";
    const valId = params.val_id?.trim() || "";
    const statusHint = (params.status || "").toLowerCase();
    const orderIdParam = parsePositiveIntId(params.order_id || params.value_a);
    const isIpn = req.headers.get("accept")?.includes("application/json") || params.ipn === "1";

    if (!tranId) {
      return NextResponse.json(
        { error: "Missing tran_id in SSLCOMMERZ callback (FR-PAY-06)." },
        { status: 400 }
      );
    }

    const attemptRes = await query<{
      id: number;
      order_id: number;
      idempotency_key: string;
      amount_minor: number;
      currency: string;
    }>(
      `
      SELECT id, order_id, idempotency_key, amount_minor, currency
      FROM public.payment_attempts
      WHERE transaction_reference = $1
      LIMIT 1
      `,
      [tranId]
    );

    const storedAttempt = attemptRes.rows[0];
    if (!storedAttempt) {
      return NextResponse.json(
        { error: "Unknown SSLCOMMERZ transaction reference (FR-PAY-06)." },
        { status: 400 }
      );
    }

    const resolvedOrderId: number = storedAttempt.order_id || orderIdParam || 0;
    if (!resolvedOrderId) {
      return NextResponse.json({ error: "Missing order_id correlation." }, { status: 400 });
    }
    const appUrl = (process.env.APP_URL?.trim() || req.nextUrl.origin).replace(/\/+$/, "");

    if (statusHint === "fail" || statusHint === "failed" || statusHint === "cancel" || statusHint === "cancelled") {
      if (req.method !== "POST") {
        return NextResponse.json(
          {
            error: "Method Not Allowed: fail/cancel payment state mutations require POST.",
            code: "METHOD_NOT_ALLOWED",
          },
          { status: 405 }
        );
      }
      const settled = await withTransaction((client) =>
        settlePaymentInTransaction(client, {
          orderId: resolvedOrderId,
          provider: "sslcommerz_sandbox",
          idempotencyKey: storedAttempt.idempotency_key,
          transactionReference: tranId,
          amountMinor: storedAttempt.amount_minor,
          currency: storedAttempt.currency,
          outcome: "failed",
          cardType: params.card_type || "SSLCOMMERZ Sandbox",
          gatewayPayload: { status: statusHint, tran_id: tranId },
        })
      );

      if (isIpn) {
        return NextResponse.json({ ok: true, ...settled });
      }
      // 303 turns the gateway's POST into a plain page load
      return NextResponse.redirect(
        `${appUrl}/checkout/${resolvedOrderId}?payment=declined`,
        303
      );
    }

    // Success path MUST authenticate via SSLCOMMERZ Order Validation API (FR-PAY-06)
    if (!valId) {
      return NextResponse.json(
        { error: "Missing val_id required for SSLCOMMERZ server validation (FR-PAY-06)." },
        { status: 400 }
      );
    }

    const validation = await validateSslcommerzPayment(valId);
    if (!validation.valid) {
      return NextResponse.json(
        { error: `SSLCOMMERZ server validation failed (${validation.status}) (FR-PAY-06).` },
        { status: 400 }
      );
    }

    if (
      validation.tranId !== tranId ||
      validation.amountMinor !== storedAttempt.amount_minor ||
      validation.currency.toUpperCase() !== storedAttempt.currency.toUpperCase()
    ) {
      return NextResponse.json(
        { error: "SSLCOMMERZ validated amount, currency, or tran_id mismatch (FR-PAY-06)." },
        { status: 400 }
      );
    }

    const settled = await withTransaction((client) =>
      settlePaymentInTransaction(client, {
        orderId: resolvedOrderId,
        provider: "sslcommerz_sandbox",
        idempotencyKey: storedAttempt.idempotency_key,
        transactionReference: tranId,
        amountMinor: validation.amountMinor,
        currency: validation.currency,
        outcome: "succeeded",
        cardType: validation.cardType || "SSLCOMMERZ Sandbox",
        gatewayPayload: validation.raw,
      })
    );

    if (settled.disposition === "applied") {
      revalidateImpactStats();
    }

    if (isIpn) {
      return NextResponse.json({ ok: true, ...settled });
    }

    if (settled.disposition === "applied" || settled.orderStatus === "confirmed" || settled.orderStatus === "fulfilled") {
      return NextResponse.redirect(`${appUrl}/orders/${resolvedOrderId}/success`, 303);
    }

    const redirectFlag =
      settled.disposition === "refund_review" ? "refund_review" : "replayed";
    return NextResponse.redirect(
      `${appUrl}/checkout/${resolvedOrderId}?payment=${redirectFlag}`,
      303
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  return handleCallback(req);
}

export async function GET(req: NextRequest) {
  return handleCallback(req);
}
