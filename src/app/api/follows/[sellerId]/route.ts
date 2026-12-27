import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ sellerId: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { sellerId: rawId } = await context.params;
    const sellerId = parsePositiveIntId(rawId);
    if (!sellerId) {
      return NextResponse.json({ error: "Invalid seller ID." }, { status: 400 });
    }

    await query(
      `DELETE FROM public.followed_sellers WHERE follower_id = $1 AND seller_id = $2`,
      [authRes.auth.user.id, sellerId]
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
