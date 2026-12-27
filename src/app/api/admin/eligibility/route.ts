import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { hydratePublicListings } from "@/lib/listings-query";
import type {
  AdminEligibilityQueueItem,
  EligibilityDecisionSummary,
  PrivateEvidenceItem,
} from "@/lib/types";

/**
 * GET /api/admin/eligibility
 * Returns Entitlement Eligibility Review Desk queue (Event & Intercity Bus tickets)
 * with canonical duplicate detection (FR-EVENT-03 / FR-BUS-02), policy warnings, and private evidence list.
 */
export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const statusParam = req.nextUrl.searchParams.get("status")?.trim() || "pending_review";
    const allowedStatuses = ["pending_review", "rejected", "published", "all"];
    const effectiveStatus = allowedStatuses.includes(statusParam)
      ? statusParam
      : "pending_review";

    const statusSql =
      effectiveStatus === "all"
        ? `l.category IN ('event_ticket', 'bus_ticket')`
        : `l.category IN ('event_ticket', 'bus_ticket') AND l.listing_status = $1`;

    const idRes = await query<{ id: number }>(
      `
      SELECT l.id
      FROM public.listings l
      WHERE ${statusSql}
      ORDER BY (l.listing_status = 'pending_review') DESC, l.created_at DESC
      LIMIT 60
      `,
      effectiveStatus === "all" ? [] : [effectiveStatus]
    );

    const listingIds = idRes.rows.map((r) => r.id);
    const nowRes = await query<{ now: string }>("SELECT NOW()::TEXT AS now");
    const serverNow = nowRes.rows[0]?.now ?? new Date().toISOString();

    if (listingIds.length === 0) {
      return NextResponse.json({ items: [], serverNow });
    }

    const [listings, evidenceRes, hashesRes, decisionsRes] = await Promise.all([
      hydratePublicListings(listingIds, {
        currentUserId: authRes.auth.user.id,
        includeDraftDetails: true,
        nowMs: new Date(serverNow).getTime(),
      }),
      query<PrivateEvidenceItem>(
        `
        SELECT id, sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note, created_at
        FROM public.private_evidence
        WHERE listing_id = ANY($1::BIGINT[])
        ORDER BY created_at DESC
        `,
        [listingIds]
      ),
      // Admin-only canonical hash lookup to compute duplicate conflict warning
      query<{
        id: number;
        listing_id: number;
        issuer_slug: string | null;
        canonical_ref_hash: string | null;
        matching_unit_ids: number[];
      }>(
        `
        SELECT
          su.id, su.listing_id, su.issuer_slug, su.canonical_ref_hash,
          COALESCE(
            ARRAY(
              SELECT other.id
              FROM public.sale_units other
              WHERE other.id <> su.id
                AND su.issuer_slug IS NOT NULL
                AND su.canonical_ref_hash IS NOT NULL
                AND other.issuer_slug = su.issuer_slug
                AND other.canonical_ref_hash = su.canonical_ref_hash
                AND other.unit_status IN ('available', 'held', 'sold')
            ),
            '{}'::BIGINT[]
          ) AS matching_unit_ids
        FROM public.sale_units su
        WHERE su.listing_id = ANY($1::BIGINT[])
        `,
        [listingIds]
      ),
      query<EligibilityDecisionSummary & { listing_id: number }>(
        `
        SELECT ed.listing_id, ed.id, ed.decision, ed.issuer_source, ed.observed_status,
               ed.permitted_handover_method, ed.eligibility_expires_at, ed.reason, ed.decided_at,
               u.full_name AS reviewer_name
        FROM public.eligibility_decisions ed
        JOIN public.users u ON u.id = ed.reviewer_id
        WHERE ed.listing_id = ANY($1::BIGINT[])
        ORDER BY ed.decided_at DESC
        `,
        [listingIds]
      ),
    ]);

    const evidenceByListing = new Map<number, PrivateEvidenceItem[]>();
    for (const ev of evidenceRes.rows) {
      const arr = evidenceByListing.get(ev.listing_id) ?? [];
      arr.push(ev);
      evidenceByListing.set(ev.listing_id, arr);
    }

    const hashByListing = new Map(hashesRes.rows.map((h) => [h.listing_id, h]));

    const decByListing = new Map<number, EligibilityDecisionSummary[]>();
    for (const d of decisionsRes.rows) {
      const { listing_id, ...rest } = d;
      const arr = decByListing.get(listing_id) ?? [];
      arr.push(rest);
      decByListing.set(listing_id, arr);
    }

    const items: AdminEligibilityQueueItem[] = listings
      .filter((l) => l.sale_units && l.sale_units.length > 0)
      .map((listing) => {
        const saleUnit = listing.sale_units![0];
        const hashInfo = hashByListing.get(listing.id);
        const matchingIds = (hashInfo?.matching_unit_ids ?? []).map(Number);
        const hasDuplicate = matchingIds.length > 0;

        const policyFlags: string[] = [];
        const combinedText = `${listing.title} ${listing.description ?? ""} ${
          listing.event_details?.event_name ?? ""
        } ${listing.event_details?.permitted_handover_method ?? ""} ${
          listing.bus_details?.permitted_handover_method ?? ""
        }`.toLowerCase();

        if (
          combinedText.includes("non-transferable") ||
          combinedText.includes("prohibited") ||
          combinedText.includes("no transfer")
        ) {
          policyFlags.push("PROHIBITED_TRANSFER_POLICY");
        }
        if (combinedText.includes("unknown")) {
          policyFlags.push("UNKNOWN_ISSUER_POLICY");
        }
        if (hasDuplicate) {
          policyFlags.push("CANONICAL_REF_DUPLICATE");
        }
        if (new Date(listing.sales_cutoff_at).getTime() <= Date.now()) {
          policyFlags.push("CUTOFF_EXPIRED");
        }

        return {
          listing,
          sale_unit: saleUnit,
          evidence: evidenceByListing.get(listing.id) ?? [],
          duplicate_warning: {
            has_duplicate: hasDuplicate,
            matching_unit_ids: matchingIds,
            issuer_slug: hashInfo?.issuer_slug ?? null,
            reason: hasDuplicate
              ? `Canonical issuer reference matches existing active/sold unit(s): #${matchingIds.join(", #")} (FR-EVENT-03 / FR-BUS-02).`
              : null,
          },
          policy_flags: policyFlags,
          previous_decisions: decByListing.get(listing.id) ?? [],
        };
      });

    return NextResponse.json({ items, serverNow });
  } catch (err) {
    return handleApiError(err);
  }
}
