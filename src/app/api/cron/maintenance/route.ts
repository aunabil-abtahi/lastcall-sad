import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweep } from "@/lib/maintenance";

function hasValidCronSecret(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return false;
  const authHeader = req.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const provided = match?.[1]?.trim();
  if (!provided) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * GET /api/cron/maintenance
 * Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`. No session fallback here,
 * because a GET must not change state for a signed-in browser.
 */
export async function GET(req: NextRequest) {
  try {
    if (!hasValidCronSecret(req)) {
      return NextResponse.json({ error: "Unauthorized.", code: "UNAUTHORIZED" }, { status: 401 });
    }
    const result = await runMaintenanceSweep();
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/cron/maintenance
 * Standalone scheduled maintenance sweep protected by CRON_SECRET bearer token or Admin session.
 */
export async function POST(req: NextRequest) {
  try {
    let actorId: number | null = null;
    if (!hasValidCronSecret(req)) {
      const adminRes = await requireAdmin(req, { csrf: true });
      if (adminRes.response) return adminRes.response;
      actorId = adminRes.auth.user.id;
    }

    const result = await runMaintenanceSweep(undefined, actorId);
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return handleApiError(err);
  }
}
