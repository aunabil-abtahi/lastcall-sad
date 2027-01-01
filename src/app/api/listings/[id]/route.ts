import { NextResponse, type NextRequest } from "next/server";
import { canUserSellCategory, getAuthContext, requireAuth } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { hydratePublicListings } from "@/lib/listings-query";
import { withdrawListingInClient } from "@/lib/listing-lifecycle";
import { runOpportunisticMaintenanceSweep } from "@/lib/maintenance";
import type { ListingCategory, ListingStatus, Review, User } from "@/lib/types";
import { updateListingSchema } from "@/lib/validators";

function reject(httpStatus: number, message: string, code?: string): never {
  throw Object.assign(new Error(message), { httpStatus, code });
}

function withdrawnBy(user: User) {
  return {
    actorId: user.id,
    actorType: user.role === "admin" ? ("admin" as const) : ("seller" as const),
    eventType: "listing_withdrawn",
    note: "Unpaid hold voided because the listing was withdrawn.",
  };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const listingId = parsePositiveIntId(rawId);
    if (!listingId) {
      return NextResponse.json({ error: "Invalid listing ID." }, { status: 400 });
    }

    const auth = await getAuthContext(req);
    await runOpportunisticMaintenanceSweep();
    const nowRes = await query<{ now: string }>("SELECT NOW()::TEXT AS now");
    const serverNow = nowRes.rows[0]?.now ?? new Date().toISOString();

    const listings = await hydratePublicListings([listingId], {
      currentUserId: auth?.user.id ?? null,
      fullAccess: auth?.user.role === "admin",
      nowMs: new Date(serverNow).getTime(),
    });
    const listing = listings[0];

    if (!listing) {
      return NextResponse.json({ error: "Listing not found." }, { status: 404 });
    }

    const isOwnerOrAdmin =
      auth?.user.role === "admin" || auth?.user.id === listing.seller_id;

    // Draft, pending, rejected and withdrawn listings, and listings of suspended sellers, stay
    // hidden (FR-EVENT-01, FR-LIST-03). Buyers keep access to what they ordered.
    if (!isOwnerOrAdmin) {
      const accessRes = await query<{ seller_active: boolean; has_order: boolean }>(
        `
        SELECT
          EXISTS (
            SELECT 1 FROM public.users WHERE id = $1 AND account_status = 'active'
          ) AS seller_active,
          EXISTS (
            SELECT 1 FROM public.orders WHERE listing_id = $2 AND buyer_id = $3::BIGINT
          ) AS has_order
        `,
        [listing.seller_id, listing.id, auth?.user.id ?? null]
      );
      const access = accessRes.rows[0];
      const isPublic =
        ["published", "expired"].includes(listing.listing_status) && access?.seller_active;
      if (!isPublic && !access?.has_order) {
        return NextResponse.json(
          { error: "This listing is not publicly available." },
          { status: 404 }
        );
      }
      if (!access?.seller_active) listing.available_units = 0;
    }

    // Load verified buyer reviews for this seller / listing via view_listing_reviews (FR-REVIEW-01)
    const revRes = await query<Review>(
      `
      SELECT review_id AS id, order_id, listing_id, listing_title, listing_category,
             buyer_id, buyer_name, buyer_avatar_url, seller_id, seller_display_name,
             rating, review_text, review_image_url, created_at
      FROM public.view_listing_reviews
      WHERE listing_id = $1 OR seller_id = $2
      ORDER BY (listing_id = $1) DESC, created_at DESC
      LIMIT 15
      `,
      [listing.id, listing.seller_id]
    );

    listing.reviews = revRes.rows;

    return NextResponse.json({ listing, serverNow });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * PATCH /api/listings/[id]
 * Edits text, publishes a food draft, or withdraws a listing. Tickets go live only through the
 * eligibility review, never through this route (FR-VERIFY-02).
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;
    const { user } = authRes.auth;
    const isAdmin = user.role === "admin";

    const { id: rawId } = await context.params;
    const listingId = parsePositiveIntId(rawId);
    if (!listingId) {
      return NextResponse.json({ error: "Invalid listing ID." }, { status: 400 });
    }

    const body = updateListingSchema.parse(await req.json());

    await withTransaction(
      async (client) => {
        const existing = await client.query<{
          seller_id: number;
          category: ListingCategory;
          listing_status: ListingStatus;
          cutoff_passed: boolean;
        }>(
          `
          SELECT seller_id, category, listing_status, sales_cutoff_at <= NOW() AS cutoff_passed
          FROM public.listings
          WHERE id = $1
          FOR UPDATE
          `,
          [listingId]
        );
        const row = existing.rows[0];
        if (!row) reject(404, "Listing not found.");
        if (row.seller_id !== user.id && !isAdmin) reject(403, "Forbidden.");

        const nextStatus =
          body.listing_status === row.listing_status ? undefined : body.listing_status;
        const isTicket = row.category === "event_ticket" || row.category === "bus_ticket";

        if (nextStatus === "draft") {
          reject(
            409,
            "Submitted or published listings cannot be reverted to draft; withdraw the listing instead.",
            "INVALID_STATUS_TRANSITION"
          );
        }

        if (nextStatus === "published") {
          // Strictly enforce draft-only category invariant (FR-LIST-03)
          if (["train_ticket", "coupon", "voucher"].includes(row.category)) {
            reject(
              400,
              row.category === "train_ticket"
                ? "Train tickets cannot be published live due to Bangladesh Railway NID rules (FR-LIST-03)."
                : "Coupons and vouchers can only be saved as drafts (FR-LIST-03).",
              "DRAFT_ONLY_CATEGORY"
            );
          }
          if (isTicket) {
            reject(
              403,
              "Event and bus tickets go live only after an administrator approves them in the eligibility review (FR-VERIFY-02).",
              "REQUIRES_ADMIN_REVIEW"
            );
          }
          const adminRestore =
            isAdmin && ["withdrawn", "rejected"].includes(row.listing_status);
          if (row.listing_status !== "draft" && !adminRestore) {
            reject(
              409,
              "Withdrawn, rejected, or expired listings cannot be republished.",
              "INVALID_STATUS_TRANSITION"
            );
          }
          if (!canUserSellCategory(user, row.category)) {
            reject(
              403,
              "Only verified Commercial Food Business sellers may publish surplus food listings (FR-FOOD-01).",
              "FORBIDDEN_CATEGORY"
            );
          }
          if (row.cutoff_passed) {
            reject(
              400,
              "Cannot publish a listing whose sales cutoff is in the past (FR-LIST-06).",
              "CUTOFF_EXPIRED"
            );
          }
        }

        const editsText = body.title !== undefined || body.description !== undefined;
        // The reviewer approved this exact text, so it must not change afterwards
        if (editsText && isTicket && row.listing_status === "published") {
          reject(
            409,
            "An approved ticket cannot be edited. Withdraw it and submit a new listing for review.",
            "APPROVED_TICKET_LOCKED"
          );
        }

        if (editsText) {
          await client.query(
            `
            UPDATE public.listings
            SET title = COALESCE($2, title),
                description = CASE WHEN $3 THEN $4 ELSE description END
            WHERE id = $1
            `,
            [
              listingId,
              body.title ?? null,
              body.description !== undefined,
              body.description ?? null,
            ]
          );
        }

        if (nextStatus === "published") {
          await client.query(
            `UPDATE public.listings SET listing_status = 'published' WHERE id = $1`,
            [listingId]
          );
          await client.query(
            `UPDATE public.sale_units SET unit_status = 'available' WHERE listing_id = $1 AND unit_status = 'unavailable' AND sold_order_id IS NULL`,
            [listingId]
          );
        }

        if (nextStatus === "withdrawn") {
          await withdrawListingInClient(client, listingId, withdrawnBy(user));
        }
      },
      { actorId: user.id }
    );

    const refreshed = await hydratePublicListings([listingId], {
      currentUserId: user.id,
      fullAccess: isAdmin,
    });
    return NextResponse.json({ listing: refreshed[0] });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * DELETE /api/listings/[id]
 * Withdraws the listing and voids active unpaid holds (FR-ADMIN-02/03).
 * Preserves all historical paid/fulfilled orders and sold units (FR-LIST-08).
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;
    const { user } = authRes.auth;

    const { id: rawId } = await context.params;
    const listingId = parsePositiveIntId(rawId);
    if (!listingId) {
      return NextResponse.json({ error: "Invalid listing ID." }, { status: 400 });
    }

    await withTransaction(
      async (client) => {
        const existing = await client.query<{ seller_id: number }>(
          `SELECT seller_id FROM public.listings WHERE id = $1 FOR UPDATE`,
          [listingId]
        );
        const row = existing.rows[0];
        if (!row) reject(404, "Listing not found.");
        if (row.seller_id !== user.id && user.role !== "admin") reject(403, "Forbidden.");

        await withdrawListingInClient(client, listingId, withdrawnBy(user));
      },
      { actorId: user.id }
    );

    return NextResponse.json({ ok: true, listing_status: "withdrawn" });
  } catch (err) {
    return handleApiError(err);
  }
}
