import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { UserPreference } from "@/lib/types";
import { preferencesSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const res = await query<UserPreference>(
      `
      SELECT user_id, preferred_category, preferred_city, preferred_area, updated_at
      FROM public.user_preferences
      WHERE user_id = $1
      `,
      [authRes.auth.user.id]
    );

    const preference: UserPreference = res.rows[0] ?? {
      user_id: authRes.auth.user.id,
      preferred_category: null,
      preferred_city: null,
      preferred_area: null,
    };
    return NextResponse.json({ preference });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = preferencesSchema.parse(body);

    const res = await query<UserPreference>(
      `
      INSERT INTO public.user_preferences (
        user_id, preferred_category, preferred_city, preferred_area
      )
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id) DO UPDATE
        SET preferred_category = EXCLUDED.preferred_category,
            preferred_city = EXCLUDED.preferred_city,
            preferred_area = EXCLUDED.preferred_area,
            updated_at = NOW()
      RETURNING user_id, preferred_category, preferred_city, preferred_area, updated_at
      `,
      [
        authRes.auth.user.id,
        parsed.preferred_category ?? null,
        parsed.preferred_city || null,
        parsed.preferred_area || null,
      ]
    );

    return NextResponse.json({ preference: res.rows[0] });
  } catch (err) {
    return handleApiError(err);
  }
}
