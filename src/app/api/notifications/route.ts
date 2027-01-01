import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { Notification } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const res = await query<Notification>(
      `
      SELECT id, user_id, order_id, title, body, kind, is_read, created_at
      FROM public.notifications
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 60
      `,
      [authRes.auth.user.id]
    );

    const unreadRes = await query<{ count: number }>(
      `SELECT COUNT(*)::INT AS count FROM public.notifications WHERE user_id = $1 AND is_read = FALSE`,
      [authRes.auth.user.id]
    );
    return NextResponse.json({
      notifications: res.rows,
      unreadCount: Number(unreadRes.rows[0]?.count ?? 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
