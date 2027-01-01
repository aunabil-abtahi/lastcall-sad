import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { assertResellerActivationAllowed } from "@/lib/reseller-access";
import { uploadPrivateEvidence } from "@/lib/storage";
import type { SellerProfile } from "@/lib/types";
import { sellerApplySchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const res = await query<SellerProfile>(
      `SELECT * FROM public.seller_profiles WHERE user_id = $1 LIMIT 1`,
      [authRes.auth.user.id]
    );
    return NextResponse.json({
      profile: res.rows[0] ?? null,
      can_sell_individual: authRes.auth.user.can_sell_individual,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/seller/apply
 * FR-USER-02 (individual reseller self-activation) & FR-SELLER-01..03 (Commercial Seller KYC).
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    let rawBody: Record<string, unknown> = {};
    let docFile: File | null = null;
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      rawBody = {
        seller_type: fd.get("seller_type"),
        business_name: fd.get("business_name"),
      };
      const uploaded = fd.get("verification_document");
      if (uploaded instanceof File && uploaded.size > 0) docFile = uploaded;
    } else {
      rawBody = (await req.json()) as Record<string, unknown>;
    }

    const parsed = sellerApplySchema.parse(rawBody);

    const uploadedDoc = docFile
      ? await uploadPrivateEvidence({
          buffer: Buffer.from(await docFile.arrayBuffer()),
          fileName: docFile.name,
          mimeType: docFile.type,
          folder: "kyc",
        })
      : null;

    const profile = await withTransaction(
      async (client) => {
        if (parsed.seller_type === "individual_ticket_seller") {
          const existing = await assertResellerActivationAllowed(client, authRes.auth.user.id);
          // FR-USER-02: Registered buyer may self-activate individual ticket/bus reseller access immediately
          await client.query(
            `UPDATE public.users SET can_sell_individual = TRUE WHERE id = $1`,
            [authRes.auth.user.id]
          );
          // A verified business keeps its profile; it only gains the reseller access
          if (existing && existing.seller_type !== "individual_ticket_seller") return existing;
        } else {
          const approved = await client.query(
            `
            SELECT 1 FROM public.seller_profiles
            WHERE user_id = $1
              AND verification_status = 'approved'
              AND seller_type <> 'individual_ticket_seller'
            `,
            [authRes.auth.user.id]
          );
          if (approved.rows.length > 0) {
            throw Object.assign(
              new Error(
                "Your business is already verified. Contact an administrator to change its details."
              ),
              { httpStatus: 409, code: "ALREADY_VERIFIED" }
            );
          }
        }

        const initialStatus =
          parsed.seller_type === "individual_ticket_seller" ? "approved" : "pending";

        const res = await client.query<SellerProfile>(
          `
          INSERT INTO public.seller_profiles (
            user_id, seller_type, business_name, verification_document_path,
            verification_status, rejection_reason
          )
          VALUES ($1, $2, $3, $4, $5, NULL)
          ON CONFLICT (user_id) DO UPDATE
            SET seller_type = EXCLUDED.seller_type,
                business_name = EXCLUDED.business_name,
                verification_document_path = COALESCE(
                  EXCLUDED.verification_document_path,
                  seller_profiles.verification_document_path
                ),
                verification_status = EXCLUDED.verification_status,
                rejection_reason = NULL,
                updated_at = NOW()
          RETURNING *
          `,
          [
            authRes.auth.user.id,
            parsed.seller_type,
            parsed.business_name,
            uploadedDoc?.storagePath ?? null,
            initialStatus,
          ]
        );

        return res.rows[0];
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ profile }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
