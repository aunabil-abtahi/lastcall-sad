import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, requireAuth, revokeSessionByRawToken } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

/**
 * Revokes the active server-side session immediately (NFR-SEC-09).
 * Strictly enforces session-bound CSRF validation on logout (NFR-SEC-07).
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    await revokeSessionByRawToken(authRes.auth.rawToken);

    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
