import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { adminExceptionResolveSchema } from "@/lib/validators";

/**
 * POST /api/admin/exceptions/[id]/resolve
 * Resolves an open_blocking exception case (SRS D6 / FR-ORDER-14):
 * - resolved_allow_fulfilment: lifts fulfilment block before deadline.
 * - resolved_cancelled: cancels unfulfilled Confirmed/Missed order while preserving sold unit immutability (FR-LIST-08).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const caseId = parsePositiveIntId(rawId);
    if (!caseId) {
      return NextResponse.json({ error: "Invalid exception case ID." }, { status: 400 });
    }

    const body = await req.json();
    const parsed = adminExceptionResolveSchema.parse(body);

    const resolved = await withTransaction(
      async (client) => {
        const ecRes = await client.query<{
          id: number;
          order_id: number;
          case_status: string;
          order_status: string;
          buyer_id: number;
        }>(
          `
          SELECT ec.id, ec.order_id, ec.case_status, o.order_status, o.buyer_id
          FROM public.exception_cases ec
          JOIN public.orders o ON o.id = ec.order_id
          WHERE ec.id = $1
          FOR UPDATE OF ec, o
          `,
          [caseId]
        );
        const ec = ecRes.rows[0];
        if (!ec) {
          throw Object.assign(new Error("Exception case not found."), { httpStatus: 404 });
        }

        if (ec.case_status !== "open_blocking") {
          throw Object.assign(new Error("This exception case has already been resolved."), {
            httpStatus: 409,
            code: "ALREADY_RESOLVED",
          });
        }

        if (parsed.case_status === "resolved_cancelled" && ec.order_status === "fulfilled") {
          throw Object.assign(
            new Error("Cannot cancel an already Fulfilled order (FR-ORDER-10 / D6)."),
            { httpStatus: 409 }
          );
        }

        const upd = await client.query(
          `
          UPDATE public.exception_cases
          SET case_status = $2,
              resolution_note = $3,
              resolved_by = $4,
              resolved_at = NOW()
          WHERE id = $1
          RETURNING *
          `,
          [ec.id, parsed.case_status, parsed.resolution_note, authRes.auth.user.id]
        );

        let nextOrderStatus = ec.order_status;
        if (
          parsed.case_status === "resolved_cancelled" &&
          (ec.order_status === "confirmed" || ec.order_status === "missed")
        ) {
          // Mark order cancelled while strictly preserving sold sale_units (FR-LIST-08)
          await client.query(`UPDATE public.orders SET order_status = 'cancelled' WHERE id = $1`, [
            ec.order_id,
          ]);
          nextOrderStatus = "cancelled";

          // The buyer has paid, so the cancellation must surface in the refund queue
          await client.query(
            `
            INSERT INTO public.refund_reviews (
              order_id, payment_attempt_id, amount_minor, currency, reason, review_status
            )
            SELECT pa.order_id, pa.id, pa.amount_minor, pa.currency, $2, 'pending_review'
            FROM public.payment_attempts pa
            WHERE pa.order_id = $1 AND pa.application_disposition = 'applied'
            ON CONFLICT (payment_attempt_id) DO NOTHING
            `,
            [ec.order_id, `Paid order cancelled by Exception Case #${ec.id}: ${parsed.resolution_note}`]
          );
        }

        await client.query(
          `
          INSERT INTO public.order_events (
            order_id, actor_id, actor_type, from_status, to_status, event_type, note
          )
          VALUES ($1, $2, 'admin', $3, $4, 'exception_case_resolved', $5)
          `,
          [
            ec.order_id,
            authRes.auth.user.id,
            ec.order_status,
            nextOrderStatus,
            `Exception Case #${ec.id} resolved as ${parsed.case_status}: ${parsed.resolution_note}`,
          ]
        );

        await client.query(
          `
          INSERT INTO public.notifications (user_id, order_id, title, body, kind)
          VALUES ($1, $2, 'Order Exception Resolved', $3, 'info')
          `,
          [
            ec.buyer_id,
            ec.order_id,
            parsed.case_status === "resolved_cancelled"
              ? `Order #${ec.order_id} was cancelled and your payment is now in refund review. Note: ${parsed.resolution_note}`
              : ec.order_status === "confirmed"
                ? `The review on Order #${ec.order_id} was cleared. Pickup or handover can now proceed before the deadline.`
                : `The review on Order #${ec.order_id} was closed. Note: ${parsed.resolution_note}`,
          ]
        );

        return upd.rows[0];
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ exceptionCase: resolved });
  } catch (err) {
    return handleApiError(err);
  }
}
