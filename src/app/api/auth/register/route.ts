import { NextResponse, type NextRequest } from "next/server";
import { createSession, hashPassword, setSessionCookie } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { User } from "@/lib/types";
import { registerSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.parse(body);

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
