import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { getHandoverCode } from "@/lib/handover-code";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweep } from "@/lib/maintenance";
import type {
  BusTicketDetails,
  EventTicketDetails,
  OwnershipHistoryEntry,
  WalletPass,
} from "@/lib/types";

interface WalletRow {
  order_id: number;
  order_status: WalletPass["order_status"];
  sale_unit_id: number;
  unit_label: string;
  listing_id: number;
  listing_title: string;
  category: "event_ticket" | "bus_ticket";
  quoted_amount_minor: number;
  currency: string;
  fulfilment_deadline_at: string;
  fulfilled_at: string | null;
  fulfilment_method: string | null;
  seller_display_name: string;
  has_blocking_exception: boolean;
}

/**
 * GET /api/wallet
 * Buyer Digital Ticket Wallet (FR-WALLET-01) displaying owned Confirmed, Fulfilled, and Missed
 * Event Ticket and Intercity Bus Ticket passes with immutable ticket_ownership_history.
 */
export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    try {
      await runMaintenanceSweep();
    } catch {
      // Non-fatal
    }

    const res = await query<WalletRow>(
      `
      SELECT
        o.id AS order_id, o.order_status, su.id AS sale_unit_id, su.unit_label,
        l.id AS listing_id, l.title AS listing_title, l.category,
        o.quoted_amount_minor, o.currency, o.fulfilment_deadline_at,
        o.fulfilled_at, o.fulfilment_method,
        COALESCE(sp.business_name, seller.full_name) AS seller_display_name,
        EXISTS (
          SELECT 1 FROM public.exception_cases ec
          WHERE ec.order_id = o.id AND ec.case_status = 'open_blocking'
        ) AS has_blocking_exception
      FROM public.orders o
      JOIN public.order_units ou ON ou.order_id = o.id
      JOIN public.sale_units su ON su.id = ou.sale_unit_id
      JOIN public.listings l ON l.id = o.listing_id
      JOIN public.users seller ON seller.id = l.seller_id
      LEFT JOIN public.seller_profiles sp ON sp.user_id = l.seller_id
      WHERE o.buyer_id = $1
        AND l.category IN ('event_ticket', 'bus_ticket')
        AND o.order_status IN ('confirmed', 'fulfilled', 'missed')
      ORDER BY (o.order_status = 'confirmed') DESC, o.created_at DESC
      `,
      [authRes.auth.user.id]
    );

    const unitIds = res.rows.map((r) => r.sale_unit_id);
    const [evRes, busRes, custodyRes, nowRes] = await Promise.all([
      unitIds.length > 0
        ? query<EventTicketDetails>(
            `
            SELECT sale_unit_id, event_id, issuer_name, event_name, venue_name,
                   event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method
            FROM public.event_ticket_details
            WHERE sale_unit_id = ANY($1::BIGINT[])
            `,
            [unitIds]
          )
        : Promise.resolve({ rows: [] as EventTicketDetails[] }),
      unitIds.length > 0
        ? query<BusTicketDetails>(
            `
            SELECT sale_unit_id, operator_name, coach_number, origin_city, destination_city,
                   boarding_point, departure_at, coach_class, seat_number,
                   transfer_deadline_at, permitted_handover_method
            FROM public.bus_ticket_details
            WHERE sale_unit_id = ANY($1::BIGINT[])
            `,
            [unitIds]
          )
        : Promise.resolve({ rows: [] as BusTicketDetails[] }),
      unitIds.length > 0
        ? query<OwnershipHistoryEntry>(
            `
            SELECT toh.id, toh.sale_unit_id, toh.from_user_id, fu.full_name AS from_user_name,
                   toh.to_user_id, tu.full_name AS to_user_name, toh.order_id,
                   toh.transfer_method, toh.transferred_at
            FROM public.ticket_ownership_history toh
            LEFT JOIN public.users fu ON fu.id = toh.from_user_id
            JOIN public.users tu ON tu.id = toh.to_user_id
            WHERE toh.sale_unit_id = ANY($1::BIGINT[])
            ORDER BY toh.transferred_at ASC, toh.id ASC
            `,
            [unitIds]
          )
        : Promise.resolve({ rows: [] as OwnershipHistoryEntry[] }),
      query<{ now: string }>("SELECT NOW()::TEXT AS now"),
    ]);

    const evMap = new Map(evRes.rows.map((e) => [e.sale_unit_id, e]));
    const busMap = new Map(busRes.rows.map((b) => [b.sale_unit_id, b]));
    const custodyMap = new Map<number, OwnershipHistoryEntry[]>();
    for (const c of custodyRes.rows) {
      const arr = custodyMap.get(c.sale_unit_id) ?? [];
      arr.push(c);
      custodyMap.set(c.sale_unit_id, arr);
    }

    const passes: WalletPass[] = res.rows.map((row) => ({
      ...row,
      custody_status:
        row.order_status === "fulfilled"
          ? "sealed_fulfilled"
          : row.order_status === "missed"
            ? "missed"
            : "pending_handover",
      handover_code: row.order_status === "confirmed" ? getHandoverCode(row.order_id) : null,
      event_details: evMap.get(row.sale_unit_id) ?? null,
      bus_details: busMap.get(row.sale_unit_id) ?? null,
      ownership_history: custodyMap.get(row.sale_unit_id) ?? [],
    }));

    return NextResponse.json({
      passes,
      serverNow: nowRes.rows[0]?.now ?? new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
