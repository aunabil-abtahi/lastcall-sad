import crypto from "crypto";
import type { PoolClient } from "pg";
import { withTransaction } from "./db";
import type {
  ApplicationDisposition,
  OrderStatus,
  PaymentAttempt,
  PaymentProvider,
  RefundReview,
  SimulatorScenario,
} from "./types";

export interface PaymentTransitionInput {
  orderStatus: OrderStatus;
  holdExpiresAtMs: number;
  nowMs: number;
  outcome: "succeeded" | "failed" | "expired";
  allUnitsHeldAndEligible: boolean;
  isReplay: boolean;
  previousDisposition?: ApplicationDisposition | null;
}

export interface PaymentTransitionDecision {
  nextOrderStatus: OrderStatus;
  attemptStatus: "succeeded" | "failed" | "expired";
  disposition: ApplicationDisposition;
  shouldConfirmUnitsSold: boolean;
  shouldReleaseUnits: boolean;
  shouldCreateRefundReview: boolean;
  reason: string;
}

/**
 * Pure deterministic payment settlement transition evaluator (SRS FR-PAY-01..08, D2, D3).
 * Exported directly for unit testing without requiring a database connection.
 */
export function evaluatePaymentTransition(
  input: PaymentTransitionInput
): PaymentTransitionDecision {
  const {
    orderStatus,
    holdExpiresAtMs,
    nowMs,
    outcome,
    allUnitsHeldAndEligible,
    isReplay,
    previousDisposition,
  } = input;

  // FR-PAY-04: Replay of an already processed payment outcome is an idempotent no-op
  if (isReplay) {
    return {
      nextOrderStatus: orderStatus,
      attemptStatus: outcome,
      disposition: "ignored_replay",
      shouldConfirmUnitsSold: false,
      shouldReleaseUnits: false,
      shouldCreateRefundReview: false,
      reason: `Idempotent replay ignored; prior disposition was ${previousDisposition ?? "applied"}.`,
    };
  }

  // FR-ORDER-13: Hold expiry closes unpaid order and releases eligible units
  if (outcome === "expired") {
    if (orderStatus === "held") {
      return {
        nextOrderStatus: "expired",
        attemptStatus: "expired",
        disposition: "rejected",
        shouldConfirmUnitsSold: false,
        shouldReleaseUnits: true,
        shouldCreateRefundReview: false,
        reason: "Hold deadline expired before payment confirmation; units released.",
      };
    }
    return {
      nextOrderStatus: orderStatus,
      attemptStatus: "expired",
      disposition: "rejected",
      shouldConfirmUnitsSold: false,
      shouldReleaseUnits: false,
      shouldCreateRefundReview: false,
      reason: `Order already in ${orderStatus} state; expiry event recorded without altering allocation.`,
    };
  }

  // FR-PAY-02, FR-PAY-12, FR-ORDER-09 (D2): Verified decline terminally closes held order & releases units
  if (outcome === "failed") {
    if (orderStatus === "held") {
      return {
        nextOrderStatus: "declined",
        attemptStatus: "failed",
        disposition: "rejected",
        shouldConfirmUnitsSold: false,
        shouldReleaseUnits: true,
        shouldCreateRefundReview: false,
        reason: "Verified payment decline closed hold terminally and released units (D2 / FR-PAY-02).",
      };
    }
    return {
      nextOrderStatus: orderStatus,
      attemptStatus: "failed",
      disposition: "rejected",
      shouldConfirmUnitsSold: false,
      shouldReleaseUnits: false,
      shouldCreateRefundReview: false,
      reason: `Late decline recorded for ${orderStatus} order without changing allocation (FR-PAY-07).`,
    };
  }

  // outcome === 'succeeded'
  const strictlyBeforeExpiry = nowMs < holdExpiresAtMs;
  if (orderStatus === "held" && strictlyBeforeExpiry && allUnitsHeldAndEligible) {
    // FR-PAY-01: Timely verified success atomically confirms order and permanently allocates units as Sold
    return {
      nextOrderStatus: "confirmed",
      attemptStatus: "succeeded",
      disposition: "applied",
      shouldConfirmUnitsSold: true,
      shouldReleaseUnits: false,
      shouldCreateRefundReview: false,
      reason: "Timely verified payment applied atomically; order confirmed and units sold (FR-PAY-01).",
    };
  }

  // FR-PAY-08 & D3: Distinct verified success arriving at/after expiry, after closure, or excess after confirmation
  // creates a refund_reviews record with ZERO restock and ZERO theft of unit allocation.
  const nextStatus: OrderStatus =
    orderStatus === "held" && !strictlyBeforeExpiry ? "expired" : orderStatus;

  return {
    nextOrderStatus: nextStatus,
    attemptStatus: "succeeded",
    disposition: "refund_review",
    shouldConfirmUnitsSold: false,
    shouldReleaseUnits: orderStatus === "held" && !strictlyBeforeExpiry,
    shouldCreateRefundReview: true,
    reason:
      orderStatus === "confirmed" || orderStatus === "fulfilled"
        ? "Excess verified payment received for an already paid order; routed to Refund Review with zero restock (FR-PAY-08 / D3)."
        : "Late verified payment arrived after hold expiry or order closure; routed to Refund Review without altering allocation (FR-PAY-08 / D3).",
  };
}

