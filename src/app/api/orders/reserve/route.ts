import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getHoldDurationMinutes } from "@/lib/config";
import { withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweepInClient } from "@/lib/maintenance";
import { hydrateOrderDetail } from "@/lib/orders-query";
import { evaluateListingPrice } from "@/lib/pricing";
import type { DiscountRule, ListingCategory } from "@/lib/types";
import { reserveOrderSchema } from "@/lib/validators";

const MAX_ACTIVE_HOLDS_PER_BUYER = 5;

/**
 * POST /api/orders/reserve
 * Acquires an atomic exclusive time-bounded hold on 1..N food units or 1 event/bus ticket unit:
 * - SELECT ... FOR UPDATE SKIP LOCKED (FR-ORDER-01)
 * - Blocks seller self-reservation (FR-ORDER-05)
 * - Enforces sales_cutoff_at strictly before server time (FR-LIST-02)
 * - Caps hold_expires_at at MIN(NOW() + default_hold_minutes, sales_cutoff_at) (FR-ORDER-02 / NFR-MNT-01)
 * - Freezes dynamic time-decay minor-unit BDT quote at reservation time (FR-ORDER-04 / FR-PRICE-03)
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = reserveOrderSchema.parse(body);

    const { orderId, serverNow } = await withTransaction(
      async (client) => {
        // Reclaim expired holds opportunistically before locking fresh units
        await runMaintenanceSweepInClient(client);

        const listingRes = await client.query<{
          id: number;
          seller_id: number;
          category: ListingCategory;
          title: string;
          original_price_minor: number;
          sale_price_minor: number;
          currency: string;
          sales_cutoff_at: string;
          listing_status: string;
          seller_account_status: string;
          now_ts: string;
        }>(
          // FOR SHARE makes a concurrent withdrawal wait, so it always sees and voids this hold
          `
          SELECT l.id, l.seller_id, l.category, l.title, l.original_price_minor,
                 l.sale_price_minor, l.currency, l.sales_cutoff_at, l.listing_status,
                 u.account_status AS seller_account_status, NOW()::TEXT AS now_ts
          FROM public.listings l
          JOIN public.users u ON u.id = l.seller_id
          WHERE l.id = $1
          FOR SHARE OF l
          `,
          [parsed.listing_id]
        );

        const listing = listingRes.rows[0];
        if (!listing) {
          throw Object.assign(new Error("Listing not found."), { httpStatus: 404 });
        }

        // FR-ORDER-05: Reject seller self-reservation
        if (listing.seller_id === authRes.auth.user.id) {
          throw Object.assign(
            new Error("Sellers cannot reserve their own listings (FR-ORDER-05)."),
            { httpStatus: 403 }
          );
        }

        if (listing.listing_status !== "published" || listing.seller_account_status !== "active") {
          throw Object.assign(
            new Error("This listing is not currently published for reservation."),
            { httpStatus: 409 }
          );
        }

        const nowMs = new Date(listing.now_ts).getTime();
        const cutoffMs = new Date(listing.sales_cutoff_at).getTime();
        if (nowMs >= cutoffMs) {
          throw Object.assign(
            new Error("Reservation refused: listing sales cutoff has already passed (FR-LIST-02)."),
            { httpStatus: 409 }
          );
        }

        const activeHolds = await client.query<{ count: number }>(
          `
          SELECT COUNT(*)::INT AS count
          FROM public.orders
          WHERE buyer_id = $1 AND order_status = 'held' AND hold_expires_at > NOW()
          `,
          [authRes.auth.user.id]
        );
        if ((activeHolds.rows[0]?.count ?? 0) >= MAX_ACTIVE_HOLDS_PER_BUYER) {
          throw Object.assign(
            new Error(
              `You already have ${MAX_ACTIVE_HOLDS_PER_BUYER} unpaid reservations. Pay for one or cancel it first.`
            ),
            { httpStatus: 409, code: "TOO_MANY_HOLDS" }
          );
        }

        // FR-LIST-09: Event & Bus tickets allow exactly 1 discrete unit per order
        const requestedQty = listing.category === "food" ? parsed.quantity : 1;
        if (listing.category !== "food" && parsed.quantity !== 1) {
          throw Object.assign(
            new Error("Event and Intercity Bus ticket listings are reserved 1 discrete ticket at a time (FR-LIST-09)."),
            { httpStatus: 400 }
          );
        }

        // Lock eligible available units atomically using FOR UPDATE SKIP LOCKED (FR-ORDER-01 / FR-LIST-04)
        const lockedUnits = await client.query<{
          id: number;
          fulfilment_deadline_at: string;
        }>(
          // A unit is only deliverable while its eligibility lasts, so that caps the deadline too
          `
          SELECT id,
                 LEAST(fulfilment_deadline_at, eligibility_expires_at) AS fulfilment_deadline_at
          FROM public.sale_units
          WHERE listing_id = $1
            AND unit_status = 'available'
            AND active_hold_order_id IS NULL
            AND sold_order_id IS NULL
            AND (eligibility_expires_at IS NULL OR eligibility_expires_at > NOW())
          ORDER BY id ASC
          LIMIT $2
          FOR UPDATE SKIP LOCKED
          `,
          [listing.id, requestedQty]
        );

        if (lockedUnits.rows.length < requestedQty) {
          throw Object.assign(
            new Error(
              lockedUnits.rows.length === 0
                ? "All units are currently held by another buyer or sold out. Check back shortly."
                : `Only ${lockedUnits.rows.length} unit(s) currently available.`
            ),
            { httpStatus: 409 }
          );
        }

        // Evaluate server-authoritative dynamic time-decay price & freeze quote (FR-PRICE-02 / FR-PRICE-03)
        let rules: DiscountRule[] = [];
        if (listing.category === "food") {
          const rulesRes = await client.query<DiscountRule>(
            `SELECT id, listing_id, threshold_minutes, discount_percent FROM public.discount_rules WHERE listing_id = $1`,
            [listing.id]
          );
          rules = rulesRes.rows;
        }

        const priceEval = evaluateListingPrice({
          category: listing.category,
          originalPriceMinor: listing.original_price_minor,
          baseSaleMinor: listing.sale_price_minor,
          salesCutoffAt: listing.sales_cutoff_at,
          discountRules: rules,
          nowMs,
        });

        const unitPriceMinor = priceEval.effective_price_minor;
        const quotedAmountMinor = unitPriceMinor * requestedQty;

        // Read configurable hold duration (NFR-MNT-01) and cap at sales_cutoff_at (FR-ORDER-02)
        const holdMinutes = await getHoldDurationMinutes(client);
        const earliestFulfilmentDeadline = lockedUnits.rows.reduce(
          (min, u) =>
            new Date(u.fulfilment_deadline_at).getTime() < new Date(min).getTime()
              ? u.fulfilment_deadline_at
              : min,
          lockedUnits.rows[0].fulfilment_deadline_at
        );

        const ordIns = await client.query<{ id: number }>(
          `
          INSERT INTO public.orders (
            buyer_id, listing_id, quantity, quoted_amount_minor, currency,
            order_status, hold_expires_at, fulfilment_deadline_at
          )
          VALUES (
            $1, $2, $3, $4, $5, 'held',
            LEAST(NOW() + ($6::INT * INTERVAL '1 minute'), $7::TIMESTAMPTZ, $8::TIMESTAMPTZ),
            $8::TIMESTAMPTZ
          )
          RETURNING id
          `,
          [
            authRes.auth.user.id,
            listing.id,
            requestedQty,
            quotedAmountMinor,
            listing.currency,
            holdMinutes,
            listing.sales_cutoff_at,
            earliestFulfilmentDeadline,
          ]
        );
        const newOrderId = ordIns.rows[0].id;

        const unitIds = lockedUnits.rows.map((u) => u.id);
        await client.query(
          `
          UPDATE public.sale_units
          SET unit_status = 'held', active_hold_order_id = $1
          WHERE id = ANY($2::BIGINT[])
          `,
          [newOrderId, unitIds]
        );

        for (const uid of unitIds) {
          await client.query(
            `INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor) VALUES ($1, $2, $3)`,
            [newOrderId, uid, unitPriceMinor]
          );
        }

        await client.query(
          `
          INSERT INTO public.order_events (
            order_id, actor_id, actor_type, from_status, to_status, event_type, note, metadata
          )
          VALUES ($1, $2, 'buyer', NULL, 'held', 'hold_acquired', $3, $4::jsonb)
          `,
          [
            newOrderId,
            authRes.auth.user.id,
            `Exclusive ${holdMinutes}-minute hold acquired for ${requestedQty} unit(s) at frozen unit price ${unitPriceMinor} minor BDT.`,
            JSON.stringify({
              quantity: requestedQty,
              unit_price_minor: unitPriceMinor,
              quoted_amount_minor: quotedAmountMinor,
              hold_minutes: holdMinutes,
              discount_percent: priceEval.discount_percent,
              unit_ids: unitIds,
            }),
          ]
        );

        return { orderId: newOrderId, serverNow: listing.now_ts };
      },
      { actorId: authRes.auth.user.id }
    );

    const order = await hydrateOrderDetail(orderId);
    return NextResponse.json({ order, serverNow }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
