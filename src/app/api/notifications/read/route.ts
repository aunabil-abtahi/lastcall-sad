import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";

export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    let body: { notification_id?: number; all?: boolean } = {};
    try {
      body = (await req.json()) as { notification_id?: number; all?: boolean };
    } catch {
      body = { all: true };
    }

    if (body.notification_id && Number.isInteger(Number(body.notification_id))) {
      await query(
        `UPDATE public.notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`,
        [Number(body.notification_id), authRes.auth.user.id]
      );
    } else {
      await query(
        `UPDATE public.notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
        [authRes.auth.user.id]
      );
    }

    const unreadRes = await query<{ count: number }>(
      `SELECT COUNT(*)::INT AS count FROM public.notifications WHERE user_id = $1 AND is_read = FALSE`,
      [authRes.auth.user.id]
    );

    return NextResponse.json({
      ok: true,
      unreadCount: Number(unreadRes.rows[0]?.count ?? 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
