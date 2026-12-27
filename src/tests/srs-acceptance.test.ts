import crypto from "crypto";
import fs from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isDatabaseConfigured, query, withTransaction } from "@/lib/db";
import { hydratePublicListings } from "@/lib/listings-query";
import { runMaintenanceSweepInClient } from "@/lib/maintenance";
import { settlePaymentInTransaction } from "@/lib/payment-simulator";
import { normalizeCanonicalRef } from "@/lib/validators";

// Load src/.env.local if DATABASE_URL is not already exported in the shell environment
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
    "[srs-acceptance.test.ts] SKIPPED: DATABASE_URL is not configured in environment or src/.env.local. Configure live Supabase PostgreSQL 17 DATABASE_URL to execute live DB acceptance tests."
  );
}

const describeLiveDb = hasLiveDb ? describe : describe.skip;

describeLiveDb("SRS v0.2 Live PostgreSQL 17 Acceptance Suite (DATABASE_URL)", () => {
  let buyerId = 0;
  let sellerId = 0;
  let adminId = 0;
  let locationId = 0;
  const createdListingIds: number[] = [];
  const createdOrderIds: number[] = [];

  beforeAll(async () => {
    const users = await query<{ id: number; email: string }>(
      `SELECT id, email FROM public.users WHERE email IN ('buyer@lastcall.test', 'bus@lastcall.test', 'admin@lastcall.test')`
    );
    buyerId = users.rows.find((u) => u.email === "buyer@lastcall.test")?.id ?? 0;
    sellerId = users.rows.find((u) => u.email === "bus@lastcall.test")?.id ?? 0;
    adminId = users.rows.find((u) => u.email === "admin@lastcall.test")?.id ?? 0;

    const loc = await query<{ id: number }>(`SELECT id FROM public.locations ORDER BY id ASC LIMIT 1`);
    locationId = loc.rows[0]?.id ?? 0;

    expect(buyerId).toBeGreaterThan(0);
    expect(sellerId).toBeGreaterThan(0);
    expect(adminId).toBeGreaterThan(0);
    expect(locationId).toBeGreaterThan(0);
  });

  afterAll(async () => {
    // Clean up temporary test artifacts cleanly (respecting FK order)
    for (const oid of createdOrderIds.reverse()) {
      await query(`DELETE FROM public.reviews WHERE order_id = $1`, [oid]).catch(() => {});
      await query(`DELETE FROM public.exception_cases WHERE order_id = $1`, [oid]).catch(() => {});
      await query(`DELETE FROM public.refund_reviews WHERE order_id = $1`, [oid]).catch(() => {});
      await query(`DELETE FROM public.ticket_ownership_history WHERE order_id = $1`, [oid]).catch(() => {});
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

  it("enforces Train Ticket NID / Coupon / Voucher Draft-Only DB CHECK constraint (FR-LIST-03 / TC-39)", async () => {
    await expect(
      query(
        `
        INSERT INTO public.listings (
          seller_id, location_id, category, title, original_price_minor,
          sale_price_minor, currency, sales_cutoff_at, listing_status
        )
        VALUES ($1, $2, 'train_ticket', 'Suborna Express Prohibited Publish', 95000, 75000, 'BDT', NOW() + INTERVAL '4 hours', 'published')
        `,
        [sellerId, locationId]
      )
    ).rejects.toThrow();

    await expect(
      query(
        `
        INSERT INTO public.listings (
          seller_id, location_id, category, title, original_price_minor,
          sale_price_minor, currency, sales_cutoff_at, listing_status
        )
        VALUES ($1, $2, 'train_ticket', 'Suborna Express Prohibited Review', 95000, 75000, 'BDT', NOW() + INTERVAL '4 hours', 'pending_review')
        `,
        [sellerId, locationId]
      )
    ).rejects.toThrow();
  });

  it("blocks canonical duplicate ticket/PNR across active/sold units via partial unique index (FR-EVENT-03 / FR-BUS-02 / TC-13 / TC-123)", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const { issuerSlug, canonicalRefHash } = normalizeCanonicalRef(
      "Green Line Paribahan",
      `GL-QA-DUP-${suffix}`
    );

    const l1 = await query<{ id: number }>(
      `
      INSERT INTO public.listings (
        seller_id, location_id, category, title, original_price_minor,
        sale_price_minor, currency, sales_cutoff_at, listing_status
      )
      VALUES ($1, $2, 'bus_ticket', $3, 220000, 165000, 'BDT', NOW() + INTERVAL '4 hours', 'published')
      RETURNING id
      `,
      [sellerId, locationId, `QA Bus Dup 1 ${suffix}`]
    );
    createdListingIds.push(l1.rows[0].id);

    await query(
      `
      INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        issuer_slug, canonical_ref_hash, current_owner_id
      )
      VALUES ($1, 'Seat A-1', 'available', NOW() + INTERVAL '6 hours', $2, $3, $4)
      `,
      [l1.rows[0].id, issuerSlug, canonicalRefHash, sellerId]
    );

    const l2 = await query<{ id: number }>(
      `
      INSERT INTO public.listings (
        seller_id, location_id, category, title, original_price_minor,
        sale_price_minor, currency, sales_cutoff_at, listing_status
      )
      VALUES ($1, $2, 'bus_ticket', $3, 220000, 160000, 'BDT', NOW() + INTERVAL '4 hours', 'published')
      RETURNING id
      `,
      [sellerId, locationId, `QA Bus Dup 2 ${suffix}`]
    );
    createdListingIds.push(l2.rows[0].id);

    await expect(
      query(
        `
        INSERT INTO public.sale_units (
          listing_id, unit_label, unit_status, fulfilment_deadline_at,
          issuer_slug, canonical_ref_hash, current_owner_id
        )
        VALUES ($1, 'Seat A-1', 'available', NOW() + INTERVAL '6 hours', $2, $3, $4)
        `,
        [l2.rows[0].id, issuerSlug, canonicalRefHash, sellerId]
      )
    ).rejects.toThrow(/uq_canonical_ref_active_or_sold|duplicate key/i);
  });

  it("executes D2 Verified Decline release, D3 Late-Success Refund Review w/ zero restock, D6 blocking exception, and custody transfer ONLY at Fulfilled", async () => {
    const suffix = crypto.randomBytes(5).toString("hex");
    const secretPnr = `SECRET-PNR-${suffix}`;
    const { issuerSlug, canonicalRefHash } = normalizeCanonicalRef("Hanif Enterprise", secretPnr);

    const lst = await query<{ id: number }>(
      `
      INSERT INTO public.listings (
        seller_id, location_id, category, title, original_price_minor,
        sale_price_minor, currency, sales_cutoff_at, listing_status
      )
      VALUES ($1, $2, 'bus_ticket', $3, 200000, 150000, 'BDT', NOW() + INTERVAL '5 hours', 'published')
      RETURNING id
      `,
      [sellerId, locationId, `QA Bus Lifecycle ${suffix}`]
    );
    const listingId = lst.rows[0].id;
    createdListingIds.push(listingId);

    const su = await query<{ id: number }>(
      `
      INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        issuer_slug, canonical_ref_hash, current_owner_id
      )
      VALUES ($1, 'Seat B-4', 'available', NOW() + INTERVAL '6 hours', $2, $3, $4)
      RETURNING id
      `,
      [listingId, issuerSlug, canonicalRefHash, sellerId]
    );
    const unitId = su.rows[0].id;

    await query(
      `
      INSERT INTO public.bus_ticket_details (
        sale_unit_id, operator_name, coach_number, origin_city, destination_city,
        boarding_point, departure_at, coach_class, seat_number,
        transfer_deadline_at, permitted_handover_method, booking_pnr_private
      )
      VALUES (
        $1, 'Hanif Enterprise', 'HNF-901', 'Dhaka', 'Chattogram',
        'Kallyanpur Counter', NOW() + INTERVAL '8 hours', 'AC Business', 'B-4',
        NOW() + INTERVAL '6 hours', 'Operator Counter Reassignment', $2
      )
      `,
      [unitId, secretPnr]
    );

    await query(
      `
      INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
      VALUES ($1, $2, $3, 'bus_pnr_booking_proof', $4, 'Private PNR scan')
      `,
      [unitId, listingId, sellerId, `private/qa-${suffix}.pdf`]
    );

    // NFR-PRIV-01: Verify public catalogue hydration omits private PNR, canonical hash, and private evidence path
    const publicHydrated = await hydratePublicListings([listingId]);
    const serialized = JSON.stringify(publicHydrated);
    expect(serialized).not.toContain(secretPnr);
    expect(serialized).not.toContain(canonicalRefHash);
    expect(serialized).not.toContain(`private/qa-${suffix}.pdf`);

    // FR-ORDER-05: Seller self-reservation rejected at DB trigger level
    await expect(
      query(
        `
        INSERT INTO public.orders (
          buyer_id, listing_id, quantity, quoted_amount_minor, currency,
          order_status, hold_expires_at, fulfilment_deadline_at
        )
        VALUES ($1, $2, 1, 150000, 'BDT', 'held', NOW() + INTERVAL '10 minutes', NOW() + INTERVAL '6 hours')
        `,
        [sellerId, listingId]
      )
    ).rejects.toThrow(/FR-ORDER-05/i);

    // D2: Hold -> Verified Decline -> terminally declined & unit released back to available
    const declOrderId = await withTransaction(async (client) => {
      const ord = await client.query<{ id: number }>(
        `
        INSERT INTO public.orders (
          buyer_id, listing_id, quantity, quoted_amount_minor, currency,
          order_status, hold_expires_at, fulfilment_deadline_at
        )
        VALUES ($1, $2, 1, 150000, 'BDT', 'held', NOW() + INTERVAL '10 minutes', NOW() + INTERVAL '6 hours')
        RETURNING id
        `,
        [buyerId, listingId]
      );
      const oid = ord.rows[0].id;
      await client.query(
        `UPDATE public.sale_units SET unit_status = 'held', active_hold_order_id = $1 WHERE id = $2`,
        [oid, unitId]
      );
      await client.query(
        `INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor) VALUES ($1, $2, 150000)`,
        [oid, unitId]
      );

      const settled = await settlePaymentInTransaction(client, {
        orderId: oid,
        provider: "simulator",
        idempotencyKey: `qa-decline-${suffix}`,
        transactionReference: `QA-DEC-${suffix}`,
        amountMinor: 150000,
        currency: "BDT",
        outcome: "failed",
        actorId: buyerId,
      });
      expect(settled.orderStatus).toBe("declined");
      return oid;
    });
    createdOrderIds.push(declOrderId);

    const unitAfterDecline = await query<{ unit_status: string; active_hold_order_id: number | null }>(
      `SELECT unit_status, active_hold_order_id FROM public.sale_units WHERE id = $1`,
      [unitId]
    );
    expect(unitAfterDecline.rows[0].unit_status).toBe("available");
    expect(unitAfterDecline.rows[0].active_hold_order_id).toBeNull();

    // Timely Success -> Confirmed + Sold, with ZERO buyer custody transfer yet (custody seals ONLY at Fulfilled!)
    const paidOrderId = await withTransaction(async (client) => {
      const ord = await client.query<{ id: number }>(
        `
        INSERT INTO public.orders (
          buyer_id, listing_id, quantity, quoted_amount_minor, currency,
          order_status, hold_expires_at, fulfilment_deadline_at
        )
        VALUES ($1, $2, 1, 150000, 'BDT', 'held', NOW() + INTERVAL '10 minutes', NOW() + INTERVAL '6 hours')
        RETURNING id
        `,
        [buyerId, listingId]
      );
      const oid = ord.rows[0].id;
      await client.query(
        `UPDATE public.sale_units SET unit_status = 'held', active_hold_order_id = $1 WHERE id = $2`,
        [oid, unitId]
      );
      await client.query(
        `INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor) VALUES ($1, $2, 150000)`,
        [oid, unitId]
      );

      const settled = await settlePaymentInTransaction(client, {
        orderId: oid,
        provider: "simulator",
        idempotencyKey: `qa-confirm-${suffix}`,
        transactionReference: `QA-OK-${suffix}`,
        amountMinor: 150000,
        currency: "BDT",
        outcome: "succeeded",
        actorId: buyerId,
      });
      expect(settled.orderStatus).toBe("confirmed");
      expect(settled.disposition).toBe("applied");

      // D3: Distinct excess verified payment creates refund_reviews with zero restock
      const excess = await settlePaymentInTransaction(client, {
        orderId: oid,
        provider: "simulator",
        idempotencyKey: `qa-excess-${suffix}`,
        transactionReference: `QA-EXC-${suffix}`,
        amountMinor: 150000,
        currency: "BDT",
        outcome: "succeeded",
        actorId: buyerId,
      });
      expect(excess.disposition).toBe("refund_review");
      expect(excess.refundReview).not.toBeNull();
      expect(excess.orderStatus).toBe("confirmed");

      return oid;
    });
    createdOrderIds.push(paidOrderId);

    // Custody MUST NOT be transferred to buyer yet at Confirmed
    const custodyAtConfirmed = await query<{ count: number }>(
      `SELECT COUNT(*)::INT AS count FROM public.ticket_ownership_history WHERE order_id = $1`,
      [paidOrderId]
    );
    expect(custodyAtConfirmed.rows[0].count).toBe(0);

    // FR-LIST-08: Sold unit cannot be restocked back to available (DB trigger guard)
    await expect(
      query(`UPDATE public.sale_units SET unit_status = 'available', sold_order_id = NULL WHERE id = $1`, [
        unitId,
      ])
    ).rejects.toThrow(/FR-LIST-08/i);

    // D6: Open blocking exception halts fulfilment, and past deadline maintenance transitions Confirmed -> Missed
    await query(
      `
      INSERT INTO public.exception_cases (order_id, opened_by, case_status, reason)
      VALUES ($1, $2, 'open_blocking', 'QA blocking exception test')
      `,
      [paidOrderId, adminId]
    );
    await query(
      `UPDATE public.orders SET hold_expires_at = NOW() - INTERVAL '5 minutes', fulfilment_deadline_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
      [paidOrderId]
    );

    const sweep = await withTransaction((client) => runMaintenanceSweepInClient(client));
    expect(sweep.missed_orders).toBeGreaterThanOrEqual(1);

    const finalOrd = await query<{ order_status: string }>(
      `SELECT order_status FROM public.orders WHERE id = $1`,
      [paidOrderId]
    );
    expect(finalOrd.rows[0].order_status).toBe("missed");

    const finalUnit = await query<{ unit_status: string; sold_order_id: number | null }>(
      `SELECT unit_status, sold_order_id FROM public.sale_units WHERE id = $1`,
      [unitId]
    );
    expect(finalUnit.rows[0].unit_status).toBe("sold");
    expect(finalUnit.rows[0].sold_order_id).toBe(paidOrderId);
  });
});
