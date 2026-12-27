import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import type { CommunityComment } from "@/lib/types";
import { communityCommentSchema } from "@/lib/validators";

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

    const body = await req.json();
    const parsed = communityCommentSchema.parse(body);

    const ins = await query<{ id: number; created_at: string }>(
      `
      INSERT INTO public.community_comments (post_id, parent_id, author_id, content)
      VALUES ($1, $2, $3, $4)
      RETURNING id, created_at
      `,
      [postId, parsed.parent_id ?? null, authRes.auth.user.id, parsed.content]
    );

    const comment: CommunityComment = {
      id: ins.rows[0].id,
      post_id: postId,
      parent_id: parsed.parent_id ?? null,
      author_id: authRes.auth.user.id,
      author_name: authRes.auth.user.full_name,
      author_role: authRes.auth.user.role,
      content: parsed.content,
      created_at: ins.rows[0].created_at,
      replies: [],
    };

    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
