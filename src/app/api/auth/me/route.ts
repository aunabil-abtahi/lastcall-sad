import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { isDatabaseConfigured, query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { AuthMeResponse } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      const payload: AuthMeResponse = {
        authenticated: false,
        user: null,
        csrfToken: null,
        unreadNotifications: 0,
        serverNow: new Date().toISOString(),
      };
      return NextResponse.json(payload);
    }

    const auth = await getAuthContext(req);
    if (!auth) {
      const payload: AuthMeResponse = {
        authenticated: false,
        user: null,
        csrfToken: null,
        unreadNotifications: 0,
        serverNow: new Date().toISOString(),
      };
      return NextResponse.json(payload);
    }

    const unreadRes = await query<{ count: number }>(
      `SELECT COUNT(*)::INT AS count FROM public.notifications WHERE user_id = $1 AND is_read = FALSE`,
      [auth.user.id]
    );

    const payload: AuthMeResponse = {
      authenticated: true,
      user: auth.user,
      csrfToken: auth.csrfToken,
      unreadNotifications: Number(unreadRes.rows[0]?.count ?? 0),
      serverNow: new Date().toISOString(),
    };
    return NextResponse.json(payload);
  } catch (err) {
    return handleApiError(err);
  }
}
