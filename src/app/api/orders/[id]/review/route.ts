import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { uploadPublicMedia } from "@/lib/storage";
import type { Review } from "@/lib/types";
import { reviewOrderSchema } from "@/lib/validators";

/**
 * POST /api/orders/[id]/review
 * FR-REVIEW-01: At most one verified buyer review per Fulfilled order exclusively from its purchasing buyer.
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
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      rawBody = {
        rating: fd.get("rating"),
        review_text: fd.get("review_text") || undefined,
      };
      const file = fd.get("review_image");
      if (file instanceof File && file.size > 0) {
        const up = await uploadPublicMedia({
          buffer: Buffer.from(await file.arrayBuffer()),
          fileName: file.name,
          mimeType: file.type,
          folder: "reviews",
        });
        rawBody.review_image_url = up.publicUrl;
      }
    } else {
      rawBody = (await req.json()) as Record<string, unknown>;
    }

    const parsed = reviewOrderSchema.parse(rawBody);

    const review = await withTransaction(
      async (client) => {
        const ordRes = await client.query<{
          id: number;
          buyer_id: number;
          seller_id: number;
          order_status: string;
        }>(
          `
          SELECT o.id, o.buyer_id, l.seller_id, o.order_status
          FROM public.orders o
          JOIN public.listings l ON l.id = o.listing_id
          WHERE o.id = $1
          `,
          [orderId]
        );
        const order = ordRes.rows[0];
        if (!order) {
          throw Object.assign(new Error("Order not found."), { httpStatus: 404 });
        }
        if (order.buyer_id !== authRes.auth.user.id) {
          throw Object.assign(
            new Error("Only the purchasing buyer may review this order (FR-REVIEW-01)."),
            { httpStatus: 403 }
          );
        }
        if (order.order_status !== "fulfilled") {
          throw Object.assign(
            new Error("Verified reviews can only be submitted after order fulfilment (FR-REVIEW-01)."),
            { httpStatus: 409 }
          );
        }

        const ins = await client.query<Review>(
          `
          INSERT INTO public.reviews (
            order_id, buyer_id, seller_id, rating, review_text, review_image_url
          )
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING id, order_id, buyer_id, seller_id, rating, review_text, review_image_url, created_at
          `,
          [
            order.id,
            authRes.auth.user.id,
            order.seller_id,
            parsed.rating,
            parsed.review_text ?? null,
            parsed.review_image_url ?? null,
          ]
        );

        return {
          ...ins.rows[0],
          buyer_name: authRes.auth.user.full_name,
        };
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
