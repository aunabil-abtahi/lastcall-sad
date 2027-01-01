import { NextResponse, type NextRequest } from "next/server";
import { createSession, hashPassword, recordLoginAttempt, setSessionCookie } from "@/lib/auth";
import { rejectCrossSiteRequest } from "@/lib/csrf";
import { query, withTransaction } from "@/lib/db";
import { getClientIp, handleApiError } from "@/lib/http";
import type { User } from "@/lib/types";
import { registerSchema } from "@/lib/validators";

// High enough for a classroom or office sharing one address
const MAX_REGISTRATIONS_PER_HOUR = 30;

export async function POST(req: NextRequest) {
  try {
    const crossSite = rejectCrossSiteRequest(req);
    if (crossSite) return crossSite;

    const body = await req.json();
    const parsed = registerSchema.parse(body);

    const ip = getClientIp(req);
    const rateKey = ip ? `register:${ip}`.toLowerCase() : null;
    if (rateKey) {
      const recent = await query<{ count: number }>(
        `
        SELECT COUNT(*)::INT AS count
        FROM public.login_attempts
        WHERE identifier = $1 AND attempted_at > NOW() - INTERVAL '1 hour'
        `,
        [rateKey]
      );
      if (Number(recent.rows[0]?.count ?? 0) >= MAX_REGISTRATIONS_PER_HOUR) {
        return NextResponse.json(
          {
            error: "Too many new accounts from this network. Please try again in an hour.",
            code: "REGISTER_THROTTLED",
          },
          { status: 429, headers: { "Retry-After": "3600" } }
        );
      }
    }

    const passwordHash = await hashPassword(parsed.password);
    const normalizedPhone = parsed.phone && parsed.phone.trim().length > 0 ? parsed.phone.trim() : null;

    const result = await withTransaction(async (client) => {
      // Strictly force role = 'buyer' (FR-USER-01: public registration cannot grant seller/admin)
      const ins = await client.query<User>(
        `
        INSERT INTO public.users (
          full_name, email, phone, password_hash, role, can_sell_individual,
          location_id, terms_accepted, terms_version, terms_accepted_at, account_status
        )
        VALUES ($1, $2, $3, $4, 'buyer', FALSE, $5, TRUE, 'v0.2', NOW(), 'active')
        RETURNING id, full_name, email, phone, profile_picture_url, role,
                  can_sell_individual, location_id, terms_accepted, terms_version,
                  terms_accepted_at, account_status, created_at, updated_at
        `,
        [
          parsed.full_name,
          parsed.email,
          normalizedPhone,
          passwordHash,
          parsed.location_id ?? null,
        ]
      );

      const user = ins.rows[0];
      const session = await createSession(user.id, req, client);
      return { user, session };
    });

    // Stored as succeeded, so sign-ups never count towards the failed sign-in limit
    if (rateKey) await recordLoginAttempt(rateKey, ip, true);

    const response = NextResponse.json(
      {
        user: { ...result.user, seller_profile: null, location: null },
        csrfToken: result.session.csrfToken,
      },
      { status: 201 }
    );
    setSessionCookie(response, result.session.rawToken, result.session.maxAgeSeconds);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
