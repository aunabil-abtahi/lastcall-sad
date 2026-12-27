import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { getPrivateEvidenceSignedUrl } from "@/lib/storage";

/**
 * GET /api/admin/evidence/[evidenceId]
 * Strictly Administrator-Only Private Evidence Vault preview (NFR-PRIV-01).
 * Mints a short-lived signed URL from Supabase `private-evidence` bucket and returns
 * verified private ticket/PNR metadata strictly to authorized admins.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ evidenceId: string }> }
) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const { evidenceId: rawId } = await context.params;
    const evidenceId = parsePositiveIntId(rawId);
    if (!evidenceId) {
      return NextResponse.json({ error: "Invalid evidence ID." }, { status: 400 });
    }

    const res = await query<{
      id: number;
      sale_unit_id: number | null;
      listing_id: number;
      uploaded_by: number;
      uploader_name: string;
      evidence_type: string;
      storage_path: string;
      summary_note: string | null;
      created_at: string;
      issuer_slug: string | null;
      canonical_ref_hash: string | null;
      ticket_code_private: string | null;
      booking_pnr_private: string | null;
    }>(
      `
      SELECT
        pe.id, pe.sale_unit_id, pe.listing_id, pe.uploaded_by,
        u.full_name AS uploader_name, pe.evidence_type, pe.storage_path,
        pe.summary_note, pe.created_at,
        su.issuer_slug, su.canonical_ref_hash,
        etd.ticket_code_private, btd.booking_pnr_private
      FROM public.private_evidence pe
      JOIN public.users u ON u.id = pe.uploaded_by
      LEFT JOIN public.sale_units su ON su.id = pe.sale_unit_id
      LEFT JOIN public.event_ticket_details etd ON etd.sale_unit_id = pe.sale_unit_id
      LEFT JOIN public.bus_ticket_details btd ON btd.sale_unit_id = pe.sale_unit_id
      WHERE pe.id = $1
      LIMIT 1
      `,
      [evidenceId]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Private evidence record not found." }, { status: 404 });
    }

    const signed = await getPrivateEvidenceSignedUrl(row.storage_path, 180);

    return NextResponse.json({
      evidence: {
        id: row.id,
        sale_unit_id: row.sale_unit_id,
        listing_id: row.listing_id,
        uploaded_by: row.uploaded_by,
        uploader_name: row.uploader_name,
        evidence_type: row.evidence_type,
        storage_path: row.storage_path,
        summary_note: row.summary_note,
        created_at: row.created_at,
      },
      signedUrl: signed.signedUrl,
      expiresInSeconds: signed.expiresInSeconds,
      mode: signed.mode,
      note: signed.note,
      adminVerificationContext: {
        issuer_slug: row.issuer_slug,
        canonical_ref_hash_prefix: row.canonical_ref_hash
          ? `${row.canonical_ref_hash.slice(0, 16)}…`
          : null,
        private_reference: row.booking_pnr_private || row.ticket_code_private || null,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