/**
 * A callback is a replay once its attempt has been processed, with one exception: money that
 * verifiably arrived after the attempt was closed by hold expiry or a decline is new
 * information and must reach Refund Review (FR-PAY-08 / D3).
 */
export function isSettlementReplay(
  attempt: Pick<PaymentAttempt, "application_disposition" | "attempt_status">,
  outcome: "succeeded" | "failed" | "expired"
): boolean {
  if (attempt.application_disposition === "pending") return false;
  return !(outcome === "succeeded" && attempt.attempt_status !== "succeeded");
}

export interface SettlementInput {
  orderId: number;
  provider: PaymentProvider;
  idempotencyKey: string;
  transactionReference: string;
  amountMinor: number;
  currency: string;
  outcome: "succeeded" | "failed" | "expired";
  cardType?: string | null;
  gatewayPayload?: Record<string, unknown> | null;
  actorId?: number | null;
  forceLateAfterExpiry?: boolean;
}

export interface SettlementResult {
  orderStatus: OrderStatus;
  attempt: PaymentAttempt;
  disposition: ApplicationDisposition;
  replayed: boolean;
  refundReview: RefundReview | null;
  message: string;
}

/**
 * Shared ACID transactional settlement engine invoked by BOTH:
 * - SSLCOMMERZ Sandbox V4 callback verification (`lib/sslcommerz.ts`)
 * - Built-in Academic Payment Simulator (`runSimulatedPayment`)
 */
