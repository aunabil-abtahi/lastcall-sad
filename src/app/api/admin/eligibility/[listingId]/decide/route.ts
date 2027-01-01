import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { hydratePublicListings } from "@/lib/listings-query";
import { eligibilityDecisionSchema } from "@/lib/validators";

/**
 * POST /api/admin/eligibility/[listingId]/decide
 * Admin Eligibility Review Desk approval or reasoned rejection (FR-VERIFY-01..03, FR-BUS-02, FR-TRANS-03).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ listingId: string }> }
) {
  try {
    const authRes = await requireAdmin(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { listingId: rawId } = await context.params;
    const listingId = parsePositiveIntId(rawId);
    if (!listingId) {
      return NextResponse.json({ error: "Invalid listing ID." }, { status: 400 });
    }

    const body = await req.json();
    const parsed = eligibilityDecisionSchema.parse(body);

    const decisionRecord = await withTransaction(
      async (client) => {
        const lstRes = await client.query<{
          id: number;
          seller_id: number;
          category: string;
          title: string;
          sales_cutoff_at: string;
          listing_status: string;
          now_ts: string;
        }>(
          `
          SELECT id, seller_id, category, title, sales_cutoff_at, listing_status, NOW()::TEXT AS now_ts
          FROM public.listings
          WHERE id = $1
          FOR UPDATE
          `,
          [listingId]
        );
        const listing = lstRes.rows[0];
        if (!listing) {
          throw Object.assign(new Error("Listing not found."), { httpStatus: 404 });
        }

        if (listing.listing_status !== "pending_review") {
          throw Object.assign(
            new Error(
              `This listing is ${listing.listing_status.replace("_", " ")}, so there is nothing to review. To take a live ticket off sale, withdraw the listing.`
            ),
            { httpStatus: 409, code: "NOT_PENDING_REVIEW" }
          );
        }

        // FR-LIST-03 & FR-TRANS-03: Block approval for non-live categories (Train NID, Coupon, Voucher)
        if (
          parsed.decision === "approved" &&
          listing.category !== "event_ticket" &&
          listing.category !== "bus_ticket"
        ) {
          throw Object.assign(
            new Error(
              `Category '${listing.category}' cannot be approved for live publication (FR-LIST-03 / FR-TRANS-03).`
            ),
            { httpStatus: 400 }
          );
        }

        const unitRes = await client.query<{
          id: number;
          unit_status: string;
          fulfilment_deadline_at: string;
          issuer_slug: string | null;
          canonical_ref_hash: string | null;
        }>(
          `
          SELECT id, unit_status, fulfilment_deadline_at, issuer_slug, canonical_ref_hash
          FROM public.sale_units
          WHERE listing_id = $1
          ORDER BY id ASC
          LIMIT 1
          FOR UPDATE
          `,
          [listing.id]
        );
        const unit = unitRes.rows[0];
        if (!unit) {
          throw Object.assign(new Error("Listing has no sale_unit to review."), {
            httpStatus: 400,
          });
        }

        if (parsed.decision === "approved") {
          const nowMs = new Date(listing.now_ts).getTime();
          if (new Date(listing.sales_cutoff_at).getTime() <= nowMs) {
            throw Object.assign(
              new Error("Cannot approve listing whose sales cutoff has already passed (FR-LIST-06)."),
              { httpStatus: 409 }
            );
          }

          // FR-VERIFY-01 / FR-TRANS-03: Refuse approval if observed status declares prohibited or unknown transfer
          const obsLower = parsed.observed_status.toLowerCase();
          if (
            obsLower.includes("prohibited") ||
            obsLower.includes("not allowed") ||
            obsLower.includes("does not match") ||
            obsLower.includes("non-transferable") ||
            obsLower.includes("unknown") ||
            obsLower.includes("duplicate") ||
            obsLower.includes("expired") ||
            obsLower.includes("mismatch")
          ) {
            throw Object.assign(
              new Error(
                "Cannot approve a ticket whose observed status is prohibited, unknown, duplicate, expired or mismatched (FR-VERIFY-01 / FR-TRANS-03)."
              ),
              { httpStatus: 400 }
            );
          }

          // FR-EVENT-03 / FR-BUS-02: Enforce canonical duplicate protection before publication
          if (unit.issuer_slug && unit.canonical_ref_hash) {
            const dupRes = await client.query<{ id: number }>(
              `
              SELECT id FROM public.sale_units
              WHERE id <> $1
                AND issuer_slug = $2
                AND canonical_ref_hash = $3
                AND unit_status IN ('available', 'held', 'sold')
              LIMIT 1
              `,
              [unit.id, unit.issuer_slug, unit.canonical_ref_hash]
            );
            if (dupRes.rows.length > 0) {
              throw Object.assign(
                new Error(
                  `Cannot publish: canonical ticket/PNR reference duplicates existing active/sold unit #${dupRes.rows[0].id} (FR-EVENT-03 / FR-BUS-02).`
                ),
                { httpStatus: 409 }
              );
            }
          }
        }

        // FR-VERIFY-03: Persist attributable eligibility decision
        const decIns = await client.query(
          `
          INSERT INTO public.eligibility_decisions (
            sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
            observed_status, permitted_handover_method, eligibility_expires_at, reason
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING *
          `,
          [
            unit.id,
            listing.id,
            authRes.auth.user.id,
            parsed.decision,
            parsed.issuer_source,
            parsed.observed_status,
            parsed.permitted_handover_method ?? null,
            parsed.eligibility_expires_at ?? unit.fulfilment_deadline_at,
            parsed.reason,
          ]
        );

        if (parsed.decision === "approved") {
          await client.query(
            `UPDATE public.listings SET listing_status = 'published' WHERE id = $1`,
            [listing.id]
          );
          await client.query(
            `
            UPDATE public.sale_units
            SET unit_status = 'available',
                eligibility_expires_at = COALESCE($2::TIMESTAMPTZ, eligibility_expires_at)
            WHERE id = $1
            `,
            [unit.id, parsed.eligibility_expires_at ?? null]
          );

          if (parsed.permitted_handover_method) {
            if (listing.category === "event_ticket") {
              await client.query(
                `UPDATE public.event_ticket_details SET permitted_handover_method = $2 WHERE sale_unit_id = $1`,
                [unit.id, parsed.permitted_handover_method]
              );
            } else if (listing.category === "bus_ticket") {
              await client.query(
                `UPDATE public.bus_ticket_details SET permitted_handover_method = $2 WHERE sale_unit_id = $1`,
                [unit.id, parsed.permitted_handover_method]
              );
            }
          }

          // Seed initial seller provenance entry if not yet recorded
          const histCheck = await client.query<{ id: number }>(
            `SELECT id FROM public.ticket_ownership_history WHERE sale_unit_id = $1 LIMIT 1`,
            [unit.id]
          );
          if (histCheck.rows.length === 0) {
            await client.query(
              `
              INSERT INTO public.ticket_ownership_history (
                sale_unit_id, from_user_id, to_user_id, order_id, transfer_method
              )
              VALUES ($1, NULL, $2, NULL, 'Verified Seller Issuance')
              `,
              [unit.id, listing.seller_id]
            );
          }

          await client.query(
            `
            INSERT INTO public.notifications (user_id, order_id, title, body, kind)
            VALUES ($1, NULL, $2, $3, 'success')
            `,
            [
              listing.seller_id,
              `Entitlement Approved — ${listing.title}`,
              `Your listing passed Admin Eligibility Review and is now published live on LastCall.`,
            ]
          );
        } else {
          await client.query(
            `UPDATE public.listings SET listing_status = 'rejected' WHERE id = $1`,
            [listing.id]
          );
          await client.query(
            `UPDATE public.sale_units SET unit_status = 'unavailable' WHERE id = $1 AND unit_status <> 'sold'`,
            [unit.id]
          );
          await client.query(
            `
            INSERT INTO public.notifications (user_id, order_id, title, body, kind)
            VALUES ($1, NULL, $2, $3, 'warning')
            `,
            [
              listing.seller_id,
              `Eligibility Review Rejected — ${listing.title}`,
              `Decision reason: ${parsed.reason}`,
            ]
          );
        }

        return decIns.rows[0];
      },
      { actorId: authRes.auth.user.id }
    );

    const hydrated = await hydratePublicListings([listingId], {
      currentUserId: authRes.auth.user.id,
      fullAccess: true,
    });

    return NextResponse.json({ decision: decisionRecord, listing: hydrated[0] });
  } catch (err) {
    return handleApiError(err);
  }
}
