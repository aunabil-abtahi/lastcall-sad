import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { isHandoverCodeValid } from "@/lib/handover-code";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { revalidateImpactStats } from "@/lib/impact-stats";
import { runMaintenanceSweepInClient } from "@/lib/maintenance";
import { hydrateOrderDetail } from "@/lib/orders-query";
import { fulfilOrderSchema } from "@/lib/validators";

/**
 * POST /api/orders/[id]/fulfil
 * Confirms food pickup or authorized Event/Bus ticket handover:
 * - Authorized actor ONLY: listing seller or admin (FR-ORDER-07)
 * - Blocks with HTTP 409 if an open_blocking exception_cases row exists (FR-ORDER-14 / D6)
 * - Enforces pickup window for food (FR-ORDER-06) & transfer deadline for tickets (FR-EVENT-02 / FR-BUS-03)
 * - Appends immutable `ticket_ownership_history` custody transfer ONLY at Fulfilled (FR-TCKT-02 / FR-BUS-03)
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const orderId = parsePositiveIntId(rawId);
    if (!orderId) {
      return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
    }

    let rawBody: Record<string, unknown> = {};
    try {
      rawBody = (await req.json()) as Record<string, unknown>;
    } catch {
      rawBody = {};
    }
    const parsed = fulfilOrderSchema.parse(rawBody);

    await withTransaction(
      async (client) => {
        await runMaintenanceSweepInClient(client);

        const ordRes = await client.query<{
          id: number;
          buyer_id: number;
          listing_id: number;
          order_status: string;
          fulfilment_deadline_at: string;
          seller_id: number;
          category: string;
          title: string;
          now_ts: string;
        }>(
          `
          SELECT o.id, o.buyer_id, o.listing_id, o.order_status, o.fulfilment_deadline_at,
                 l.seller_id, l.category, l.title, NOW()::TEXT AS now_ts
          FROM public.orders o
          JOIN public.listings l ON l.id = o.listing_id
          WHERE o.id = $1
          FOR UPDATE OF o
          `,
          [orderId]
        );

        const order = ordRes.rows[0];
        if (!order) {
          throw Object.assign(new Error("Order not found."), { httpStatus: 404 });
        }

        // FR-ORDER-07: Only listing seller or admin verifier may confirm fulfilment
        const isSeller = order.seller_id === authRes.auth.user.id;
        const isAdmin = authRes.auth.user.role === "admin";
        if (!isSeller && !isAdmin) {
          throw Object.assign(
            new Error("Only the listing seller or an authorized administrator may confirm fulfilment (FR-ORDER-07)."),
            { httpStatus: 403 }
          );
        }

        if (order.order_status !== "confirmed") {
          throw Object.assign(
            new Error(`Order #${order.id} cannot be fulfilled because its status is ${order.order_status}.`),
            { httpStatus: 409 }
          );
        }

        // FR-ORDER-14 / D6: Strictly block fulfilment if an open_blocking exception case exists
        const excRes = await client.query<{ id: number; reason: string }>(
          `
          SELECT id, reason
          FROM public.exception_cases
          WHERE order_id = $1 AND case_status = 'open_blocking'
          LIMIT 1
          `,
          [order.id]
        );
        if (excRes.rows.length > 0) {
          throw Object.assign(
            new Error(
              `Fulfilment blocked by open Exception Case #${excRes.rows[0].id}: ${excRes.rows[0].reason} (SRS D6 / FR-ORDER-14).`
            ),
            { httpStatus: 409, code: "BLOCKING_EXCEPTION_OPEN" }
          );
        }

        // The buyer's code proves they were present. Admins may complete a handover without it.
        if (!isAdmin && !isHandoverCodeValid(order.id, parsed.handover_code ?? "")) {
          throw Object.assign(
            new Error("That code does not match this order. Ask the buyer for the code on their order page."),
            { httpStatus: 400, code: "INVALID_HANDOVER_CODE" }
          );
        }

        const nowMs = new Date(order.now_ts).getTime();
        const deadlineMs = new Date(order.fulfilment_deadline_at).getTime();
        if (nowMs >= deadlineMs) {
          throw Object.assign(
            new Error("Fulfilment deadline has already passed (FR-ORDER-08)."),
            { httpStatus: 409 }
          );
        }

        let defaultMethod = "in_person_pickup";

        if (order.category === "food") {
          // FR-ORDER-06: Accept collection only when server time >= pickup_start_at and < pickup_end_at
          const foodRes = await client.query<{ pickup_start_at: string; pickup_end_at: string }>(
            `SELECT pickup_start_at, pickup_end_at FROM public.food_offer_details WHERE listing_id = $1`,
            [order.listing_id]
          );
          const food = foodRes.rows[0];
          if (food) {
            const endMs = new Date(food.pickup_end_at).getTime();
            if (nowMs >= endMs) {
              throw Object.assign(
                new Error("Food pickup deadline has already passed (FR-ORDER-06)."),
                { httpStatus: 409 }
              );
            }
          }
          defaultMethod = "In-person vendor counter pickup";
        } else if (order.category === "event_ticket") {
          const evRes = await client.query<{
            sale_unit_id: number;
            transfer_deadline_at: string;
            permitted_handover_method: string;
            eligibility_expires_at: string | null;
          }>(
            `
            SELECT etd.sale_unit_id, etd.transfer_deadline_at,
                   etd.permitted_handover_method, su.eligibility_expires_at
            FROM public.order_units ou
            JOIN public.sale_units su ON su.id = ou.sale_unit_id
            JOIN public.event_ticket_details etd ON etd.sale_unit_id = su.id
            WHERE ou.order_id = $1
            LIMIT 1
            `,
            [order.id]
          );
          const ev = evRes.rows[0];
          if (ev) {
            if (nowMs >= new Date(ev.transfer_deadline_at).getTime()) {
              throw Object.assign(
                new Error("Event ticket transfer deadline has already passed (FR-EVENT-02)."),
                { httpStatus: 409 }
              );
            }
            if (ev.eligibility_expires_at && nowMs >= new Date(ev.eligibility_expires_at).getTime()) {
              throw Object.assign(
                new Error("Ticket issuer eligibility window has expired (FR-EVENT-02)."),
                { httpStatus: 409 }
              );
            }
            defaultMethod = ev.permitted_handover_method;
            if (
              parsed.fulfilment_method &&
              parsed.fulfilment_method.trim().length > 0 &&
              parsed.fulfilment_method.trim().toLowerCase() !==
                ev.permitted_handover_method.trim().toLowerCase()
            ) {
              throw Object.assign(
                new Error(
                  `Fulfilment rejected: handover method must match the approved channel "${ev.permitted_handover_method}" (FR-EVENT-02).`
                ),
                { httpStatus: 400, code: "WRONG_HANDOVER_METHOD" }
              );
            }
          }
        } else if (order.category === "bus_ticket") {
          const busRes = await client.query<{
            sale_unit_id: number;
            transfer_deadline_at: string;
            permitted_handover_method: string;
            eligibility_expires_at: string | null;
          }>(
            `
            SELECT btd.sale_unit_id, btd.transfer_deadline_at,
                   btd.permitted_handover_method, su.eligibility_expires_at
            FROM public.order_units ou
            JOIN public.sale_units su ON su.id = ou.sale_unit_id
            JOIN public.bus_ticket_details btd ON btd.sale_unit_id = su.id
            WHERE ou.order_id = $1
            LIMIT 1
            `,
            [order.id]
          );
          const bus = busRes.rows[0];
          if (bus) {
            if (nowMs >= new Date(bus.transfer_deadline_at).getTime()) {
              throw Object.assign(
                new Error("Bus ticket transfer deadline has already passed (FR-BUS-03)."),
                { httpStatus: 409 }
              );
            }
            if (bus.eligibility_expires_at && nowMs >= new Date(bus.eligibility_expires_at).getTime()) {
              throw Object.assign(
                new Error("Bus operator transfer eligibility has expired (FR-BUS-03)."),
                { httpStatus: 409 }
              );
            }
            defaultMethod = bus.permitted_handover_method;
            if (
              parsed.fulfilment_method &&
              parsed.fulfilment_method.trim().length > 0 &&
              parsed.fulfilment_method.trim().toLowerCase() !==
                bus.permitted_handover_method.trim().toLowerCase()
            ) {
              throw Object.assign(
                new Error(
                  `Fulfilment rejected: handover method must match the approved bus transfer channel "${bus.permitted_handover_method}" (FR-BUS-03).`
                ),
                { httpStatus: 400, code: "WRONG_HANDOVER_METHOD" }
              );
            }
          }
        }

        const methodUsed = parsed.fulfilment_method?.trim() || defaultMethod;

        // FR-ORDER-12: Transition Confirmed -> Fulfilled
        await client.query(
          `
          UPDATE public.orders
          SET order_status = 'fulfilled',
              fulfilled_at = NOW(),
              fulfilled_by = $2,
              fulfilment_method = $3,
              fulfilment_note = $4
          WHERE id = $1
          `,
          [order.id, authRes.auth.user.id, methodUsed, parsed.fulfilment_note ?? null]
        );

        // FR-TCKT-02 / FR-BUS-03: Seal custody transfer ONLY at Fulfilled for Event & Bus tickets!
        if (order.category === "event_ticket" || order.category === "bus_ticket") {
          const units = await client.query<{ sale_unit_id: number }>(
            `SELECT sale_unit_id FROM public.order_units WHERE order_id = $1`,
            [order.id]
          );
          for (const u of units.rows) {
            await client.query(
              `UPDATE public.sale_units SET current_owner_id = $2 WHERE id = $1`,
              [u.sale_unit_id, order.buyer_id]
            );
            await client.query(
              `
              INSERT INTO public.ticket_ownership_history (
                sale_unit_id, from_user_id, to_user_id, order_id, transfer_method, transferred_at
              )
              VALUES ($1, $2, $3, $4, $5, NOW())
              `,
              [u.sale_unit_id, order.seller_id, order.buyer_id, order.id, methodUsed]
            );
          }
        }

        await client.query(
          `
          INSERT INTO public.order_events (
            order_id, actor_id, actor_type, from_status, to_status, event_type, note
          )
          VALUES ($1, $2, $3, 'confirmed', 'fulfilled', 'order_fulfilled', $4)
          `,
          [
            order.id,
            authRes.auth.user.id,
            isAdmin ? "admin" : "seller",
            `Fulfilment confirmed via ${methodUsed}.${parsed.fulfilment_note ? ` Note: ${parsed.fulfilment_note}` : ""}`,
          ]
        );

        await client.query(
          `
          INSERT INTO public.notifications (user_id, order_id, title, body, kind)
          VALUES ($1, $2, $3, $4, 'success')
          `,
          [
            order.buyer_id,
            order.id,
            `Order Fulfilled — ${order.title}`,
            `Order #${order.id} has been fulfilled (${methodUsed}). You can now leave a verified buyer review.`,
          ]
        );
      },
      { actorId: authRes.auth.user.id }
    );

    revalidateImpactStats();
    const order = await hydrateOrderDetail(orderId);
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
