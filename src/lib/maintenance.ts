import type { PoolClient } from "pg";
import { withTransaction } from "./db";

export interface MaintenanceSweepResult {
  expired_holds: number;
  released_units: number;
  expired_attempts: number;
  missed_orders: number;
  expired_listings: number;
  swept_at: string;
}

/**
 * Idempotent server-side marketplace expiry & deadline sweep (SRS FR-MAINT-01):
 * 1. Marks unpaid `held` orders past `hold_expires_at` as `expired`, marks pending payment
 *    attempts `expired` (FR-ORDER-13), releases eligible held `sale_units` back to `available`
 *    (FR-ORDER-03), and appends `order_events` (NFR-AUD-01).
 * 2. Marks unfulfilled `confirmed` orders past `fulfilment_deadline_at` as `missed`
 *    without restocking sold units or triggering automatic refunds (FR-ORDER-08, FR-LIST-08, FR-PAY-13).
 * 3. Marks `published` listings past `sales_cutoff_at` as `expired`.
 */
export async function runMaintenanceSweepInClient(
  client: PoolClient
): Promise<MaintenanceSweepResult> {
  // 1. Expire stale held orders safely with SKIP LOCKED to avoid deadlocks under concurrency
  const staleHoldsRes = await client.query<{ id: number; listing_id: number }>(
    `
    SELECT id, listing_id
    FROM public.orders
    WHERE order_status = 'held'
      AND hold_expires_at <= NOW()
    FOR UPDATE SKIP LOCKED
    `
  );

  let expiredHolds = 0;
  let releasedUnits = 0;
  let expiredAttempts = 0;

  for (const order of staleHoldsRes.rows) {
    await client.query(
      `UPDATE public.orders SET order_status = 'expired' WHERE id = $1`,
      [order.id]
    );
    expiredHolds += 1;

    // Mark unresolved pending payment attempts expired (FR-ORDER-13)
    const attRes = await client.query(
      `
      UPDATE public.payment_attempts
      SET attempt_status = 'expired',
          application_disposition = CASE
            WHEN application_disposition = 'pending' THEN 'rejected'
            ELSE application_disposition
          END
      WHERE order_id = $1
        AND attempt_status = 'pending'
      `,
      [order.id]
    );
    expiredAttempts += attRes.rowCount ?? 0;

    // Release units back to available only if listing is still published & before cutoff & unit eligibility valid
    const relRes = await client.query(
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
    releasedUnits += relRes.rowCount ?? 0;

    await client.query(
      `
      INSERT INTO public.order_events (
        order_id, actor_id, actor_type, from_status, to_status, event_type, note
      )
      VALUES (
        $1, NULL, 'system', 'held', 'expired', 'hold_expired',
        'Reservation hold expired automatically; eligible units released.'
      )
      `,
      [order.id]
    );
  }

  // 2. Mark confirmed orders past fulfilment_deadline_at as missed (FR-ORDER-08 / FR-PAY-13)
  const missedRes = await client.query<{ id: number; buyer_id: number }>(
    `
    SELECT id, buyer_id
    FROM public.orders
    WHERE order_status = 'confirmed'
      AND fulfilment_deadline_at <= NOW()
    FOR UPDATE SKIP LOCKED
    `
  );

  let missedOrders = 0;
  for (const order of missedRes.rows) {
    await client.query(
      `UPDATE public.orders SET order_status = 'missed' WHERE id = $1`,
      [order.id]
    );
    missedOrders += 1;

    await client.query(
      `
      INSERT INTO public.order_events (
        order_id, actor_id, actor_type, from_status, to_status, event_type, note
      )
      VALUES (
        $1, NULL, 'system', 'confirmed', 'missed', 'fulfilment_missed',
        'Fulfilment deadline passed without completed pickup or handover; sold unit remains permanently allocated (FR-LIST-08 / FR-PAY-13).'
      )
      `,
      [order.id]
    );

    await client.query(
      `
      INSERT INTO public.notifications (user_id, order_id, title, body, kind)
      VALUES ($1, $2, $3, $4, 'warning')
      `,
      [
        order.buyer_id,
        order.id,
        "Order Marked Missed",
        `The fulfilment deadline for Order #${order.id} passed before completion.`,
      ]
    );
  }

  // 3. Expire published listings whose sales_cutoff_at has passed
  const expiredListingsRes = await client.query(
    `
    UPDATE public.listings
    SET listing_status = 'expired'
    WHERE id IN (
      SELECT id
      FROM public.listings
      WHERE listing_status = 'published'
        AND sales_cutoff_at <= NOW()
      FOR UPDATE SKIP LOCKED
    )
    `
  );

  // Unsold units of an expired listing go off sale too. Left 'available' they would keep their
  // ticket reference reserved in uq_canonical_ref_active_or_sold and block a fresh listing.
  await client.query(
    `
    UPDATE public.sale_units
    SET unit_status = 'unavailable'
    WHERE id IN (
      SELECT su.id
      FROM public.sale_units su
      JOIN public.listings l ON l.id = su.listing_id
      WHERE l.listing_status = 'expired'
        AND su.unit_status = 'available'
      FOR UPDATE OF su SKIP LOCKED
    )
    `
  );

  const nowRes = await client.query<{ now: string }>("SELECT NOW()::TEXT AS now");

  return {
    expired_holds: expiredHolds,
    released_units: releasedUnits,
    expired_attempts: expiredAttempts,
    missed_orders: missedOrders,
    expired_listings: expiredListingsRes.rowCount ?? 0,
    swept_at: nowRes.rows[0]?.now ?? new Date().toISOString(),
  };
}

const OPPORTUNISTIC_SWEEP_COOLDOWN_MS = 60_000;
let lastOpportunisticSweepMs = 0;

export async function runMaintenanceSweep(
  client?: PoolClient,
  actorId?: number | null
): Promise<MaintenanceSweepResult> {
  if (client) {
    return runMaintenanceSweepInClient(client);
  }
  return withTransaction((tx) => runMaintenanceSweepInClient(tx), { actorId });
}

/**
 * Runs the sweep at most once a minute per server instance. Public catalogue reads call this so
 * abandoned holds return to sale without waiting for the daily cron. Never throws.
 */
export async function runOpportunisticMaintenanceSweep(): Promise<MaintenanceSweepResult | null> {
  const now = Date.now();
  if (now - lastOpportunisticSweepMs < OPPORTUNISTIC_SWEEP_COOLDOWN_MS) {
    return null;
  }
  lastOpportunisticSweepMs = now;
  try {
    return await runMaintenanceSweep();
  } catch (err) {
    console.error("[maintenance] opportunistic sweep failed:", err);
    return null;
  }
}
