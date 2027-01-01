import { NextResponse, type NextRequest } from "next/server";
import { setAccountStatus } from "@/lib/account-status";
import { requireAdmin } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { adminSellerDecisionSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const statusFilter = req.nextUrl.searchParams.get("status")?.trim() || "";
    const params: unknown[] = [];
    const whereSql =
      statusFilter && ["pending", "approved", "rejected"].includes(statusFilter)
        ? (params.push(statusFilter), `WHERE sp.verification_status = $1`)
        : "";

    const res = await query(
      `
      SELECT
        sp.*, u.full_name, u.email, u.phone, u.role, u.account_status,
        v.full_name AS verified_by_name
      FROM public.seller_profiles sp
      JOIN public.users u ON u.id = sp.user_id
      LEFT JOIN public.users v ON v.id = sp.verified_by
      ${whereSql}
      ORDER BY (sp.verification_status = 'pending') DESC, sp.created_at DESC
      LIMIT 100
      `,
      params
    );

    return NextResponse.json({ sellers: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * PATCH /api/admin/sellers
 * FR-SELLER-02: Approve, reject (mandatory reason), or suspend Seller KYC profile.
 */
export async function PATCH(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = adminSellerDecisionSchema.parse(body);

    if (
      parsed.action === "reject" &&
      (!parsed.rejection_reason || parsed.rejection_reason.trim().length < 3)
    ) {
      return NextResponse.json(
        { error: "A clear rejection reason (min 3 characters) is mandatory (FR-SELLER-02)." },
        { status: 400 }
      );
    }

    const updated = await withTransaction(
      async (client) => {
        const spRes = await client.query<{
          id: number;
          user_id: number;
          seller_type: string;
          business_name: string | null;
        }>(`SELECT id, user_id, seller_type, business_name FROM public.seller_profiles WHERE id = $1 FOR UPDATE`, [
          parsed.profile_id,
        ]);
        const sp = spRes.rows[0];
        if (!sp) {
          throw Object.assign(new Error("Seller KYC profile not found."), { httpStatus: 404 });
        }

        if (parsed.action === "approve") {
          const upd = await client.query(
            `
            UPDATE public.seller_profiles
            SET verification_status = 'approved',
                verified_by = $2,
                verified_at = NOW(),
                rejection_reason = NULL
            WHERE id = $1
            RETURNING *
            `,
            [sp.id, authRes.auth.user.id]
          );

          if (sp.seller_type === "individual_ticket_seller") {
            await client.query(
              `UPDATE public.users SET can_sell_individual = TRUE WHERE id = $1`,
              [sp.user_id]
            );
          } else {
            await client.query(
              `UPDATE public.users SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'seller' END WHERE id = $1`,
              [sp.user_id]
            );
          }

          await client.query(
            `
            INSERT INTO public.notifications (user_id, order_id, title, body, kind)
            VALUES ($1, NULL, 'Seller KYC Approved', $2, 'success')
            `,
            [
              sp.user_id,
              `Your Seller KYC for ${sp.business_name || sp.seller_type} has been approved. You may now create listings in Seller Studio.`,
            ]
          );

          return upd.rows[0];
        }

        if (parsed.action === "reject") {
          const upd = await client.query(
            `
            UPDATE public.seller_profiles
            SET verification_status = 'rejected',
                verified_by = $2,
                verified_at = NOW(),
                rejection_reason = $3
            WHERE id = $1
            RETURNING *
            `,
            [sp.id, authRes.auth.user.id, parsed.rejection_reason!.trim()]
          );

          // Rejecting a reseller must also end the access they switched on themselves
          if (sp.seller_type === "individual_ticket_seller") {
            await client.query(
              `UPDATE public.users SET can_sell_individual = FALSE WHERE id = $1`,
              [sp.user_id]
            );
          }

          await client.query(
            `
            INSERT INTO public.notifications (user_id, order_id, title, body, kind)
            VALUES ($1, NULL, 'Seller KYC Rejected', $2, 'warning')
            `,
            [
              sp.user_id,
              `Your Seller KYC application was rejected. Reason: ${parsed.rejection_reason!.trim()}. You may submit revised documents.`,
            ]
          );

          return upd.rows[0];
        }

        // suspend
        const userRes = await client.query<{ role: string; account_status: string }>(
          `SELECT role, account_status FROM public.users WHERE id = $1`,
          [sp.user_id]
        );
        if (userRes.rows[0]?.role === "admin") {
          throw Object.assign(new Error("Administrator accounts cannot be suspended here."), {
            httpStatus: 400,
          });
        }
        if (userRes.rows[0]?.account_status !== "active") {
          throw Object.assign(
            new Error(`This account is already ${userRes.rows[0]?.account_status}.`),
            { httpStatus: 409 }
          );
        }
        await setAccountStatus(client, {
          userId: sp.user_id,
          status: "suspended",
          adminId: authRes.auth.user.id,
          reason: parsed.rejection_reason?.trim() || "Suspended from seller review",
        });
        return sp;
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ seller: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
