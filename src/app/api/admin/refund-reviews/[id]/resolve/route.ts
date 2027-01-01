import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import type { RefundReview } from "@/lib/types";
import { adminRefundResolveSchema } from "@/lib/validators";

/**
 * POST /api/admin/refund-reviews/[id]/resolve
 * Resolves a late/excess verified payment refund review record (FR-PAY-08 / D3).
 * Strictly preserves ZERO automatic restock of any sold sale_unit (FR-LIST-08).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const reviewId = parsePositiveIntId(rawId);
    if (!reviewId) {
      return NextResponse.json({ error: "Invalid refund review ID." }, { status: 400 });
    }

    const body = await req.json();
    const parsed = adminRefundResolveSchema.parse(body);

    const resolved = await withTransaction(
      async (client) => {
        const current = await client.query<{ review_status: string }>(
          `SELECT review_status FROM public.refund_reviews WHERE id = $1 FOR UPDATE`,
          [reviewId]
        );
        const currentStatus = current.rows[0]?.review_status;
        const isOpen =
          currentStatus === "pending_review" ||
          (currentStatus === "approved" && parsed.review_status === "resolved");
        if (currentStatus && !isOpen) {
          throw Object.assign(new Error(`This refund review is already ${currentStatus}.`), {
            httpStatus: 409,
            code: "ALREADY_RESOLVED",
          });
        }

        const res = await client.query<RefundReview & { buyer_id: number }>(
          `
          UPDATE public.refund_reviews rr
          SET review_status = $2,
              reviewer_id = $3,
              resolution_note = $4
          FROM public.orders o
          WHERE rr.id = $1 AND o.id = rr.order_id
          RETURNING rr.*, o.buyer_id
          `,
          [reviewId, parsed.review_status, authRes.auth.user.id, parsed.resolution_note]
        );
        const row = res.rows[0];
        if (!row) {
          throw Object.assign(new Error("Refund review record not found."), { httpStatus: 404 });
        }

        await client.query(
          `
          INSERT INTO public.order_events (
            order_id, actor_id, actor_type, from_status, to_status, event_type, note
          )
          SELECT o.id, $2, 'admin', o.order_status, o.order_status, 'refund_review_resolved', $3
          FROM public.orders o
          WHERE o.id = $1
          `,
          [
            row.order_id,
            authRes.auth.user.id,
            `Refund Review #${row.id} marked ${parsed.review_status}: ${parsed.resolution_note} (Zero unit restock per SRS D3 / FR-LIST-08).`,
          ]
        );

        await client.query(
          `
          INSERT INTO public.notifications (user_id, order_id, title, body, kind)
          VALUES ($1, $2, 'Refund Review Updated', $3, 'info')
          `,
          [
            row.buyer_id,
            row.order_id,
            `Refund Review #${row.id} for Order #${row.order_id} was marked ${parsed.review_status}. Note: ${parsed.resolution_note}`,
          ]
        );

        return row;
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ refundReview: resolved });
  } catch (err) {
    return handleApiError(err);
  }
}
