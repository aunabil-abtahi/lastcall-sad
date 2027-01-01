import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";

export const CSRF_HEADER_NAME = "x-csrf-token";

/**
 * Generates a cryptographically strong 256-bit hex CSRF token bound to a server session (NFR-SEC-07).
 */
export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Constant-time string comparison resistant to timing side-channel attacks.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Pure validator for session-bound CSRF token verification (usable in unit tests without HTTP/DB).
 */
export function verifyCsrfToken(
  expectedToken: string | null | undefined,
  providedToken: string | null | undefined
): boolean {
  if (!expectedToken || !providedToken) return false;
  const trimmedExpected = expectedToken.trim();
  const trimmedProvided = providedToken.trim();
  if (trimmedExpected.length < 16 || trimmedProvided.length < 16) return false;
  return timingSafeEqualStr(trimmedExpected, trimmedProvided);
}

/**
 * Sign-in and sign-up have no session yet, so no CSRF token. Browsers label cross-site requests,
 * which is enough to stop another website from signing a visitor in to an attacker's account.
 */
export function rejectCrossSiteRequest(req: NextRequest): NextResponse | null {
  if (req.headers.get("sec-fetch-site") !== "cross-site") return null;
  return NextResponse.json(
    { error: "This request came from another website and was blocked.", code: "CROSS_SITE" },
    { status: 403 }
  );
}

/**
 * Validates X-CSRF-Token header on state-changing requests.
 * Returns null when valid, or a 403 NextResponse when invalid/missing.
 */
export function validateCsrfRequest(
  req: NextRequest,
  expectedSessionToken: string
): NextResponse | null {
  const provided = req.headers.get(CSRF_HEADER_NAME);
  if (!verifyCsrfToken(expectedSessionToken, provided)) {
    return NextResponse.json(
      {
        error: "Invalid or missing CSRF token. Refresh the page and try again.",
        code: "CSRF_INVALID",
      },
      { status: 403 }
    );
  }
  return null;
}
