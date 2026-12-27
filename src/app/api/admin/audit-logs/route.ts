import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { AuditLog } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const table = req.nextUrl.searchParams.get("table")?.trim() || "";
    const limitRaw = Number(req.nextUrl.searchParams.get("limit") || 100);
    const limit = Math.min(250, Math.max(10, Number.isFinite(limitRaw) ? Math.floor(limitRaw) : 100));

    const params: unknown[] = [];
    const whereSql =
      table && ["listings", "sale_units", "seller_profiles"].includes(table)
        ? (params.push(table), `WHERE al.table_name = $1`)
        : "";
    params.push(limit);

    const res = await query<AuditLog>(
      `
      SELECT
        al.id, al.table_name, al.record_id, al.action,
        al.actor_id, u.full_name AS actor_name,
        al.old_data, al.new_data, al.changed_at
      FROM public.audit_logs al
      LEFT JOIN public.users u ON u.id = al.actor_id
      ${whereSql}
      ORDER BY al.changed_at DESC, al.id DESC
      LIMIT $${params.length}
      `,
      params
    );

    return NextResponse.json({ logs: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}
