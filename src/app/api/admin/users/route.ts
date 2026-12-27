import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin, revokeAllUserSessions } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { adminUserUpdateSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const roleFilter = req.nextUrl.searchParams.get("role")?.trim() || "";
    const statusFilter = req.nextUrl.searchParams.get("status")?.trim() || "";
    const params: unknown[] = [];
    const conds: string[] = [];

    if (roleFilter && ["buyer", "seller", "admin"].includes(roleFilter)) {
      params.push(roleFilter);
      conds.push(`u.role = $${params.length}`);
    }
    if (statusFilter && ["active", "suspended", "blocked"].includes(statusFilter)) {
      params.push(statusFilter);
      conds.push(`u.account_status = $${params.length}`);
    }

    const whereSql = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
    const res = await query(
      `
      SELECT
        u.id, u.full_name, u.email, u.phone, u.role, u.can_sell_individual,
        u.account_status, u.created_at, loc.city, loc.area,
        sp.seller_type, sp.business_name, sp.verification_status
      FROM public.users u
      LEFT JOIN public.locations loc ON loc.id = u.location_id
      LEFT JOIN public.seller_profiles sp ON sp.user_id = u.id
      ${whereSql}
      ORDER BY u.created_at DESC
      LIMIT 150
      `,
      params
    );

    return NextResponse.json({ users: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * PATCH /api/admin/users
 * FR-ADM-01: Update user account_status (active/suspended/blocked) & immediately revoke sessions when inactive.
 */
export async function PATCH(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = adminUserUpdateSchema.parse(body);

    if (parsed.user_id === authRes.auth.user.id && parsed.account_status !== "active") {
      return NextResponse.json(
        { error: "Administrators cannot suspend or block their own active account." },
        { status: 400 }
      );
    }

    const updated = await withTransaction(
      async (client) => {
        const res = await client.query(
          `
          UPDATE public.users
          SET account_status = $2
          WHERE id = $1
          RETURNING id, full_name, email, role, account_status, can_sell_individual
          `,
          [parsed.user_id, parsed.account_status]
        );
        if (!res.rows[0]) {
          throw Object.assign(new Error("User not found."), { httpStatus: 404 });
        }

        if (parsed.account_status !== "active") {
          await revokeAllUserSessions(parsed.user_id, client);
        }

        return res.rows[0];
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
