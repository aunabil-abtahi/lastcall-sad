import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { uploadPrivateEvidence } from "@/lib/storage";
import type { SellerProfile } from "@/lib/types";
import { sellerApplySchema, validateUploadFile } from "@/lib/validators";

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
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      rawBody = {
        seller_type: fd.get("seller_type"),
        business_name: fd.get("business_name"),
        verification_document_path: fd.get("verification_document_path") || undefined,
      };
      const docFile = fd.get("verification_document");
      if (docFile instanceof File && docFile.size > 0) {
        const up = await uploadPrivateEvidence({
          buffer: Buffer.from(await docFile.arrayBuffer()),
          fileName: docFile.name,
          mimeType: docFile.type,
          folder: "kyc",
        });
        rawBody.verification_document_path = up.storagePath;
      }
    } else {
      rawBody = (await req.json()) as Record<string, unknown>;
    }

    const parsed = sellerApplySchema.parse(rawBody);

    // Optional MIME/size validation when metadata supplied directly (FR-SELLER-03)
    if (parsed.document_mime_type && parsed.document_size_bytes !== undefined) {
      const check = validateUploadFile(
        parsed.document_mime_type,
        parsed.document_size_bytes,
        "private-evidence"
      );
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
    }

    const profile = await withTransaction(
      async (client) => {
        if (parsed.seller_type === "individual_ticket_seller") {
          // FR-USER-02: Registered buyer may self-activate individual ticket/bus reseller access immediately
          await client.query(
            `UPDATE public.users SET can_sell_individual = TRUE WHERE id = $1`,
            [authRes.auth.user.id]
          );
        }

        const docPath =
          parsed.verification_document_path?.trim() ||
          `kyc/user-${authRes.auth.user.id}-${parsed.seller_type}.pdf`;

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
                verification_document_path = EXCLUDED.verification_document_path,
                verification_status = EXCLUDED.verification_status,
                rejection_reason = NULL,
                updated_at = NOW()
          RETURNING *
          `,
          [
            authRes.auth.user.id,
            parsed.seller_type,
            parsed.business_name,
            docPath,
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
