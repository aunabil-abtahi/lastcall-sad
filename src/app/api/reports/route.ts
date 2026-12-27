import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { Report } from "@/lib/types";
import { reportSchema } from "@/lib/validators";

/**
 * POST /api/reports
 * FR-ADMIN-01 & FR-ADMIN-05: Records abuse/fraud reports while blocking self-reporting
 * and strictly preserving the states of any Confirmed or Fulfilled orders!
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = reportSchema.parse(body);

    const uid = authRes.auth.user.id;
    let resolvedReportedUserId = parsed.reported_user_id ?? null;

    if (parsed.reported_user_id && parsed.reported_user_id === uid) {
      return NextResponse.json(
        { error: "You cannot report your own account (FR-ADMIN-01)." },
        { status: 400 }
      );
    }

    if (parsed.listing_id) {
      const lstRes = await query<{ seller_id: number }>(
        `SELECT seller_id FROM public.listings WHERE id = $1`,
        [parsed.listing_id]
      );
      const lst = lstRes.rows[0];
      if (!lst) {
        return NextResponse.json({ error: "Reported listing not found." }, { status: 404 });
      }
      if (lst.seller_id === uid) {
        return NextResponse.json(
          { error: "You cannot report your own listing (FR-ADMIN-01)." },
          { status: 400 }
        );
      }
      if (!resolvedReportedUserId) resolvedReportedUserId = lst.seller_id;
    }

    if (parsed.post_id) {
      const postRes = await query<{ author_id: number }>(
        `SELECT author_id FROM public.community_posts WHERE id = $1`,
        [parsed.post_id]
      );
      const post = postRes.rows[0];
      if (!post) {
        return NextResponse.json({ error: "Reported post not found." }, { status: 404 });
      }
      if (post.author_id === uid) {
        return NextResponse.json(
          { error: "You cannot report your own community post (FR-ADMIN-01)." },
          { status: 400 }
        );
      }
      if (!resolvedReportedUserId) resolvedReportedUserId = post.author_id;
    }

    const ins = await query<Report>(
      `
      INSERT INTO public.reports (
        reporter_id, reported_user_id, listing_id, post_id, report_reason, report_status
      )
      VALUES ($1, $2, $3, $4, $5, 'open')
      RETURNING *
      `,
      [
        uid,
        resolvedReportedUserId,
        parsed.listing_id ?? null,
        parsed.post_id ?? null,
        parsed.report_reason,
      ]
    );

    return NextResponse.json({ report: ins.rows[0] }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