export async function settlePaymentInTransaction(
  client: PoolClient,
  input: SettlementInput
): Promise<SettlementResult> {
  // 1. Lock the order before the attempt: the maintenance sweep locks in the same sequence,
  // so a callback landing exactly at hold expiry cannot deadlock with it.
  await client.query(`SELECT id FROM public.orders WHERE id = $1 FOR UPDATE`, [input.orderId]);

  const existingAttemptRes = await client.query<PaymentAttempt>(
    `
    SELECT *
    FROM public.payment_attempts
    WHERE idempotency_key = $1
       OR ($2::TEXT IS NOT NULL AND transaction_reference = $2)
    FOR UPDATE
    `,
    [input.idempotencyKey, input.transactionReference]
  );

  const existingAttempt = existingAttemptRes.rows[0];
  if (existingAttempt && existingAttempt.order_id !== input.orderId) {
    throw Object.assign(new Error("This payment reference belongs to a different order."), {
      httpStatus: 409,
      code: "PAYMENT_ORDER_MISMATCH",
    });
  }

  // 2. Replay check (FR-PAY-04)
  if (existingAttempt && isSettlementReplay(existingAttempt, input.outcome)) {
    const ordRes = await client.query<{ order_status: OrderStatus }>(
      `SELECT order_status FROM public.orders WHERE id = $1`,
      [existingAttempt.order_id]
    );
    return {
      orderStatus: ordRes.rows[0]?.order_status ?? "confirmed",
      attempt: existingAttempt,
      disposition: "ignored_replay",
      replayed: true,
      refundReview: null,
      message: `Replay detected for ${existingAttempt.idempotency_key}; prior disposition (${existingAttempt.application_disposition}) preserved (FR-PAY-04).`,
    };
  }

  // 3. Load the locked order
  const orderRes = await client.query<{
    id: number;
    buyer_id: number;
    listing_id: number;
    quoted_amount_minor: number;
    currency: string;
    order_status: OrderStatus;
    hold_expires_at: string;
    now_ts: string;
    listing_title: string;
    listing_category: string;
  }>(
    `
    SELECT o.id, o.buyer_id, o.listing_id, o.quoted_amount_minor, o.currency,
           o.order_status, o.hold_expires_at, NOW() AS now_ts,
           l.title AS listing_title, l.category AS listing_category
    FROM public.orders o
    JOIN public.listings l ON l.id = o.listing_id
    WHERE o.id = $1
    FOR UPDATE OF o
    `,
    [input.orderId]
  );

  const order = orderRes.rows[0];
  if (!order) {
    throw new Error(`Order #${input.orderId} not found.`);
  }

  // FR-PAY-06: Authenticate exact amount & currency match against stored quote
  if (
    input.outcome === "succeeded" &&
    (input.amountMinor !== order.quoted_amount_minor ||
      input.currency.toUpperCase() !== order.currency.toUpperCase())
  ) {
    throw new Error(
      `Payment verification mismatch: expected ${order.quoted_amount_minor} ${order.currency}, received ${input.amountMinor} ${input.currency} (FR-PAY-06).`
    );
  }

  // Lock associated sale_units
  const unitsRes = await client.query<{
    id: number;
    unit_status: string;
    active_hold_order_id: number | null;
    eligibility_expires_at: string | null;
  }>(
    `
    SELECT su.id, su.unit_status, su.active_hold_order_id, su.eligibility_expires_at
    FROM public.order_units ou
    JOIN public.sale_units su ON su.id = ou.sale_unit_id
    WHERE ou.order_id = $1
    FOR UPDATE OF su
    `,
    [order.id]
  );

  const nowMs = new Date(order.now_ts).getTime();
  const effectiveHoldExpiresMs = input.forceLateAfterExpiry
    ? nowMs - 1000
    : new Date(order.hold_expires_at).getTime();

  const allUnitsHeldAndEligible =
    unitsRes.rows.length > 0 &&
    unitsRes.rows.every(
      (u) =>
        u.unit_status === "held" &&
        u.active_hold_order_id === order.id &&
        (!u.eligibility_expires_at || new Date(u.eligibility_expires_at).getTime() > nowMs)
    );

  const decision = evaluatePaymentTransition({
    orderStatus: order.order_status,
    holdExpiresAtMs: effectiveHoldExpiresMs,
    nowMs,
    outcome: input.outcome,
    allUnitsHeldAndEligible,
    isReplay: false,
  });

  // Upsert / update payment_attempt row
  let attempt: PaymentAttempt;
  if (existingAttempt) {
    const upd = await client.query<PaymentAttempt>(
      `
      UPDATE public.payment_attempts
      SET transaction_reference = COALESCE($2, transaction_reference),
          attempt_status = $3,
          application_disposition = $4,
          card_type = COALESCE($5, card_type),
          gateway_payload = COALESCE($6::jsonb, gateway_payload),
          verified_at = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [
        existingAttempt.id,
        input.transactionReference,
        decision.attemptStatus,
        decision.disposition,
        input.cardType ?? null,
        input.gatewayPayload ? JSON.stringify(input.gatewayPayload) : null,
      ]
    );
    attempt = upd.rows[0];
  } else {
    const ins = await client.query<PaymentAttempt>(
      `
      INSERT INTO public.payment_attempts (
        order_id, provider, idempotency_key, transaction_reference,
        amount_minor, currency, attempt_status, application_disposition,
        card_type, gateway_payload, verified_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, NOW())
      RETURNING *
      `,
      [
        order.id,
        input.provider,
        input.idempotencyKey,
        input.transactionReference,
        input.amountMinor,
        input.currency.toUpperCase(),
        decision.attemptStatus,
        decision.disposition,
        input.cardType ?? null,
        input.gatewayPayload ? JSON.stringify(input.gatewayPayload) : null,
      ]
    );
    attempt = ins.rows[0];
  }

  // Apply order status transition if changed
  if (decision.nextOrderStatus !== order.order_status) {
    if (input.forceLateAfterExpiry && decision.nextOrderStatus === "expired") {
      await client.query(
        `UPDATE public.orders SET order_status = 'expired', hold_expires_at = LEAST(hold_expires_at, NOW() - INTERVAL '1 second') WHERE id = $1`,
        [order.id]
      );
    } else {
      await client.query(
        `UPDATE public.orders SET order_status = $2 WHERE id = $1`,
        [order.id, decision.nextOrderStatus]
      );
    }
  }

  // Apply unit state transitions
  if (decision.shouldConfirmUnitsSold) {
    // FR-PAY-01: Atomically allocate units as permanently sold (custody history recorded ONLY at Fulfilled!)
    await client.query(
      `
      UPDATE public.sale_units
      SET unit_status = 'sold',
          active_hold_order_id = NULL,
          sold_order_id = $1
      WHERE active_hold_order_id = $1
        AND unit_status = 'held'
      `,
      [order.id]
    );
  } else if (decision.shouldReleaseUnits) {
    // Release unpaid held units back to available if still eligible before cutoff (FR-ORDER-03 / FR-ORDER-09)
    await client.query(
      `
      UPDATE public.sale_units su
      SET unit_status = CASE
            WHEN l.listing_status = 'published'
             AND l.sales_cutoff_at > NOW()
             AND (su.eligibility_expires_at IS NULL OR su.eligibility_expires_at > NOW())
            THEN 'available'
            ELSE 'unavailable'
          END,
          active_hold_order_id = NULL
      FROM public.listings l
      WHERE su.listing_id = l.id
        AND su.active_hold_order_id = $1
        AND su.unit_status = 'held'
      `,
      [order.id]
    );
  }

  // Record attributable order_events entry (NFR-AUD-01)
  const eventType =
    decision.disposition === "applied"
      ? "payment_confirmed"
      : decision.disposition === "refund_review"
        ? "late_payment_refund_review"
        : decision.nextOrderStatus === "declined"
          ? "payment_declined"
          : input.outcome === "failed"
            ? "late_decline_recorded"
            : "hold_expired";

  await client.query(
    `
    INSERT INTO public.order_events (
      order_id, actor_id, actor_type, from_status, to_status, event_type, note, metadata
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
    `,
    [
      order.id,
      input.actorId ?? null,
      "payment_provider",
      order.order_status,
      decision.nextOrderStatus,
      eventType,
      decision.reason,
      JSON.stringify({
        provider: input.provider,
        attempt_id: attempt.id,
        transaction_reference: input.transactionReference,
        disposition: decision.disposition,
      }),
    ]
  );

  // Create RefundReview if unapplied verified funds arrived (FR-PAY-08 / D3)
  let refundReview: RefundReview | null = null;
  if (decision.shouldCreateRefundReview) {
    const rr = await client.query<RefundReview>(
      `
      INSERT INTO public.refund_reviews (
        order_id, payment_attempt_id, amount_minor, currency, reason, review_status
      )
      VALUES ($1, $2, $3, $4, $5, 'pending_review')
      RETURNING *
      `,
      [order.id, attempt.id, input.amountMinor, input.currency.toUpperCase(), decision.reason]
    );
    refundReview = rr.rows[0];

    await client.query(
      `
      INSERT INTO public.notifications (user_id, order_id, title, body, kind)
      VALUES ($1, $2, $3, $4, 'warning')
      `,
      [
        order.buyer_id,
        order.id,
        "Late Payment Routed to Refund Review",
        `A verified payment for Order #${order.id} could not be applied and has been queued for manual Refund Review.`,
      ]
    );
  } else if (decision.disposition === "applied") {
    // FR-NOTIFY-01: Confirmation notification to buyer
    const handoverText =
      order.listing_category === "food"
        ? "Show your pickup code at the counter before the deadline."
        : "Your pass is in your Ticket Wallet. Give the seller your handover code to complete the transfer.";

    await client.query(
      `
      INSERT INTO public.notifications (user_id, order_id, title, body, kind)
      VALUES ($1, $2, $3, $4, 'success')
      `,
      [
        order.buyer_id,
        order.id,
        `Payment Verified — ${order.listing_title}`,
        `Order #${order.id} is confirmed. ${handoverText}`,
      ]
    );
  }

  return {
    orderStatus: decision.nextOrderStatus,
    attempt,
    disposition: decision.disposition,
    replayed: false,
    refundReview,
    message: decision.reason,
  };
}

