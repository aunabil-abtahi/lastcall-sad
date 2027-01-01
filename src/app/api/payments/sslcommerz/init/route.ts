import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweepInClient } from "@/lib/maintenance";
import { initSslcommerzSession, isSslcommerzConfigured } from "@/lib/sslcommerz";
import type { PaymentAttempt } from "@/lib/types";
import { sslcommerzInitSchema } from "@/lib/validators";

/**
 * POST /api/payments/sslcommerz/init
 * Initializes an SSLCOMMERZ Sandbox V4 checkout session (FR-PAY-03, FR-PAY-05, FR-PAY-14).
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = sslcommerzInitSchema.parse(body);

    const idempotencyKey =
      parsed.idempotency_key?.trim() ||
      `ssl-${parsed.order_id}-${crypto.randomBytes(6).toString("hex")}`;

    const txData = await withTransaction(
      async (client) => {
        await runMaintenanceSweepInClient(client);

        // Idempotency check (FR-PAY-05) with strict ownership & order binding (OWASP A01 / NFR-SEC-02)
        const existing = await client.query<PaymentAttempt & { order_buyer_id: number }>(
          `
          SELECT pa.*, o.buyer_id AS order_buyer_id
          FROM public.payment_attempts pa
          JOIN public.orders o ON o.id = pa.order_id
          WHERE pa.idempotency_key = $1
          LIMIT 1
          `,
          [idempotencyKey]
        );
        if (existing.rows[0]) {
          const found = existing.rows[0];
          if (
            found.order_buyer_id !== authRes.auth.user.id &&
            authRes.auth.user.role !== "admin"
          ) {
            throw Object.assign(
              new Error("Forbidden: idempotency key belongs to another account (NFR-SEC-02)."),
              { httpStatus: 403, code: "FORBIDDEN_IDEMPOTENCY_KEY" }
            );
          }
          if (found.order_id !== parsed.order_id) {
            throw Object.assign(
              new Error("Idempotency key is already bound to a different order."),
              { httpStatus: 409, code: "IDEMPOTENCY_KEY_ORDER_MISMATCH" }
            );
          }
          const { order_buyer_id: _buyerId, ...attemptOnly } = found;
          void _buyerId;
          return {
            existingAttempt: attemptOnly,
            order: null,
          };
        }

        const ordRes = await client.query<{
          id: number;
          buyer_id: number;
          quoted_amount_minor: number;
          currency: string;
          order_status: string;
          hold_expires_at: string;
          now_ts: string;
          title: string;
          category: string;
        }>(
          `
          SELECT o.id, o.buyer_id, o.quoted_amount_minor, o.currency,
                 o.order_status, o.hold_expires_at, NOW()::TEXT AS now_ts,
                 l.title, l.category
          FROM public.orders o
          JOIN public.listings l ON l.id = o.listing_id
          WHERE o.id = $1
          FOR UPDATE OF o
          `,
          [parsed.order_id]
        );

        const order = ordRes.rows[0];
        if (!order) {
          throw Object.assign(new Error("Order not found."), { httpStatus: 404 });
        }
        if (order.buyer_id !== authRes.auth.user.id && authRes.auth.user.role !== "admin") {
          throw Object.assign(new Error("Forbidden."), { httpStatus: 403 });
        }

        // FR-PAY-03 & FR-PAY-12: Payment initiation strictly requires Held order before hold_expires_at
        if (
          order.order_status !== "held" ||
          new Date(order.now_ts).getTime() >= new Date(order.hold_expires_at).getTime()
        ) {
          throw Object.assign(
            new Error(
              `Payment cannot be initiated because Order #${order.id} is ${order.order_status} or its hold has expired. Acquire a new reservation first (FR-PAY-03 / FR-PAY-12).`
            ),
            { httpStatus: 409 }
          );
        }

        const tranId = `LC-${order.id}-${Date.now()}-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;

        const attIns = await client.query<PaymentAttempt>(
          `
          INSERT INTO public.payment_attempts (
            order_id, provider, idempotency_key, transaction_reference,
            amount_minor, currency, attempt_status, application_disposition, card_type
          )
          VALUES ($1, 'sslcommerz_sandbox', $2, $3, $4, $5, 'pending', 'pending', $6)
          RETURNING *
          `,
          [
            order.id,
            idempotencyKey,
            tranId,
            order.quoted_amount_minor,
            order.currency,
            parsed.channel === "any" ? "SSLCOMMERZ Sandbox" : `SSLCOMMERZ (${parsed.channel})`,
          ]
        );

        return {
          existingAttempt: null,
          attempt: attIns.rows[0],
          order,
          tranId,
        };
      },
      { actorId: authRes.auth.user.id }
    );

    if (txData.existingAttempt) {
      const payload = (txData.existingAttempt.gateway_payload ?? {}) as {
        gatewayPageUrl?: string;
      };
      return NextResponse.json({
        reused: true,
        attempt: txData.existingAttempt,
        gatewayUrl: payload.gatewayPageUrl ?? null,
        sandboxConfigured: isSslcommerzConfigured(),
      });
    }

    const order = txData.order!;
    const attempt = txData.attempt!;
    const tranId = txData.tranId!;

    if (!isSslcommerzConfigured()) {
      return NextResponse.json(
        {
          gatewayUrl: null,
          attempt,
          sandboxConfigured: false,
          error:
            "Online payment is not set up on this server. Your reservation is still held until the timer runs out.",
          code: "GATEWAY_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const initResult = await initSslcommerzSession({
      tranId,
      orderId: order.id,
      amountMinor: order.quoted_amount_minor,
      currency: order.currency,
      productName: order.title,
      productCategory: order.category,
      customerName: authRes.auth.user.full_name,
      customerEmail: authRes.auth.user.email,
      customerPhone: authRes.auth.user.phone || "+8801700000000",
      customerCity: authRes.auth.user.location?.city || "Dhaka",
      channel: parsed.channel,
    });

    if (!initResult.success || !initResult.gatewayPageUrl) {
      return NextResponse.json(
        {
          error:
            initResult.failedReason ||
            "The payment gateway could not start a session. Please try again.",
          attempt,
          sandboxConfigured: true,
        },
        { status: 502 }
      );
    }

    // Store non-secret gatewayPageUrl for idempotent reuse
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE public.payment_attempts SET gateway_payload = $2::jsonb WHERE id = $1`,
        [
          attempt.id,
          JSON.stringify({
            gatewayPageUrl: initResult.gatewayPageUrl,
            sessionKey: initResult.sessionKey,
          }),
        ]
      );
    });

    return NextResponse.json({
      gatewayUrl: initResult.gatewayPageUrl,
      attempt,
      sandboxConfigured: true,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
