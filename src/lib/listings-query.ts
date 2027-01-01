import { query } from "./db";
import { evaluateListingPrice } from "./pricing";
import type {
  BusTicketDetails,
  DiscountRule,
  DraftEntitlementDetails,
  EligibilityDecisionSummary,
  EventTicketDetails,
  FoodOfferDetails,
  Listing,
  ListingCategory,
  ListingStatus,
  SaleUnit,
  SellerType,
} from "./types";

interface ListingBaseRow {
  id: number;
  seller_id: number;
  seller_display_name: string;
  seller_type: SellerType;
  location_id: number;
  city: string;
  area: string;
  address_line: string | null;
  category: ListingCategory;
  title: string;
  description: string | null;
  image_url: string | null;
  original_price_minor: number;
  sale_price_minor: number;
  currency: string;
  sales_cutoff_at: string;
  listing_status: ListingStatus;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  available_units: number;
  total_units: number;
  earliest_fulfilment_deadline_at: string | null;
  seller_rating: number;
  seller_review_count: number;
  seller_follower_count: number;
  seller_verified: boolean;
}

/**
 * Removes what only the seller and admins may see: who holds or bought each unit, internal
 * review notes, draft details and upcoming price drops (only the active tier is shown).
 */
function redactForPublic(listing: Listing): Listing {
  return {
    ...listing,
    discount_rules: listing.active_rule ? [listing.active_rule] : [],
    draft_details: null,
    sale_units: listing.sale_units?.map((unit) => ({
      ...unit,
      current_owner_id: null,
      active_hold_order_id: null,
      sold_order_id: null,
    })),
    latest_eligibility: listing.latest_eligibility
      ? { ...listing.latest_eligibility, reason: undefined, reviewer_name: undefined }
      : null,
  };
}

/**
 * Hydrates Listing objects by IDs. The seller (`currentUserId`) and callers with `fullAccess`
 * (admin routes) get every field; everyone else gets the redacted public version.
 * STRICT PRIVACY (NFR-PRIV-01): Never selects ticket_code_private, booking_pnr_private,
 * canonical_ref_hash, or private_evidence rows.
 */
