import type { PoolClient } from "pg";

export interface VoidedHold {
  id: number;
  buyer_id: number;
}

interface LifecycleActor {
  actorId: number;
  actorType: "admin" | "seller";
  eventType: string;
  note: string;
}

async function recordVoidedHolds(
  client: PoolClient,
  holds: VoidedHold[],
  actor: LifecycleActor
): Promise<void> {
  for (const hold of holds) {
    await client.query(
      `
      INSERT INTO public.order_events (
        order_id, actor_id, actor_type, from_status, to_status, event_type, note
      )
      VALUES ($1, $2, $3, 'held', 'voided', $4, $5)
      `,
      [hold.id, actor.actorId, actor.actorType, actor.eventType, actor.note]
    );
    await client.query(
      `
      INSERT INTO public.notifications (user_id, order_id, title, body, kind)
      VALUES ($1, $2, 'Reservation Cancelled', $3, 'warning')
      `,
      [
        hold.buyer_id,
        hold.id,
        `Order #${hold.id} was cancelled because the listing is no longer available. You have not been charged.`,
      ]
    );
  }
}

/**
 * Withdraws a listing: voids unpaid holds and takes every unsold unit off sale.
 * Sold units are never touched (FR-ADMIN-02 / FR-ADMIN-03 / FR-LIST-08).
 */
export async function withdrawListingInClient(
  client: PoolClient,
  listingId: number,
  actor: LifecycleActor
): Promise<VoidedHold[]> {
  await client.query(`UPDATE public.listings SET listing_status = 'withdrawn' WHERE id = $1`, [
    listingId,
  ]);

  const voided = await client.query<VoidedHold>(
    `
    UPDATE public.orders
    SET order_status = 'voided'
    WHERE listing_id = $1 AND order_status = 'held'
    RETURNING id, buyer_id
    `,
    [listingId]
  );

  await client.query(
    `
    UPDATE public.sale_units
    SET unit_status = 'unavailable', active_hold_order_id = NULL
    WHERE listing_id = $1 AND unit_status IN ('available', 'held')
    `,
    [listingId]
  );

  await recordVoidedHolds(client, voided.rows, actor);
  return voided.rows;
}

/**
 * Cancels unpaid holds on every listing of a seller who was just suspended or blocked.
 * The listings themselves stay as they are: the catalogue and reserve queries hide them
 * while the account is inactive, so lifting the suspension brings them back.
 */
export async function voidHoldsForInactiveSeller(
  client: PoolClient,
  sellerId: number,
  adminId: number
): Promise<VoidedHold[]> {
  const voided = await client.query<VoidedHold>(
    `
    UPDATE public.orders o
    SET order_status = 'voided'
    FROM public.listings l
    WHERE l.id = o.listing_id AND l.seller_id = $1 AND o.order_status = 'held'
    RETURNING o.id, o.buyer_id
    `,
    [sellerId]
  );
  if (voided.rows.length === 0) return [];

  await client.query(
    `
    UPDATE public.sale_units
    SET unit_status = 'available', active_hold_order_id = NULL
    WHERE active_hold_order_id = ANY($1::BIGINT[]) AND unit_status = 'held'
    `,
    [voided.rows.map((row) => row.id)]
  );

  await recordVoidedHolds(client, voided.rows, {
    actorId: adminId,
    actorType: "admin",
    eventType: "seller_suspended",
    note: "Unpaid hold voided because the seller account was suspended.",
  });
  return voided.rows;
}
