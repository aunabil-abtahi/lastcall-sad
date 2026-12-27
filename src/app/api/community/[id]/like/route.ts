import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";

/**
 * POST /api/community/[id]/like
 * FR-COMM-02: Idempotent like toggle backed by composite PK (post_id, user_id).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const { id: rawId } = await context.params;
    const postId = parsePositiveIntId(rawId);
    if (!postId) {
      return NextResponse.json({ error: "Invalid post ID." }, { status: 400 });
    }

    const existing = await query<{ post_id: number }>(
      `SELECT post_id FROM public.community_likes WHERE post_id = $1 AND user_id = $2`,
      [postId, authRes.auth.user.id]
    );

    let liked = false;
    if (existing.rows.length > 0) {
      await query(
        `DELETE FROM public.community_likes WHERE post_id = $1 AND user_id = $2`,
        [postId, authRes.auth.user.id]
      );
      liked = false;
    } else {
      await query(
        `INSERT INTO public.community_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [postId, authRes.auth.user.id]
      );
      liked = true;
    }

    const countRes = await query<{ count: number }>(
      `SELECT COUNT(*)::INT AS count FROM public.community_likes WHERE post_id = $1`,
      [postId]
    );

    return NextResponse.json({
      liked,
      like_count: Number(countRes.rows[0]?.count ?? 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
