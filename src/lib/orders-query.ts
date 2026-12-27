import { query } from "./db";
import type {
  BusTicketDetails,
  EventTicketDetails,
  ExceptionCase,
  FoodOfferDetails,
  Order,
  OrderEvent,
  OwnershipHistoryEntry,
  PaymentAttempt,
  RefundReview,
  Review,
} from "./types";

interface OrderSummaryRow {
  id: number;
  buyer_id: number;
  buyer_name: string;
  buyer_email: string;
  listing_id: number;
  listing_title: string;
  listing_category: Order["listing_category"];
  listing_image_url: string | null;
  original_price_minor: number;
  seller_id: number;
  seller_display_name: string;
  quantity: number;
  quoted_amount_minor: number;
  currency: string;
  order_status: Order["order_status"];
  hold_expires_at: string;
  fulfilment_deadline_at: string;
  fulfilled_at: string | null;
  fulfilled_by: number | null;
  fulfilment_method: string | null;
  fulfilment_note: string | null;
  created_at: string;
  updated_at: string;
  has_blocking_exception: boolean;
  has_review: boolean;
}

export async function hydrateOrderSummaries(orderIds: number[]): Promise<Order[]> {
  if (orderIds.length === 0) return [];

  const [ordersRes, unitLabelsRes] = await Promise.all([
    query<OrderSummaryRow>(
      `
      SELECT
        o.id, o.buyer_id, buyer.full_name AS buyer_name, buyer.email AS buyer_email,
        o.listing_id, l.title AS listing_title, l.category AS listing_category,
        l.image_url AS listing_image_url, l.original_price_minor,
        l.seller_id, COALESCE(sp.business_name, seller.full_name) AS seller_display_name,
        o.quantity, o.quoted_amount_minor, o.currency, o.order_status,
        o.hold_expires_at, o.fulfilment_deadline_at, o.fulfilled_at, o.fulfilled_by,
        o.fulfilment_method, o.fulfilment_note, o.created_at, o.updated_at,
        EXISTS (
          SELECT 1 FROM public.exception_cases ec
          WHERE ec.order_id = o.id AND ec.case_status = 'open_blocking'
        ) AS has_blocking_exception,
        EXISTS (
          SELECT 1 FROM public.reviews r WHERE r.order_id = o.id
        ) AS has_review
      FROM public.orders o
      JOIN public.users buyer ON buyer.id = o.buyer_id
      JOIN public.listings l ON l.id = o.listing_id
      JOIN public.users seller ON seller.id = l.seller_id
      LEFT JOIN public.seller_profiles sp ON sp.user_id = l.seller_id
      WHERE o.id = ANY($1::BIGINT[])
      `,
      [orderIds]
    ),
    query<{ order_id: number; unit_label: string }>(
      `
      SELECT ou.order_id, su.unit_label
      FROM public.order_units ou
      JOIN public.sale_units su ON su.id = ou.sale_unit_id
      WHERE ou.order_id = ANY($1::BIGINT[])
      ORDER BY su.id ASC
      `,
      [orderIds]
    ),
  ]);

  const labelsMap = new Map<number, string[]>();
  for (const row of unitLabelsRes.rows) {
    const arr = labelsMap.get(row.order_id) ?? [];
    arr.push(row.unit_label);
    labelsMap.set(row.order_id, arr);
  }

  const byId = new Map<number, Order>();
  for (const r of ordersRes.rows) {
    byId.set(r.id, {
      id: r.id,
      buyer_id: r.buyer_id,
      buyer_name: r.buyer_name,
      buyer_email: r.buyer_email,
      listing_id: r.listing_id,
      listing_title: r.listing_title,
      listing_category: r.listing_category,
      listing_image_url: r.listing_image_url,
      seller_id: r.seller_id,
      seller_display_name: r.seller_display_name,
      quantity: r.quantity,
      quoted_amount_minor: r.quoted_amount_minor,
      original_total_minor: r.original_price_minor * r.quantity,
      currency: r.currency,
      order_status: r.order_status,
      hold_expires_at: r.hold_expires_at,
      fulfilment_deadline_at: r.fulfilment_deadline_at,
      fulfilled_at: r.fulfilled_at,
      fulfilled_by: r.fulfilled_by,
      fulfilment_method: r.fulfilment_method,
      fulfilment_note: r.fulfilment_note,
      created_at: r.created_at,
      updated_at: r.updated_at,
      has_blocking_exception: r.has_blocking_exception,
      has_review: r.has_review,
      unit_labels: labelsMap.get(r.id) ?? [],
    });
  }

  const ordered: Order[] = [];
  for (const id of orderIds) {
    const o = byId.get(id);
    if (o) ordered.push(o);
  }
  return ordered;
}

