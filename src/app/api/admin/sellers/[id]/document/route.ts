import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { getPrivateEvidenceSignedUrl } from "@/lib/storage";

/**
 * GET /api/admin/sellers/[id]/document
 * Admin-only short-lived link to a seller's KYC document. `id` is the seller profile id.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const profileId = parsePositiveIntId(rawId);
    if (!profileId) {
      return NextResponse.json({ error: "Invalid seller profile ID." }, { status: 400 });
    }

    const res = await query<{ verification_document_path: string | null }>(
      `SELECT verification_document_path FROM public.seller_profiles WHERE id = $1`,
      [profileId]
    );
    if (!res.rows[0]) {
      return NextResponse.json({ error: "Seller profile not found." }, { status: 404 });
    }
    const documentPath = res.rows[0].verification_document_path;
    if (!documentPath) {
      return NextResponse.json({ error: "This seller did not upload a document." }, { status: 404 });
    }

    const signed = await getPrivateEvidenceSignedUrl(documentPath, 180);
    if (!signed.signedUrl) {
      return NextResponse.json(
        { error: "No file is stored for this record. Sample sellers do not have real documents." },
        { status: 404 }
      );
    }
    return NextResponse.json({
      signedUrl: signed.signedUrl,
      expiresInSeconds: signed.expiresInSeconds,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
