import crypto from "crypto";
import fs from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isDatabaseConfigured, query, withTransaction } from "@/lib/db";
import { settlePaymentInTransaction } from "@/lib/payment-simulator";

function hydrateEnvFromDotEnvLocal(): void {
  if (process.env.DATABASE_URL?.trim()) return;
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key === "DATABASE_URL" && val && !val.startsWith("<")) {
      process.env.DATABASE_URL = val;
    }
  }
}

hydrateEnvFromDotEnvLocal();
const hasLiveDb = isDatabaseConfigured();

if (!hasLiveDb) {
  console.warn(
    "[concurrency.test.ts] SKIPPED: DATABASE_URL is not configured in environment or src/.env.local. Configure live Supabase PostgreSQL 17 DATABASE_URL to run SELECT ... FOR UPDATE concurrency tests."
  );
}

const describeLiveDb = hasLiveDb ? describe : describe.skip;

describeLiveDb("Atomic Concurrency & Single-Allocation Locking Suite (FR-ORDER-01 / NFR-INT-01)", () => {
  let buyer1Id = 0;
  let buyer2Id = 0;
  let sellerId = 0;
  let locationId = 0;
  const createdListingIds: number[] = [];
  const createdOrderIds: number[] = [];

  beforeAll(async () => {
    const users = await query<{ id: number; email: string }>(
      `SELECT id, email FROM public.users WHERE email IN ('buyer@lastcall.test', 'buyer2@lastcall.test', 'food@lastcall.test')`
    );
    buyer1Id = users.rows.find((u) => u.email === "buyer@lastcall.test")?.id ?? 0;
    buyer2Id = users.rows.find((u) => u.email === "buyer2@lastcall.test")?.id ?? 0;
    sellerId = users.rows.find((u) => u.email === "food@lastcall.test")?.id ?? 0;

    const loc = await query<{ id: number }>(`SELECT id FROM public.locations ORDER BY id ASC LIMIT 1`);
    locationId = loc.rows[0]?.id ?? 0;
  });

  afterAll(async () => {
    for (const oid of createdOrderIds.reverse()) {
      await query(`DELETE FROM public.refund_reviews WHERE order_id = $1`, [oid]).catch(() => {});
      await query(`DELETE FROM public.notifications WHERE order_id = $1`, [oid]).catch(() => {});
      await query(`DELETE FROM public.order_events WHERE order_id = $1`, [oid]).catch(() => {});
      await query(`DELETE FROM public.payment_attempts WHERE order_id = $1`, [oid]).catch(() => {});
      await query(`DELETE FROM public.order_units WHERE order_id = $1`, [oid]).catch(() => {});
    }
    for (const lid of createdListingIds.reverse()) {
      await query(`DELETE FROM public.private_evidence WHERE listing_id = $1`, [lid]).catch(() => {});
      await query(`DELETE FROM public.eligibility_decisions WHERE listing_id = $1`, [lid]).catch(() => {});
      await query(
        `DELETE FROM public.event_ticket_details WHERE sale_unit_id IN (SELECT id FROM public.sale_units WHERE listing_id = $1)`,
        [lid]
      ).catch(() => {});
      await query(
        `DELETE FROM public.bus_ticket_details WHERE sale_unit_id IN (SELECT id FROM public.sale_units WHERE listing_id = $1)`,
        [lid]
      ).catch(() => {});
      await query(
        `DELETE FROM public.ticket_ownership_history WHERE sale_unit_id IN (SELECT id FROM public.sale_units WHERE listing_id = $1)`,
        [lid]
      ).catch(() => {});
      await query(
        `DELETE FROM public.order_units WHERE sale_unit_id IN (SELECT id FROM public.sale_units WHERE listing_id = $1)`,
        [lid]
      ).catch(() => {});
      await query(`DELETE FROM public.sale_units WHERE listing_id = $1`, [lid]);
      await query(`DELETE FROM public.orders WHERE listing_id = $1`, [lid]);
      await query(`DELETE FROM public.listings WHERE id = $1`, [lid]);
    }
  });

  async function tryAtomicHold(
    buyerId: number,
    listingId: number,
    qty: number,
    unitPriceMinor: number
  ): Promise<{ ok: boolean; orderId?: number; unitIds?: number[] }> {
    return withTransaction(async (client) => {
      const locked = await client.query<{ id: number; fulfilment_deadline_at: string }>(
        `
        SELECT id, fulfilment_deadline_at
        FROM public.sale_units
        WHERE listing_id = $1
          AND unit_status = 'available'
          AND active_hold_order_id IS NULL
          AND sold_order_id IS NULL
        ORDER BY id ASC
        LIMIT $2
        FOR UPDATE SKIP LOCKED
        `,
        [listingId, qty]
      );

      if (locked.rows.length < qty) {
        return { ok: false };
      }

      const ord = await client.query<{ id: number }>(
        `
        INSERT INTO public.orders (
          buyer_id, listing_id, quantity, quoted_amount_minor, currency,
          order_status, hold_expires_at, fulfilment_deadline_at
        )
        VALUES ($1, $2, $3, $4, 'BDT', 'held', NOW() + INTERVAL '10 minutes', $5::TIMESTAMPTZ)
        RETURNING id
        `,
        [buyerId, listingId, qty, unitPriceMinor * qty, locked.rows[0].fulfilment_deadline_at]
      );
      const orderId = ord.rows[0].id;
      const unitIds = locked.rows.map((u) => u.id);

      await client.query(
        `UPDATE public.sale_units SET unit_status = 'held', active_hold_order_id = $1 WHERE id = ANY($2::BIGINT[])`,
        [orderId, unitIds]
      );
      for (const uid of unitIds) {
        await client.query(
          `INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor) VALUES ($1, $2, $3)`,
          [orderId, uid, unitPriceMinor]
        );
      }

      return { ok: true, orderId, unitIds };
    });
  }

  it("allows exactly 1 winner when 5 buyers race concurrently for a 1-unit ticket (FR-ORDER-01 / TC-18)", async () => {
    const suffix = crypto.randomBytes(4).toString("hex");
    const lst = await query<{ id: number }>(
      `
      INSERT INTO public.listings (
        seller_id, location_id, category, title, original_price_minor,
        sale_price_minor, currency, sales_cutoff_at, listing_status
      )
      VALUES ($1, $2, 'event_ticket', $3, 150000, 100000, 'BDT', NOW() + INTERVAL '4 hours', 'published')
      RETURNING id
      `,
      [sellerId, locationId, `Concurrency Single Ticket ${suffix}`]
    );
    const listingId = lst.rows[0].id;
    createdListingIds.push(listingId);

    await query(
      `
      INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id)
      VALUES ($1, 'VIP-01', 'available', NOW() + INTERVAL '6 hours', $2)
      `,
      [listingId, sellerId]
    );

    const racers = [buyer1Id, buyer2Id, buyer1Id, buyer2Id, buyer1Id];
    const results = await Promise.all(racers.map((b) => tryAtomicHold(b, listingId, 1, 100000)));
    const winners = results.filter((r) => r.ok);
    for (const w of winners) {
      if (w.orderId) createdOrderIds.push(w.orderId);
    }

    expect(winners.length).toBe(1);
    expect(results.filter((r) => !r.ok).length).toBe(4);
  });

  it("allocates disjoint units with zero oversell when 3 buyers concurrently request 2 units from a 4-unit Food lot (FR-ORDER-01 / FR-LIST-09)", async () => {
    const suffix = crypto.randomBytes(4).toString("hex");
    const lst = await query<{ id: number }>(
      `
      INSERT INTO public.listings (
        seller_id, location_id, category, title, original_price_minor,
        sale_price_minor, currency, sales_cutoff_at, listing_status
      )
      VALUES ($1, $2, 'food', $3, 60000, 35000, 'BDT', NOW() + INTERVAL '3 hours', 'published')
      RETURNING id
      `,
      [sellerId, locationId, `Concurrency 4-Unit Food ${suffix}`]
    );
    const listingId = lst.rows[0].id;
    createdListingIds.push(listingId);

    for (let i = 1; i <= 4; i++) {
      await query(
        `
        INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id)
        VALUES ($1, $2, 'available', NOW() + INTERVAL '4 hours', $3)
        `,
        [listingId, `Box #${i}`, sellerId]
      );
    }

    const results = await Promise.all([
      tryAtomicHold(buyer1Id, listingId, 2, 35000),
      tryAtomicHold(buyer2Id, listingId, 2, 35000),
      tryAtomicHold(buyer1Id, listingId, 2, 35000),
    ]);

    const winners = results.filter((r) => r.ok);
    expect(winners.length).toBe(2);

    const allAllocatedUnitIds = winners.flatMap((w) => w.unitIds ?? []);
    expect(allAllocatedUnitIds.length).toBe(4);
    expect(new Set(allAllocatedUnitIds).size).toBe(4); // Strictly disjoint

    for (const w of winners) {
      if (w.orderId) createdOrderIds.push(w.orderId);
    }
  });

  it("guarantees at most one applied payment per order under concurrent verified settlement races (NFR-INT-01 / TC-52)", async () => {
    const suffix = crypto.randomBytes(4).toString("hex");
    const lst = await query<{ id: number }>(
      `
      INSERT INTO public.listings (
        seller_id, location_id, category, title, original_price_minor,
        sale_price_minor, currency, sales_cutoff_at, listing_status
      )
      VALUES ($1, $2, 'food', $3, 50000, 30000, 'BDT', NOW() + INTERVAL '3 hours', 'published')
      RETURNING id
      `,
      [sellerId, locationId, `Concurrency Payment Race ${suffix}`]
    );
    const listingId = lst.rows[0].id;
    createdListingIds.push(listingId);

    await query(
      `
      INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id)
      VALUES ($1, 'Box #1', 'available', NOW() + INTERVAL '4 hours', $2)
      `,
      [listingId, sellerId]
    );

    const hold = await tryAtomicHold(buyer1Id, listingId, 1, 30000);
    expect(hold.ok).toBe(true);
    const orderId = hold.orderId!;
    createdOrderIds.push(orderId);

    const [r1, r2] = await Promise.all([
      withTransaction((client) =>
        settlePaymentInTransaction(client, {
          orderId,
          provider: "simulator",
          idempotencyKey: `race-pay-1-${suffix}`,
          transactionReference: `RACE-1-${suffix}`,
          amountMinor: 30000,
          currency: "BDT",
          outcome: "succeeded",
          actorId: buyer1Id,
        })
      ),
      withTransaction((client) =>
        settlePaymentInTransaction(client, {
          orderId,
          provider: "simulator",
          idempotencyKey: `race-pay-2-${suffix}`,
          transactionReference: `RACE-2-${suffix}`,
          amountMinor: 30000,
          currency: "BDT",
          outcome: "succeeded",
          actorId: buyer1Id,
        })
      ),
    ]);

    const dispositions = [r1.disposition, r2.disposition].sort();
    expect(dispositions).toEqual(["applied", "refund_review"]);
  });
});
