import { NextResponse, type NextRequest } from "next/server";
import { canUserSellCategory, getAuthContext, requireAuth } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { hydratePublicListings } from "@/lib/listings-query";
import { validateDiscountRules } from "@/lib/pricing";
import { uploadPrivateEvidence, uploadPublicMedia } from "@/lib/storage";
import { createListingSchema, normalizeCanonicalRef } from "@/lib/validators";

/**
 * GET /api/listings
 * Public-safe catalogue discovery (FR-SEARCH-01..04, NFR-PRIV-01) OR seller's own submissions (`mine=true`).
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const mine = sp.get("mine") === "true";
    const category = sp.get("category")?.trim() || "";
    const q = sp.get("q")?.trim() || "";
    const city = sp.get("city")?.trim() || "";
    const area = sp.get("area")?.trim() || "";
    const foodCategory = sp.get("food_category")?.trim() || "";
    const minPrice = sp.get("min_price_minor") ? Number(sp.get("min_price_minor")) : null;
    const maxPrice = sp.get("max_price_minor") ? Number(sp.get("max_price_minor")) : null;
    const sort = sp.get("sort")?.trim() || "ending_soonest";
    const expiringOnly = sp.get("expiring_soon") === "true";
    const statusFilter = sp.get("status")?.trim() || "";

    const auth = await getAuthContext(req);

    if (mine) {
      if (!auth) {
        return NextResponse.json({ error: "Authentication required." }, { status: 401 });
      }
      const params: unknown[] = [auth.user.id];
      const conds = ["l.seller_id = $1"];
      if (statusFilter) {
        params.push(statusFilter);
        conds.push(`l.listing_status = $${params.length}`);
      }
      if (category) {
        params.push(category);
        conds.push(`l.category = $${params.length}`);
      }
      const idRes = await query<{ id: number; server_now: string }>(
        `SELECT l.id, NOW()::TEXT AS server_now FROM public.listings l WHERE ${conds.join(" AND ")} ORDER BY l.created_at DESC LIMIT 200`,
        params
      );
      const serverNow = idRes.rows[0]?.server_now ?? new Date().toISOString();
      const nowMs = new Date(serverNow).getTime();
      const listings = await hydratePublicListings(
        idRes.rows.map((r) => r.id),
        { currentUserId: auth.user.id, includeDraftDetails: true, nowMs }
      );
      return NextResponse.json({ listings, expiringSoon: [], serverNow });
    }

    // Public catalogue strictly queries view_public_catalogue (FR-SEARCH-01, NFR-PRIV-01)
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (category && ["food", "event_ticket", "bus_ticket"].includes(category)) {
      params.push(category);
      conditions.push(`vc.category = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conditions.push(`(vc.title ILIKE $${params.length} OR COALESCE(vc.description, '') ILIKE $${params.length} OR vc.seller_display_name ILIKE $${params.length})`);
    }
    if (city) {
      params.push(city);
      conditions.push(`LOWER(vc.city) = LOWER($${params.length})`);
    }
    if (area) {
      params.push(area);
      conditions.push(`LOWER(vc.area) = LOWER($${params.length})`);
    }
    if (foodCategory) {
      params.push(foodCategory);
      conditions.push(
        `EXISTS (SELECT 1 FROM public.food_offer_details fod WHERE fod.listing_id = vc.listing_id AND fod.food_category = $${params.length})`
      );
    }
    if (expiringOnly) {
      conditions.push(`vc.sales_cutoff_at <= NOW() + INTERVAL '60 minutes'`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const [idRes, expRes] = await Promise.all([
      query<{ listing_id: number; server_now: string }>(
        `
        SELECT vc.listing_id, NOW()::TEXT AS server_now
        FROM public.view_public_catalogue vc
        ${whereSql}
        ORDER BY vc.sales_cutoff_at ASC
        LIMIT 150
        `,
        params
      ),
      query<{ listing_id: number; server_now: string }>(
        `
        SELECT vc.listing_id, NOW()::TEXT AS server_now
        FROM public.view_public_catalogue vc
        WHERE vc.sales_cutoff_at <= NOW() + INTERVAL '60 minutes'
        ORDER BY vc.sales_cutoff_at ASC
        LIMIT 12
        `
      ),
    ]);

    const serverNow =
      idRes.rows[0]?.server_now ?? expRes.rows[0]?.server_now ?? new Date().toISOString();
    const nowMs = new Date(serverNow).getTime();

    const catalogueIds = idRes.rows.map((r) => r.listing_id);
    const expiringIds = expRes.rows.map((r) => r.listing_id);
    const unionIds = Array.from(new Set([...catalogueIds, ...expiringIds]));

    const hydratedAll = await hydratePublicListings(unionIds, {
      currentUserId: auth?.user.id ?? null,
      includeDraftDetails: false,
      nowMs,
    });
    const hydratedById = new Map(hydratedAll.map((item) => [item.id, item]));

    let listings = catalogueIds
      .map((id) => hydratedById.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    // Apply dynamic effective-price filtering & sorting after time-decay evaluation (FR-PRICE-02, FR-SEARCH-03)
    if (minPrice !== null && Number.isFinite(minPrice)) {
      listings = listings.filter((l) => l.effective_price_minor >= minPrice);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      listings = listings.filter((l) => l.effective_price_minor <= maxPrice);
    }

    switch (sort) {
      case "lowest_price":
        listings.sort((a, b) => a.effective_price_minor - b.effective_price_minor);
        break;
      case "highest_discount":
        listings.sort((a, b) => b.discount_percent - a.discount_percent);
        break;
      case "newest":
        listings.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        break;
      case "ending_soonest":
      default:
        listings.sort(
          (a, b) =>
            new Date(a.sales_cutoff_at).getTime() - new Date(b.sales_cutoff_at).getTime()
        );
        break;
    }

    const expiringSoon = expiringIds
      .map((id) => hydratedById.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    return NextResponse.json({ listings, expiringSoon, serverNow });
  } catch (err) {
    return handleApiError(err);
  }
}

async function parseCreateListingPayload(req: NextRequest): Promise<Record<string, unknown>> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return (await req.json()) as Record<string, unknown>;
  }

  const formData = await req.formData();
  const payload: Record<string, unknown> = {};
  for (const [key, val] of formData.entries()) {
    if (typeof val === "string") {
      if (key === "discount_rules" || key === "dietary_tags" || key === "payload_json") {
        try {
          payload[key] = JSON.parse(val);
        } catch {
          payload[key] = val;
        }
      } else {
        payload[key] = val;
      }
    }
  }

  const imageFile = formData.get("image_file");
  if (imageFile instanceof File && imageFile.size > 0) {
    const uploaded = await uploadPublicMedia({
      buffer: Buffer.from(await imageFile.arrayBuffer()),
      fileName: imageFile.name,
      mimeType: imageFile.type,
      folder: "listings",
    });
    payload.image_url = uploaded.publicUrl;
  }

  const evidenceFile = formData.get("evidence_file");
  if (evidenceFile instanceof File && evidenceFile.size > 0) {
    const uploaded = await uploadPrivateEvidence({
      buffer: Buffer.from(await evidenceFile.arrayBuffer()),
      fileName: evidenceFile.name,
      mimeType: evidenceFile.type,
      folder: "entitlements",
    });
    payload.evidence_storage_path = uploaded.storagePath;
  }

  return payload;
}

/**
 * POST /api/listings
 * Creates Food Rescue lots (multi-unit + time-decay rules), Event Tickets (pending_review),
 * Intercity Bus Tickets (pending_review), or Draft-Only Train/Coupon/Voucher records.
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const rawBody = await parseCreateListingPayload(req);
    const parsed = createListingSchema.parse(rawBody);

    if (!canUserSellCategory(authRes.auth.user, parsed.category)) {
      const reason =
        parsed.category === "food"
          ? "Only verified Commercial Food Business sellers may publish Surplus Food Rescue lots (FR-FOOD-01)."
          : "Activate Individual Reseller access or complete Seller KYC before submitting listings.";
      return NextResponse.json({ error: reason, code: "FORBIDDEN_CATEGORY" }, { status: 403 });
    }

    if (parsed.category === "food") {
      const ruleCheck = validateDiscountRules(
        parsed.original_price_minor,
        parsed.sale_price_minor,
        parsed.discount_rules
      );
      if (!ruleCheck.valid) {
        return NextResponse.json(
          { error: ruleCheck.error, code: "INVALID_DISCOUNT_RULES" },
          { status: 400 }
        );
      }
    }

    const createdId = await withTransaction(
      async (client) => {
        if (parsed.category === "food") {
          const lst = await client.query<{ id: number }>(
            `
            INSERT INTO public.listings (
              seller_id, location_id, category, title, description, image_url,
              original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
            )
            VALUES ($1, $2, 'food', $3, $4, $5, $6, $7, 'BDT', $8, $9, FALSE)
            RETURNING id
            `,
            [
              authRes.auth.user.id,
              parsed.location_id,
              parsed.title,
              parsed.description ?? null,
              parsed.image_url || "/images/listings/biryani_box.jpg",
              parsed.original_price_minor,
              parsed.sale_price_minor,
              parsed.sales_cutoff_at,
              parsed.listing_status,
            ]
          );
          const listingId = lst.rows[0].id;

          await client.query(
            `
            INSERT INTO public.food_offer_details (
              listing_id, food_category, portions_per_unit, pickup_start_at,
              pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8::TEXT[])
            `,
            [
              listingId,
              parsed.food_category,
              parsed.portions_per_unit,
              parsed.pickup_start_at ?? new Date(Date.now() - 60_000).toISOString(),
              parsed.pickup_end_at,
              parsed.suitability_limit_at,
              parsed.pickup_address,
              parsed.dietary_tags,
            ]
          );

          for (const rule of parsed.discount_rules) {
            await client.query(
              `
              INSERT INTO public.discount_rules (listing_id, threshold_minutes, discount_percent)
              VALUES ($1, $2, $3)
              `,
              [listingId, rule.threshold_minutes, rule.discount_percent]
            );
          }

          // FR-LIST-09 & FR-FOOD-03: Create independent multi-unit sale_units
          const initialUnitStatus = parsed.listing_status === "published" ? "available" : "unavailable";
          for (let i = 1; i <= parsed.unit_count; i++) {
            await client.query(
              `
              INSERT INTO public.sale_units (
                listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id
              )
              VALUES ($1, $2, $3, $4, $5)
              `,
              [
                listingId,
                `Box #${i}`,
                initialUnitStatus,
                parsed.pickup_end_at,
                authRes.auth.user.id,
              ]
            );
          }
          return listingId;
        }

        if (parsed.category === "event_ticket") {
          const { issuerSlug, canonicalRefHash } = normalizeCanonicalRef(
            parsed.issuer_name,
            parsed.canonical_reference
          );

          // Check canonical duplicate across active/held/sold units (FR-EVENT-03)
          const dup = await client.query<{ id: number }>(
            `
            SELECT id FROM public.sale_units
            WHERE issuer_slug = $1 AND canonical_ref_hash = $2
              AND unit_status IN ('available', 'held', 'sold')
            LIMIT 1
            `,
            [issuerSlug, canonicalRefHash]
          );
          if (dup.rows.length > 0) {
            throw Object.assign(new Error("Duplicate canonical ticket reference"), {
              code: "23505",
              constraint: "uq_canonical_ref_active_or_sold",
            });
          }

          const lst = await client.query<{ id: number }>(
            `
            INSERT INTO public.listings (
              seller_id, location_id, category, title, description, image_url,
              original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
            )
            VALUES ($1, $2, 'event_ticket', $3, $4, $5, $6, $7, 'BDT', $8, 'pending_review', FALSE)
            RETURNING id
            `,
            [
              authRes.auth.user.id,
              parsed.location_id,
              parsed.title,
              parsed.description ?? null,
              parsed.image_url || "/images/listings/concert_ticket.jpg",
              parsed.original_price_minor,
              parsed.sale_price_minor,
              parsed.sales_cutoff_at,
            ]
          );
          const listingId = lst.rows[0].id;

          // FR-LIST-09: Exactly 1 discrete unit per Event Ticket listing, unavailable until Admin approval
          const su = await client.query<{ id: number }>(
            `
            INSERT INTO public.sale_units (
              listing_id, unit_label, unit_status, fulfilment_deadline_at,
              eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
            )
            VALUES ($1, $2, 'unavailable', $3, $3, $4, $5, $6)
            RETURNING id
            `,
            [
              listingId,
              parsed.seat_or_tier,
              parsed.transfer_deadline_at,
              issuerSlug,
              canonicalRefHash,
              authRes.auth.user.id,
            ]
          );
          const saleUnitId = su.rows[0].id;

          await client.query(
            `
            INSERT INTO public.event_ticket_details (
              sale_unit_id, event_id, issuer_name, event_name, venue_name,
              event_start_at, seat_or_tier, transfer_deadline_at,
              permitted_handover_method, ticket_code_private
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            `,
            [
              saleUnitId,
              parsed.event_id ?? null,
              parsed.issuer_name,
              parsed.event_name,
              parsed.venue_name,
              parsed.event_start_at,
              parsed.seat_or_tier,
              parsed.transfer_deadline_at,
              parsed.permitted_handover_method,
              parsed.canonical_reference,
            ]
          );

          await client.query(
            `
            INSERT INTO public.private_evidence (
              sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            `,
            [
              saleUnitId,
              listingId,
              authRes.auth.user.id,
              parsed.evidence_type,
              parsed.evidence_storage_path,
              parsed.evidence_summary_note ?? null,
            ]
          );

          return listingId;
        }

        if (parsed.category === "bus_ticket") {
          const { issuerSlug, canonicalRefHash } = normalizeCanonicalRef(
            parsed.operator_name,
            parsed.canonical_reference
          );

          // Check canonical PNR duplicate across active/held/sold units (FR-BUS-02)
          const dup = await client.query<{ id: number }>(
            `
            SELECT id FROM public.sale_units
            WHERE issuer_slug = $1 AND canonical_ref_hash = $2
              AND unit_status IN ('available', 'held', 'sold')
            LIMIT 1
            `,
            [issuerSlug, canonicalRefHash]
          );
          if (dup.rows.length > 0) {
            throw Object.assign(new Error("Duplicate canonical bus PNR reference"), {
              code: "23505",
              constraint: "uq_canonical_ref_active_or_sold",
            });
          }

          const lst = await client.query<{ id: number }>(
            `
            INSERT INTO public.listings (
              seller_id, location_id, category, title, description, image_url,
              original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
            )
            VALUES ($1, $2, 'bus_ticket', $3, $4, $5, $6, $7, 'BDT', $8, 'pending_review', FALSE)
            RETURNING id
            `,
            [
              authRes.auth.user.id,
              parsed.location_id,
              parsed.title,
              parsed.description ?? null,
              parsed.image_url ?? null,
              parsed.original_price_minor,
              parsed.sale_price_minor,
              parsed.sales_cutoff_at,
            ]
          );
          const listingId = lst.rows[0].id;

          // FR-LIST-09: Exactly 1 discrete unit per Intercity Bus Ticket listing
          const su = await client.query<{ id: number }>(
            `
            INSERT INTO public.sale_units (
              listing_id, unit_label, unit_status, fulfilment_deadline_at,
              eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
            )
            VALUES ($1, $2, 'unavailable', $3, $3, $4, $5, $6)
            RETURNING id
            `,
            [
              listingId,
              `Seat ${parsed.seat_number} (${parsed.coach_class})`,
              parsed.transfer_deadline_at,
              issuerSlug,
              canonicalRefHash,
              authRes.auth.user.id,
            ]
          );
          const saleUnitId = su.rows[0].id;

          await client.query(
            `
            INSERT INTO public.bus_ticket_details (
              sale_unit_id, operator_name, coach_number, origin_city, destination_city,
              boarding_point, departure_at, coach_class, seat_number,
              transfer_deadline_at, permitted_handover_method, booking_pnr_private
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            `,
            [
              saleUnitId,
              parsed.operator_name,
              parsed.coach_number,
              parsed.origin_city,
              parsed.destination_city,
              parsed.boarding_point,
              parsed.departure_at,
              parsed.coach_class,
              parsed.seat_number,
              parsed.transfer_deadline_at,
              parsed.permitted_handover_method,
              parsed.canonical_reference,
            ]
          );

          await client.query(
            `
            INSERT INTO public.private_evidence (
              sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            `,
            [
              saleUnitId,
              listingId,
              authRes.auth.user.id,
              parsed.evidence_type,
              parsed.evidence_storage_path,
              parsed.evidence_summary_note ?? null,
            ]
          );

          return listingId;
        }

        // Draft-Only Categories: train_ticket (BD Railway NID lock), coupon, voucher (FR-LIST-03, FR-TRANS-02)
        const defaultCompliance =
          parsed.category === "train_ticket"
            ? "Bangladesh Railway e-tickets require mandatory NID / Birth Registration passenger verification; live publication is strictly blocked (FR-LIST-03 / FR-TRANS-03)."
            : "Saved as Draft-Only entitlement record; live publication is disabled in LastCall v0.2 (FR-LIST-03).";

        const lst = await client.query<{ id: number }>(
          `
          INSERT INTO public.listings (
            seller_id, location_id, category, title, description, image_url,
            original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
          )
          VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, 'BDT', $8, 'draft', FALSE)
          RETURNING id
          `,
          [
            authRes.auth.user.id,
            parsed.location_id,
            parsed.category,
            parsed.title,
            parsed.description ?? null,
            parsed.original_price_minor,
            parsed.sale_price_minor,
            parsed.sales_cutoff_at,
          ]
        );
        const listingId = lst.rows[0].id;

        await client.query(
          `
          INSERT INTO public.draft_entitlement_details (
            listing_id, entitlement_kind, payload_json, compliance_note
          )
          VALUES ($1, $2, $3::jsonb, $4)
          `,
          [
            listingId,
            parsed.category,
            JSON.stringify(parsed.payload_json ?? {}),
            parsed.compliance_note || defaultCompliance,
          ]
        );

        return listingId;
      },
      { actorId: authRes.auth.user.id }
    );

    const hydrated = await hydratePublicListings([createdId], {
      currentUserId: authRes.auth.user.id,
      includeDraftDetails: true,
    });

    return NextResponse.json({ listing: hydrated[0] }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
