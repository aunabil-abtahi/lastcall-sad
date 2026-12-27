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

    const unreadCount = res.rows.filter((n) => !n.is_read).length;
    return NextResponse.json({ notifications: res.rows, unreadCount });
  } catch (err) {
    return handleApiError(err);
  }
}
