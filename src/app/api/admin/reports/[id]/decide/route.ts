import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin, revokeAllUserSessions } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { adminReportDecisionSchema } from "@/lib/validators";

/**
 * POST /api/admin/reports/[id]/decide
 * Moderation triage implementing SRS D6 (FR-ADMIN-02, FR-ADMIN-03, FR-ADMIN-06):
 * - uphold_withdraw: withdraws unsold stock, voids unpaid holds, opens `open_blocking`
 *   exception_cases on Confirmed unfulfilled orders (blocking fulfilment without reversing payment),
 *   and logs audit-linked exception records on Fulfilled orders without erasing fulfilment history.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const reportId = parsePositiveIntId(rawId);
    if (!reportId) {
      return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
    }

    const body = await req.json();
    const parsed = adminReportDecisionSchema.parse(body);

    const outcome = await withTransaction(
      async (client) => {
        const repRes = await client.query<{
          id: number;
          reported_user_id: number | null;
          listing_id: number | null;
          post_id: number | null;
          report_status: string;
        }>(`SELECT id, reported_user_id, listing_id, post_id, report_status FROM public.reports WHERE id = $1 FOR UPDATE`, [
          reportId,
        ]);

        const rep = repRes.rows[0];
        if (!rep) {
          throw Object.assign(new Error("Report not found."), { httpStatus: 404 });
        }

        const nextStatus = parsed.action === "dismiss" ? "dismissed" : "resolved_upheld";

        const updRep = await client.query(
          `
          UPDATE public.reports
          SET report_status = $2,
              reviewed_by = $3,
              resolution_note = $4,
              reviewed_at = NOW()
          WHERE id = $1
          RETURNING *
          `,
          [rep.id, nextStatus, authRes.auth.user.id, parsed.resolution_note]
        );

        let voidedHolds = 0;
        let openedExceptions = 0;

        if (parsed.action === "uphold_withdraw" && rep.listing_id) {
          // FR-ADMIN-02: Withdraw listing & mark unsold units unavailable (never touching sold units)
          await client.query(
            `UPDATE public.listings SET listing_status = 'withdrawn' WHERE id = $1`,
            [rep.listing_id]
          );

          // FR-ADMIN-03: Void active unpaid holds
          const voided = await client.query<{ id: number; buyer_id: number }>(
            `
            UPDATE public.orders
            SET order_status = 'voided'
            WHERE listing_id = $1 AND order_status = 'held'
            RETURNING id, buyer_id
            `,
            [rep.listing_id]
          );
          voidedHolds = voided.rows.length;

          await client.query(
            `
            UPDATE public.sale_units
            SET unit_status = 'unavailable', active_hold_order_id = NULL
            WHERE listing_id = $1 AND unit_status IN ('available', 'held')
            `,
            [rep.listing_id]
          );

          for (const ho of voided.rows) {
            await client.query(
              `
              INSERT INTO public.order_events (
                order_id, actor_id, actor_type, from_status, to_status, event_type, note
              )
              VALUES ($1, $2, 'admin', 'held', 'voided', 'report_upheld_void', $3)
              `,
              [ho.id, authRes.auth.user.id, `Unpaid hold voided due to upheld Report #${rep.id}: ${parsed.resolution_note}`]
            );
          }

          // FR-ADMIN-06 / D6: Open blocking exception_cases for Confirmed orders; audit-link Fulfilled orders intact
          const paidOrders = await client.query<{
            id: number;
            buyer_id: number;
            order_status: string;
          }>(
            `
            SELECT id, buyer_id, order_status
            FROM public.orders
            WHERE listing_id = $1 AND order_status IN ('confirmed', 'fulfilled')
            `,
            [rep.listing_id]
          );

          for (const po of paidOrders.rows) {
            const isConfirmed = po.order_status === "confirmed";
            await client.query(
              `
              INSERT INTO public.exception_cases (
                order_id, report_id, opened_by, case_status, reason,
                resolution_note, resolved_by, resolved_at
              )
              VALUES (
                $1, $2, $3, $4, $5,
                $6, $7, $8
              )
              `,
              [
                po.id,
                rep.id,
                authRes.auth.user.id,
                isConfirmed ? "open_blocking" : "resolved_allow_fulfilment",
                `Upheld Report #${rep.id}: ${parsed.resolution_note}`,
                isConfirmed
                  ? null
                  : "Audit-linked after completed fulfilment; historical fulfilment preserved per SRS D6 / FR-ADMIN-06.",
                isConfirmed ? null : authRes.auth.user.id,
                isConfirmed ? null : new Date().toISOString(),
              ]
            );
            openedExceptions += 1;

            await client.query(
              `
              INSERT INTO public.order_events (
                order_id, actor_id, actor_type, from_status, to_status, event_type, note
              )
              VALUES ($1, $2, 'admin', $3, $3, $4, $5)
              `,
              [
                po.id,
                authRes.auth.user.id,
                po.order_status,
                isConfirmed ? "blocking_exception_opened" : "audit_exception_linked",
                isConfirmed
                  ? `Blocking Exception Case opened from upheld Report #${rep.id}; fulfilment halted pending admin review (SRS D6).`
                  : `Audit Exception Case linked from upheld Report #${rep.id}; completed fulfilment preserved (SRS D6).`,
              ]
            );

            if (isConfirmed) {
              await client.query(
                `
                INSERT INTO public.notifications (user_id, order_id, title, body, kind)
                VALUES ($1, $2, 'Order Fulfilment Paused for Review', $3, 'warning')
                `,
                [
                  po.buyer_id,
                  po.id,
                  `A blocking exception case was opened on Order #${po.id} following a listing review. Handover is paused until resolved.`,
                ]
              );
            }
          }
        } else if (parsed.action === "remove_post" && rep.post_id) {
          await client.query(`DELETE FROM public.community_posts WHERE id = $1`, [rep.post_id]);
        } else if (parsed.action === "suspend_user" && rep.reported_user_id) {
          await client.query(
            `UPDATE public.users SET account_status = 'suspended' WHERE id = $1 AND role <> 'admin'`,
            [rep.reported_user_id]
          );
          await revokeAllUserSessions(rep.reported_user_id, client);
        }

        return {
          report: updRep.rows[0],
          voidedHolds,
          openedExceptions,
        };
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json(outcome);
  } catch (err) {
    return handleApiError(err);
  }
}