/**
 * Executes one of the 5 deterministic Academic Payment Simulator scenarios (SRS FR-PAY-14).
 */
export async function runSimulatedPayment(params: {
  orderId: number;
  scenario: SimulatorScenario;
  idempotencyKey?: string;
  actorId: number;
}): Promise<SettlementResult> {
  return withTransaction(
    async (client) => {
      const orderRes = await client.query<{
        id: number;
        quoted_amount_minor: number;
        currency: string;
        order_status: OrderStatus;
      }>(
        `SELECT id, quoted_amount_minor, currency, order_status FROM public.orders WHERE id = $1`,
        [params.orderId]
      );
      const order = orderRes.rows[0];
      if (!order) {
        throw new Error(`Order #${params.orderId} not found.`);
      }

      if (params.scenario === "webhook_replay") {
        // Find an already processed payment attempt to replay idempotently (FR-PAY-04)
        const priorRes = await client.query<PaymentAttempt>(
          `
          SELECT * FROM public.payment_attempts
          WHERE order_id = $1
            AND application_disposition <> 'pending'
          ORDER BY created_at DESC
          LIMIT 1
          `,
          [params.orderId]
        );
        const prior = priorRes.rows[0];
        if (!prior) {
          throw new Error(
            "No completed payment attempt exists on this order yet. Run Timely Success or Verified Decline first, then trigger Webhook Replay."
          );
        }

        return settlePaymentInTransaction(client, {
          orderId: params.orderId,
          provider: prior.provider,
          idempotencyKey: prior.idempotency_key,
          transactionReference:
            prior.transaction_reference ?? `REPLAY-${prior.id}-${params.orderId}`,
          amountMinor: prior.amount_minor,
          currency: prior.currency,
          outcome: prior.attempt_status === "succeeded" ? "succeeded" : "failed",
          cardType: prior.card_type ?? "Academic Simulator Replay",
          gatewayPayload: { scenario: "webhook_replay", replayed_attempt_id: prior.id },
          actorId: params.actorId,
        });
      }

      const uniqueSuffix = crypto.randomBytes(6).toString("hex").toUpperCase();
      const idempotencyKey =
        params.idempotencyKey?.trim() ||
        `sim-${params.orderId}-${params.scenario}-${uniqueSuffix}`;
      const txRef = `SIM-${params.orderId}-${uniqueSuffix}`;

      if (params.scenario === "hold_expiry") {
        if (order.order_status !== "held") {
          throw new Error(
            `Cannot simulate Hold Expiry because Order #${params.orderId} is already ${order.order_status}.`
          );
        }
        // Expire hold deadline immediately and run settlement
        await client.query(
          `UPDATE public.orders SET hold_expires_at = LEAST(hold_expires_at, NOW() - INTERVAL '1 second') WHERE id = $1`,
          [params.orderId]
        );
        return settlePaymentInTransaction(client, {
          orderId: params.orderId,
          provider: "simulator",
          idempotencyKey,
          transactionReference: txRef,
          amountMinor: order.quoted_amount_minor,
          currency: order.currency,
          outcome: "expired",
          cardType: "Academic Simulator (Hold Expiry)",
          gatewayPayload: { scenario: "hold_expiry" },
          actorId: params.actorId,
        });
      }

      if (params.scenario === "verified_decline") {
        if (order.order_status !== "held") {
          throw new Error(
            `Cannot initiate Verified Decline on ${order.order_status} Order #${params.orderId}. Acquire a fresh reservation first (FR-PAY-03 / FR-PAY-12).`
          );
        }
        return settlePaymentInTransaction(client, {
          orderId: params.orderId,
          provider: "simulator",
          idempotencyKey,
          transactionReference: txRef,
          amountMinor: order.quoted_amount_minor,
          currency: order.currency,
          outcome: "failed",
          cardType: "Academic Simulator (Declined Card)",
          gatewayPayload: { scenario: "verified_decline", gateway_code: "DECLINED_INSUFFICIENT_FUNDS" },
          actorId: params.actorId,
        });
      }

      if (params.scenario === "late_success_refund_review") {
        return settlePaymentInTransaction(client, {
          orderId: params.orderId,
          provider: "simulator",
          idempotencyKey,
          transactionReference: txRef,
          amountMinor: order.quoted_amount_minor,
          currency: order.currency,
          outcome: "succeeded",
          cardType: "Academic Simulator (Late Verified Success)",
          gatewayPayload: { scenario: "late_success_refund_review" },
          actorId: params.actorId,
          forceLateAfterExpiry: true,
        });
      }

      // Default: timely_success
      if (order.order_status !== "held") {
        throw new Error(
          `Payment cannot be initiated because Order #${params.orderId} is ${order.order_status} (FR-PAY-03 / FR-PAY-12).`
        );
      }

      return settlePaymentInTransaction(client, {
        orderId: params.orderId,
        provider: "simulator",
        idempotencyKey,
        transactionReference: txRef,
        amountMinor: order.quoted_amount_minor,
        currency: order.currency,
        outcome: "succeeded",
        cardType: "Academic Simulator (Timely Success)",
        gatewayPayload: { scenario: "timely_success", verified: true },
        actorId: params.actorId,
      });
    },
    { actorId: params.actorId }
  );
}