export async function hydratePublicListings(
  listingIds: number[],
  options?: { currentUserId?: number | null; fullAccess?: boolean; nowMs?: number }
): Promise<Listing[]> {
  if (listingIds.length === 0) return [];
  const nowMs = options?.nowMs ?? Date.now();

  const baseRes = await query<ListingBaseRow>(
    `
    SELECT
      l.id, l.seller_id,
      COALESCE(sp.business_name, u.full_name) AS seller_display_name,
      COALESCE(sp.seller_type, 'individual_ticket_seller') AS seller_type,
      l.location_id, loc.city, loc.area, loc.address_line,
      l.category, l.title, l.description, l.image_url,
      l.original_price_minor, l.sale_price_minor, l.currency,
      l.sales_cutoff_at, l.listing_status, l.is_demo, l.created_at, l.updated_at,
      COALESCE(stock.available_units, 0)::INT AS available_units,
      COALESCE(stock.total_units, 0)::INT AS total_units,
      stock.earliest_fulfilment_deadline_at,
      COALESCE(rev.avg_rating, 0.0) AS seller_rating,
      COALESCE(rev.review_count, 0)::INT AS seller_review_count,
      COALESCE(fol.follower_count, 0)::INT AS seller_follower_count,
      (COALESCE(sp.verification_status, '') = 'approved'
        AND sp.seller_type <> 'individual_ticket_seller') AS seller_verified
    FROM public.listings l
    JOIN public.users u ON u.id = l.seller_id
    LEFT JOIN public.seller_profiles sp ON sp.user_id = l.seller_id
    JOIN public.locations loc ON loc.id = l.location_id
    LEFT JOIN (
      SELECT
        su.listing_id,
        COUNT(*)::INT AS total_units,
        COUNT(*) FILTER (
          WHERE su.unit_status = 'available'
            AND (su.eligibility_expires_at IS NULL OR su.eligibility_expires_at > NOW())
        )::INT AS available_units,
        MIN(su.fulfilment_deadline_at) AS earliest_fulfilment_deadline_at
      FROM public.sale_units su
      WHERE su.listing_id = ANY($1::BIGINT[])
      GROUP BY su.listing_id
    ) stock ON stock.listing_id = l.id
    LEFT JOIN (
      SELECT seller_id, ROUND(AVG(rating)::NUMERIC, 1) AS avg_rating, COUNT(*)::INT AS review_count
      FROM public.reviews
      WHERE seller_id IN (SELECT seller_id FROM public.listings WHERE id = ANY($1::BIGINT[]))
      GROUP BY seller_id
    ) rev ON rev.seller_id = l.seller_id
    LEFT JOIN (
      SELECT seller_id, COUNT(*)::INT AS follower_count
      FROM public.followed_sellers
      WHERE seller_id IN (SELECT seller_id FROM public.listings WHERE id = ANY($1::BIGINT[]))
      GROUP BY seller_id
    ) fol ON fol.seller_id = l.seller_id
    WHERE l.id = ANY($1::BIGINT[])
    `,
    [listingIds]
  );

  if (baseRes.rows.length === 0) return [];

  const [rulesRes, foodRes, unitsRes, eventRes, busRes, eligRes, draftRes, followRes] =
    await Promise.all([
      query<DiscountRule>(
        `
        SELECT id, listing_id, threshold_minutes, discount_percent
        FROM public.discount_rules
        WHERE listing_id = ANY($1::BIGINT[])
        ORDER BY threshold_minutes DESC
        `,
        [listingIds]
      ),
      query<FoodOfferDetails>(
        `
        SELECT listing_id, food_category, portions_per_unit, pickup_start_at,
               pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
        FROM public.food_offer_details
        WHERE listing_id = ANY($1::BIGINT[])
        `,
        [listingIds]
      ),
      // Strictly omit canonical_ref_hash from public sale_units hydration (NFR-PRIV-01)
      query<SaleUnit>(
        `
        SELECT id, listing_id, unit_label, unit_status, fulfilment_deadline_at,
               eligibility_expires_at, issuer_slug, current_owner_id,
               active_hold_order_id, sold_order_id
        FROM public.sale_units
        WHERE listing_id = ANY($1::BIGINT[])
        ORDER BY id ASC
        `,
        [listingIds]
      ),
      // Strictly omit ticket_code_private (NFR-PRIV-01)
      query<EventTicketDetails & { listing_id: number }>(
        `
        SELECT su.listing_id, etd.sale_unit_id, etd.event_id, etd.issuer_name,
               etd.event_name, etd.venue_name, etd.event_start_at, etd.seat_or_tier,
               etd.transfer_deadline_at, etd.permitted_handover_method
        FROM public.event_ticket_details etd
        JOIN public.sale_units su ON su.id = etd.sale_unit_id
        WHERE su.listing_id = ANY($1::BIGINT[])
        `,
        [listingIds]
      ),
      // Strictly omit booking_pnr_private (NFR-PRIV-01)
      query<BusTicketDetails & { listing_id: number }>(
        `
        SELECT su.listing_id, btd.sale_unit_id, btd.operator_name, btd.coach_number,
               btd.origin_city, btd.destination_city, btd.boarding_point, btd.departure_at,
               btd.coach_class, btd.seat_number, btd.transfer_deadline_at,
               btd.permitted_handover_method
        FROM public.bus_ticket_details btd
        JOIN public.sale_units su ON su.id = btd.sale_unit_id
        WHERE su.listing_id = ANY($1::BIGINT[])
        `,
        [listingIds]
      ),
      query<EligibilityDecisionSummary & { listing_id: number }>(
        `
        SELECT DISTINCT ON (ed.listing_id)
          ed.listing_id, ed.id, ed.decision, ed.issuer_source, ed.observed_status,
          ed.permitted_handover_method, ed.eligibility_expires_at, ed.reason, ed.decided_at,
          u.full_name AS reviewer_name
        FROM public.eligibility_decisions ed
        JOIN public.users u ON u.id = ed.reviewer_id
        WHERE ed.listing_id = ANY($1::BIGINT[])
        ORDER BY ed.listing_id, ed.decided_at DESC
        `,
        [listingIds]
      ),
      options?.fullAccess || options?.currentUserId
        ? query<DraftEntitlementDetails>(
            `
            SELECT listing_id, entitlement_kind, payload_json, compliance_note, created_at, updated_at
            FROM public.draft_entitlement_details
            WHERE listing_id = ANY($1::BIGINT[])
            `,
            [listingIds]
          )
        : Promise.resolve({ rows: [] as DraftEntitlementDetails[] }),
      options?.currentUserId
        ? query<{ seller_id: number }>(
            `SELECT seller_id FROM public.followed_sellers WHERE follower_id = $1`,
            [options.currentUserId]
          )
        : Promise.resolve({ rows: [] as { seller_id: number }[] }),
    ]);

  const rulesByListing = new Map<number, DiscountRule[]>();
  for (const r of rulesRes.rows) {
    const lid = r.listing_id!;
    const arr = rulesByListing.get(lid) ?? [];
    arr.push(r);
    rulesByListing.set(lid, arr);
  }

  const foodByListing = new Map<number, FoodOfferDetails>();
  for (const f of foodRes.rows) foodByListing.set(f.listing_id, f);

  const unitsByListing = new Map<number, SaleUnit[]>();
  for (const u of unitsRes.rows) {
    const arr = unitsByListing.get(u.listing_id) ?? [];
    arr.push(u);
    unitsByListing.set(u.listing_id, arr);
  }

  const eventByListing = new Map<number, EventTicketDetails>();
  for (const e of eventRes.rows) {
    const { listing_id, ...rest } = e;
    eventByListing.set(listing_id, rest);
  }

  const busByListing = new Map<number, BusTicketDetails>();
  for (const b of busRes.rows) {
    const { listing_id, ...rest } = b;
    busByListing.set(listing_id, rest);
  }

  const eligByListing = new Map<number, EligibilityDecisionSummary>();
  for (const ed of eligRes.rows) {
    const { listing_id, ...rest } = ed;
    eligByListing.set(listing_id, rest);
  }

  const draftByListing = new Map<number, DraftEntitlementDetails>();
  for (const d of draftRes.rows) draftByListing.set(d.listing_id, d);

  const followedSet = new Set(followRes.rows.map((r) => r.seller_id));

  const hydratedMap = new Map<number, Listing>();
  for (const row of baseRes.rows) {
    const rules = rulesByListing.get(row.id) ?? [];
    const priceEval = evaluateListingPrice({
      category: row.category,
      originalPriceMinor: row.original_price_minor,
      baseSaleMinor: row.sale_price_minor,
      salesCutoffAt: row.sales_cutoff_at,
      discountRules: rules,
      nowMs,
    });

    const cutoffMs = new Date(row.sales_cutoff_at).getTime();
    const diffMs = cutoffMs - nowMs;
    const isPublishedActive = row.listing_status === "published" && diffMs > 0;
    const expiringSoon = isPublishedActive && diffMs <= 60 * 60 * 1000 && row.available_units > 0;

    const listing: Listing = {
      id: row.id,
      seller_id: row.seller_id,
      seller_display_name: row.seller_display_name,
      seller_type: row.seller_type,
      seller_verified: Boolean(row.seller_verified),
      seller_rating: Number(row.seller_rating ?? 0),
      seller_review_count: Number(row.seller_review_count ?? 0),
      seller_follower_count: Number(row.seller_follower_count ?? 0),
      is_following_seller: followedSet.has(row.seller_id),
      location_id: row.location_id,
      city: row.city,
      area: row.area,
      address_line: row.address_line,
      category: row.category,
      title: row.title,
      description: row.description,
      image_url: row.image_url,
      original_price_minor: row.original_price_minor,
      sale_price_minor: row.sale_price_minor,
      effective_price_minor: priceEval.effective_price_minor,
      discount_percent: priceEval.discount_percent,
      currency: row.currency,
      sales_cutoff_at: row.sales_cutoff_at,
      listing_status: row.listing_status,
      is_demo: row.is_demo,
      created_at: row.created_at,
      updated_at: row.updated_at,
      available_units: isPublishedActive ? row.available_units : 0,
      total_units: row.total_units,
      earliest_fulfilment_deadline_at: row.earliest_fulfilment_deadline_at,
      expiring_soon: expiringSoon,
      discount_rules: rules,
      active_rule: priceEval.active_rule,
      food_details: foodByListing.get(row.id) ?? null,
      event_details: eventByListing.get(row.id) ?? null,
      bus_details: busByListing.get(row.id) ?? null,
      draft_details: draftByListing.get(row.id) ?? null,
      sale_units: unitsByListing.get(row.id) ?? [],
      latest_eligibility: eligByListing.get(row.id) ?? null,
    };
    const seesEverything =
      options?.fullAccess === true || options?.currentUserId === row.seller_id;
    hydratedMap.set(row.id, seesEverything ? listing : redactForPublic(listing));
  }

  // Preserve original caller ordering
  const ordered: Listing[] = [];
  for (const id of listingIds) {
    const item = hydratedMap.get(id);
    if (item) ordered.push(item);
  }
  return ordered;
}
