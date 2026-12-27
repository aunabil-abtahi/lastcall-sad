import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { revalidateImpactStats } from "@/lib/impact-stats";
import { hydrateOrderDetail } from "@/lib/orders-query";

/**
 * POST /api/orders/[id]/cancel
 * Allows purchasing buyer (or admin) to release an active unpaid `held` order voluntarily.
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

    await withTransaction(
      async (client) => {
        const res = await client.query<{
          id: number;
          buyer_id: number;
          order_status: string;
        }>(`SELECT id, buyer_id, order_status FROM public.orders WHERE id = $1 FOR UPDATE`, [
          orderId,
        ]);

        const order = res.rows[0];
        if (!order) {
          throw Object.assign(new Error("Order not found."), { httpStatus: 404 });
        }
        if (order.buyer_id !== authRes.auth.user.id && authRes.auth.user.role !== "admin") {
          throw Object.assign(new Error("Forbidden."), { httpStatus: 403 });
        }
        if (order.order_status !== "held") {
          throw Object.assign(
            new Error(
              `Only active unpaid holds can be cancelled by the buyer. Order is currently ${order.order_status}.`
            ),
            { httpStatus: 409 }
          );
        }

        await client.query(`UPDATE public.orders SET order_status = 'cancelled' WHERE id = $1`, [
          orderId,
        ]);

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
          [orderId]
        );

        await client.query(
          `
          INSERT INTO public.order_events (
            order_id, actor_id, actor_type, from_status, to_status, event_type, note
          )
          VALUES ($1, $2, $3, 'held', 'cancelled', 'hold_cancelled', 'Buyer voluntarily released reservation hold; eligible units returned to Available.')
          `,
          [
            orderId,
            authRes.auth.user.id,
            authRes.auth.user.role === "admin" ? "admin" : "buyer",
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