export async function hydrateOrderDetail(orderId: number): Promise<Order | null> {
  const summaries = await hydrateOrderSummaries([orderId]);
  const order = summaries[0];
  if (!order) return null;

  const [
    eventsRes,
    attemptsRes,
    refundsRes,
    exceptionsRes,
    foodRes,
    eventRes,
    busRes,
    custodyRes,
    reviewRes,
  ] = await Promise.all([
    query<OrderEvent>(
      `
      SELECT oe.id, oe.order_id, oe.actor_id, u.full_name AS actor_name,
             oe.actor_type, oe.from_status, oe.to_status, oe.event_type,
             oe.note, oe.metadata, oe.created_at
      FROM public.order_events oe
      LEFT JOIN public.users u ON u.id = oe.actor_id
      WHERE oe.order_id = $1
      ORDER BY oe.created_at ASC, oe.id ASC
      `,
      [orderId]
    ),
    query<PaymentAttempt>(
      `
      SELECT id, order_id, provider, idempotency_key, transaction_reference,
             amount_minor, currency, attempt_status, application_disposition,
             card_type, gateway_payload, verified_at, created_at, updated_at
      FROM public.payment_attempts
      WHERE order_id = $1
      ORDER BY created_at DESC, id DESC
      `,
      [orderId]
    ),
    query<RefundReview>(
      `
      SELECT rr.id, rr.order_id, rr.payment_attempt_id, rr.amount_minor, rr.currency,
             rr.reason, rr.review_status, rr.reviewer_id, rev.full_name AS reviewer_name,
             rr.resolution_note, rr.created_at, rr.updated_at
      FROM public.refund_reviews rr
      LEFT JOIN public.users rev ON rev.id = rr.reviewer_id
      WHERE rr.order_id = $1
      ORDER BY rr.created_at DESC
      `,
      [orderId]
    ),
    query<ExceptionCase>(
      `
      SELECT ec.id, ec.order_id, ec.report_id, ec.opened_by, op.full_name AS opened_by_name,
             ec.case_status, ec.reason, ec.resolution_note, ec.resolved_by,
             res_u.full_name AS resolved_by_name, ec.created_at, ec.resolved_at
      FROM public.exception_cases ec
      JOIN public.users op ON op.id = ec.opened_by
      LEFT JOIN public.users res_u ON res_u.id = ec.resolved_by
      WHERE ec.order_id = $1
      ORDER BY ec.created_at DESC
      `,
      [orderId]
    ),
    query<FoodOfferDetails>(
      `
      SELECT listing_id, food_category, portions_per_unit, pickup_start_at,
             pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
      FROM public.food_offer_details
      WHERE listing_id = $1
      `,
      [order.listing_id]
    ),
    query<EventTicketDetails>(
      `
      SELECT etd.sale_unit_id, etd.event_id, etd.issuer_name, etd.event_name,
             etd.venue_name, etd.event_start_at, etd.seat_or_tier,
             etd.transfer_deadline_at, etd.permitted_handover_method
      FROM public.order_units ou
      JOIN public.event_ticket_details etd ON etd.sale_unit_id = ou.sale_unit_id
      WHERE ou.order_id = $1
      LIMIT 1
      `,
      [orderId]
    ),
    query<BusTicketDetails>(
      `
      SELECT btd.sale_unit_id, btd.operator_name, btd.coach_number, btd.origin_city,
             btd.destination_city, btd.boarding_point, btd.departure_at, btd.coach_class,
             btd.seat_number, btd.transfer_deadline_at, btd.permitted_handover_method
      FROM public.order_units ou
      JOIN public.bus_ticket_details btd ON btd.sale_unit_id = ou.sale_unit_id
      WHERE ou.order_id = $1
      LIMIT 1
      `,
      [orderId]
    ),
    query<OwnershipHistoryEntry>(
      `
      SELECT toh.id, toh.sale_unit_id, toh.from_user_id, fu.full_name AS from_user_name,
             toh.to_user_id, tu.full_name AS to_user_name, toh.order_id,
             toh.transfer_method, toh.transferred_at
      FROM public.ticket_ownership_history toh
      LEFT JOIN public.users fu ON fu.id = toh.from_user_id
      JOIN public.users tu ON tu.id = toh.to_user_id
      WHERE toh.sale_unit_id IN (SELECT sale_unit_id FROM public.order_units WHERE order_id = $1)
      ORDER BY toh.transferred_at ASC, toh.id ASC
      `,
      [orderId]
    ),
    query<Review>(
      `
      SELECT review_id AS id, order_id, listing_id, listing_title, listing_category,
             buyer_id, buyer_name, buyer_avatar_url, seller_id, seller_display_name,
             rating, review_text, review_image_url, created_at
      FROM public.view_listing_reviews
      WHERE order_id = $1
      LIMIT 1
      `,
      [orderId]
    ),
  ]);

  order.order_events = eventsRes.rows;
  order.payment_attempts = attemptsRes.rows;
  order.refund_reviews = refundsRes.rows;
  order.exception_cases = exceptionsRes.rows;
  order.food_details = foodRes.rows[0] ?? null;
  order.event_details = eventRes.rows[0] ?? null;
  order.bus_details = busRes.rows[0] ?? null;
  order.ownership_history = custodyRes.rows;
  order.review = reviewRes.rows[0] ?? null;

  return order;
}
