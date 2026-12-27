import { NextResponse, type NextRequest } from "next/server";
import { requireSeller } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { EventRecord } from "@/lib/types";
import { createEventSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const upcomingOnly = req.nextUrl.searchParams.get("upcoming") !== "false";
    const mine = req.nextUrl.searchParams.get("mine") === "true";

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (upcomingOnly) {
      conditions.push(`e.event_status = 'upcoming' AND e.event_start_at > NOW()`);
    }

    if (mine) {
      const authRes = await requireSeller(req, { csrf: false });
      if (authRes.response) return authRes.response;
      params.push(authRes.auth.user.id);
      conditions.push(`e.organizer_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await query<EventRecord>(
      `
      SELECT e.id, e.organizer_id, COALESCE(sp.business_name, u.full_name) AS organizer_name,
             e.location_id, loc.city, loc.area, e.event_name, e.description,
             e.venue_name, e.event_start_at, e.event_status, e.created_at
      FROM public.events e
      JOIN public.users u ON u.id = e.organizer_id
      LEFT JOIN public.seller_profiles sp ON sp.user_id = e.organizer_id
      JOIN public.locations loc ON loc.id = e.location_id
      ${whereClause}
      ORDER BY e.event_start_at ASC
      `,
      params
    );

    return NextResponse.json({ events: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * FR-TCKT-01: Verified event_organizer (or admin) creates structured events.
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireSeller(req, {
      csrf: true,
      allowedTypes: ["event_organizer"],
      allowIndividual: false,
    });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = createEventSchema.parse(body);

    const created = await withTransaction(
      async (client) => {
        const ins = await client.query<EventRecord>(
          `
          INSERT INTO public.events (
            organizer_id, location_id, event_name, description, venue_name, event_start_at, event_status
          )
          VALUES ($1, $2, $3, $4, $5, $6, 'upcoming')
          RETURNING *
          `,
          [
            authRes.auth.user.id,
            parsed.location_id,
            parsed.event_name,
            parsed.description ?? null,
            parsed.venue_name,
            parsed.event_start_at,
          ]
        );
        return ins.rows[0];
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ event: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
