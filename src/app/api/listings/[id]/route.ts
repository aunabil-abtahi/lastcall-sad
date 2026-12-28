import { NextResponse, type NextRequest } from "next/server";
import { canUserSellCategory, getAuthContext, requireAuth } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { hydratePublicListings } from "@/lib/listings-query";
import type { ListingCategory, Review } from "@/lib/types";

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
    const nowRes = await query<{ now: string }>("SELECT NOW()::TEXT AS now");
    const serverNow = nowRes.rows[0]?.now ?? new Date().toISOString();

    const listings = await hydratePublicListings([listingId], {
      currentUserId: auth?.user.id ?? null,
      includeDraftDetails: true,
      nowMs: new Date(serverNow).getTime(),
    });
    const listing = listings[0];

    if (!listing) {
      return NextResponse.json({ error: "Listing not found." }, { status: 404 });
    }

    const isOwnerOrAdmin =
      auth?.user.role === "admin" || auth?.user.id === listing.seller_id;

    // Draft, Pending Review, and Rejected listings remain hidden from public visitors (FR-EVENT-01, FR-LIST-03)
    if (
      !isOwnerOrAdmin &&
      ["draft", "pending_review", "rejected"].includes(listing.listing_status)
    ) {
      return NextResponse.json(
        { error: "This listing is not publicly available." },
        { status: 404 }
      );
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const listingId = parsePositiveIntId(rawId);
    if (!listingId) {
      return NextResponse.json({ error: "Invalid listing ID." }, { status: 400 });
    }

    const body = (await req.json()) as {
      title?: string;
      description?: string;
      listing_status?: string;
    };

    const existing = await query<{
      id: number;
      seller_id: number;
      category: ListingCategory;
      listing_status: string;
      sales_cutoff_at: string;
      now_ts: string;
    }>(
      `
      SELECT id, seller_id, category, listing_status, sales_cutoff_at, NOW()::TEXT AS now_ts
      FROM public.listings
      WHERE id = $1
      `,
      [listingId]
    );

    const row = existing.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Listing not found." }, { status: 404 });
    }
    if (row.seller_id !== authRes.auth.user.id && authRes.auth.user.role !== "admin") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    // Strictly enforce draft-only category invariant (FR-LIST-03)
    if (
      ["train_ticket", "coupon", "voucher"].includes(row.category) &&
      body.listing_status &&
      body.listing_status !== "draft"
    ) {
      return NextResponse.json(
        {
          error:
            row.category === "train_ticket"
              ? "Train tickets cannot be published live due to Bangladesh Railway NID rules (FR-LIST-03)."
              : "Coupons and vouchers are strictly Draft-Only in LastCall v0.2 (FR-LIST-03).",
          code: "DRAFT_ONLY_CATEGORY",
        },
        { status: 400 }
      );
    }

    // Prevent reverting submitted/published/withdrawn listings back to draft (prevents orphan holds/units)
    if (
      body.listing_status === "draft" &&
      ["published", "pending_review", "withdrawn"].includes(row.listing_status)
    ) {
      return NextResponse.json(
        {
          error:
            "Submitted or published listings cannot be reverted to draft; withdraw the listing instead.",
          code: "INVALID_STATUS_TRANSITION",
        },
        { status: 409 }
      );
    }

    // Prevent republishing expired listings or bypassing moderation/withdrawal via PATCH
    if (
      body.listing_status === "published" &&
      (row.listing_status === "expired" ||
        (["withdrawn", "rejected"].includes(row.listing_status) &&
          authRes.auth.user.role !== "admin"))
    ) {
      return NextResponse.json(
        {
          error:
            "Withdrawn, rejected, or expired listings cannot be republished.",
          code: "INVALID_STATUS_TRANSITION",
        },
        { status: 409 }
      );
    }

    // Sellers cannot directly publish event/bus tickets bypassing Admin Eligibility Review (FR-VERIFY-02)
    if (
      ["event_ticket", "bus_ticket"].includes(row.category) &&
      body.listing_status === "published" &&
      authRes.auth.user.role !== "admin"
    ) {
      return NextResponse.json(
        {
          error:
            "Event and Intercity Bus tickets require Admin Eligibility Review Desk approval before publication (FR-VERIFY-02).",
          code: "REQUIRES_ADMIN_REVIEW",
        },
        { status: 403 }
      );
    }

    // Enforce food commercial-seller permission (FR-FOOD-01) & future cutoff (FR-LIST-06) when publishing
    if (body.listing_status === "published") {
      if (!canUserSellCategory(authRes.auth.user, row.category)) {
        return NextResponse.json(
          {
            error:
              row.category === "food"
                ? "Only verified Commercial Food Business sellers may publish surplus food listings (FR-FOOD-01)."
                : "Seller is not authorized to publish this category.",
            code: "FORBIDDEN_CATEGORY",
          },
          { status: 403 }
        );
      }
      if (new Date(row.sales_cutoff_at).getTime() <= new Date(row.now_ts).getTime()) {
        return NextResponse.json(
          {
            error: "Cannot publish a listing whose sales cutoff is in the past (FR-LIST-06).",
            code: "CUTOFF_EXPIRED",
          },
          { status: 400 }
        );
      }
    }

    await withTransaction(
      async (client) => {
        const updates: string[] = [];
        const vals: unknown[] = [];

        if (typeof body.title === "string" && body.title.trim().length >= 3) {
          vals.push(body.title.trim());
          updates.push(`title = $${vals.length}`);
        }
        if (typeof body.description === "string") {
          vals.push(body.description.trim());
          updates.push(`description = $${vals.length}`);
        }
        if (
          body.listing_status &&
          ["draft", "published", "withdrawn"].includes(body.listing_status)
        ) {
          vals.push(body.listing_status);
          updates.push(`listing_status = $${vals.length}`);
        }

        if (updates.length > 0) {
          vals.push(listingId);
          await client.query(
            `UPDATE public.listings SET ${updates.join(", ")} WHERE id = $${vals.length}`,
            vals
          );
        }

        if (body.listing_status === "published" && row.category === "food") {
          await client.query(
            `UPDATE public.sale_units SET unit_status = 'available' WHERE listing_id = $1 AND unit_status = 'unavailable' AND sold_order_id IS NULL`,
            [listingId]
          );
        }

        // Mirror DELETE withdrawal semantics (FR-ADMIN-02 / FR-ADMIN-03 / FR-LIST-08)
        if (body.listing_status === "withdrawn") {
          const heldOrders = await client.query<{ id: number }>(
            `
            UPDATE public.orders
            SET order_status = 'voided'
            WHERE listing_id = $1 AND order_status = 'held'
            RETURNING id
            `,
            [listingId]
          );

          await client.query(
            `
            UPDATE public.sale_units
            SET unit_status = 'unavailable', active_hold_order_id = NULL
            WHERE listing_id = $1 AND unit_status IN ('available', 'held')
            `,
            [listingId]
          );

          for (const ho of heldOrders.rows) {
            await client.query(
              `
              INSERT INTO public.order_events (
                order_id, actor_id, actor_type, from_status, to_status, event_type, note
              )
              VALUES ($1, $2, $3, 'held', 'voided', 'listing_withdrawn', 'Unpaid hold voided because the listing was withdrawn.')
              `,
              [
                ho.id,
                authRes.auth.user.id,
                authRes.auth.user.role === "admin" ? "admin" : "seller",
              ]
            );
          }
        }
      },
      { actorId: authRes.auth.user.id }
    );

    const refreshed = await hydratePublicListings([listingId], {
      currentUserId: authRes.auth.user.id,
      includeDraftDetails: true,
    });
    return NextResponse.json({ listing: refreshed[0] });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * DELETE /api/listings/[id]
 * Withdraws unsold units (`unavailable`), marks listing `withdrawn`, and voids active unpaid holds (FR-ADMIN-02/03).
 * Preserves all historical paid/fulfilled orders and sold units (FR-LIST-08).
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const listingId = parsePositiveIntId(rawId);
    if (!listingId) {
      return NextResponse.json({ error: "Invalid listing ID." }, { status: 400 });
    }

    const existing = await query<{ id: number; seller_id: number }>(
      `SELECT id, seller_id FROM public.listings WHERE id = $1`,
      [listingId]
    );
    const row = existing.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Listing not found." }, { status: 404 });
    }
    if (row.seller_id !== authRes.auth.user.id && authRes.auth.user.role !== "admin") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    await withTransaction(
      async (client) => {
        await client.query(
          `UPDATE public.listings SET listing_status = 'withdrawn' WHERE id = $1`,
          [listingId]
        );

        // Void unpaid held orders attached to this listing (FR-ADMIN-03)
        const heldOrders = await client.query<{ id: number; buyer_id: number }>(
          `
          UPDATE public.orders
          SET order_status = 'voided'
          WHERE listing_id = $1 AND order_status = 'held'
          RETURNING id, buyer_id
          `,
          [listingId]
        );

        // Mark all unsold units unavailable (never touching sold units — FR-LIST-08)
        await client.query(
          `
          UPDATE public.sale_units
          SET unit_status = 'unavailable', active_hold_order_id = NULL
          WHERE listing_id = $1 AND unit_status IN ('available', 'held')
          `,
          [listingId]
        );

        for (const ho of heldOrders.rows) {
          await client.query(
            `
            INSERT INTO public.order_events (
              order_id, actor_id, actor_type, from_status, to_status, event_type, note
            )
            VALUES ($1, $2, $3, 'held', 'voided', 'listing_withdrawn', 'Unpaid hold voided because the listing was withdrawn.')
            `,
            [
              ho.id,
              authRes.auth.user.id,
              authRes.auth.user.role === "admin" ? "admin" : "seller",
            ]
          );
        }
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ ok: true, listing_status: "withdrawn" });
  } catch (err) {
    return handleApiError(err);
  }
}
