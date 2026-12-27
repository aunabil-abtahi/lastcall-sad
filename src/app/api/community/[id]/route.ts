import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, requireAuth } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import type { CommunityComment, CommunityPost, CommunityPostEdit } from "@/lib/types";
import { communityPostSchema } from "@/lib/validators";

function buildCommentTree(flat: CommunityComment[]): CommunityComment[] {
  const byId = new Map<number, CommunityComment>();
  for (const c of flat) {
    byId.set(c.id, { ...c, replies: [] });
  }
  const roots: CommunityComment[] = [];
  for (const c of byId.values()) {
    if (c.parent_id && byId.has(c.parent_id)) {
      byId.get(c.parent_id)!.replies!.push(c);
    } else {
      roots.push(c);
    }
  }
  return roots;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const postId = parsePositiveIntId(rawId);
    if (!postId) {
      return NextResponse.json({ error: "Invalid post ID." }, { status: 400 });
    }

    const auth = await getAuthContext(req);
    const uid = auth?.user.id ?? 0;

    const [postRes, commentsRes, editsRes] = await Promise.all([
      query<CommunityPost>(
        `
        SELECT
          p.id, p.author_id, u.full_name AS author_name, u.role AS author_role,
          p.topic, p.title, p.content, p.image_url, p.is_edited,
          p.created_at, p.updated_at,
          (SELECT COUNT(*)::INT FROM public.community_likes cl WHERE cl.post_id = p.id) AS like_count,
          (SELECT COUNT(*)::INT FROM public.community_comments cc WHERE cc.post_id = p.id) AS comment_count,
          EXISTS (
            SELECT 1 FROM public.community_likes cl WHERE cl.post_id = p.id AND cl.user_id = $2
          ) AS liked_by_me
        FROM public.community_posts p
        JOIN public.users u ON u.id = p.author_id
        WHERE p.id = $1
        LIMIT 1
        `,
        [postId, uid]
      ),
      query<CommunityComment>(
        `
        SELECT cc.id, cc.post_id, cc.parent_id, cc.author_id,
               u.full_name AS author_name, u.role AS author_role,
               cc.content, cc.image_url, cc.created_at
        FROM public.community_comments cc
        JOIN public.users u ON u.id = cc.author_id
        WHERE cc.post_id = $1
        ORDER BY cc.created_at ASC, cc.id ASC
        `,
        [postId]
      ),
      query<CommunityPostEdit>(
        `
        SELECT id, post_id, old_title, old_content, old_topic, edited_at
        FROM public.community_post_edits
        WHERE post_id = $1
        ORDER BY edited_at DESC
        `,
        [postId]
      ),
    ]);

    const post = postRes.rows[0];
    if (!post) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    post.comments = buildCommentTree(commentsRes.rows);
    post.edits = editsRes.rows;

    return NextResponse.json({ post });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * PATCH /api/community/[id]
 * FR-COMM-03: Preserves prior post revision in community_post_edits and marks is_edited = true.
 */
export async function PATCH(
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
    const parsed = communityPostSchema.parse(body);

    const updated = await withTransaction(
      async (client) => {
        const curRes = await client.query<{
          id: number;
          author_id: number;
          topic: string;
          title: string;
          content: string;
        }>(`SELECT id, author_id, topic, title, content FROM public.community_posts WHERE id = $1 FOR UPDATE`, [
          postId,
        ]);
        const cur = curRes.rows[0];
        if (!cur) {
          throw Object.assign(new Error("Post not found."), { httpStatus: 404 });
        }
        if (cur.author_id !== authRes.auth.user.id && authRes.auth.user.role !== "admin") {
          throw Object.assign(new Error("Forbidden."), { httpStatus: 403 });
        }

        // Preserve revision history (FR-COMM-03)
        await client.query(
          `
          INSERT INTO public.community_post_edits (post_id, old_title, old_content, old_topic)
          VALUES ($1, $2, $3, $4)
          `,
          [cur.id, cur.title, cur.content, cur.topic]
        );

        await client.query(
          `
          UPDATE public.community_posts
          SET topic = $2, title = $3, content = $4, is_edited = TRUE
          WHERE id = $1
          `,
          [cur.id, parsed.topic, parsed.title, parsed.content]
        );

        const upd = await client.query<CommunityPost>(
          `
          SELECT
            p.id, p.author_id, u.full_name AS author_name, u.role AS author_role,
            p.topic, p.title, p.content, p.image_url, p.is_edited,
            p.created_at, p.updated_at,
            (SELECT COUNT(*)::INT FROM public.community_likes cl WHERE cl.post_id = p.id) AS like_count,
            (SELECT COUNT(*)::INT FROM public.community_comments cc WHERE cc.post_id = p.id) AS comment_count,
            EXISTS (
              SELECT 1 FROM public.community_likes cl WHERE cl.post_id = p.id AND cl.user_id = $2
            ) AS liked_by_me
          FROM public.community_posts p
          JOIN public.users u ON u.id = p.author_id
          WHERE p.id = $1
          LIMIT 1
          `,
          [cur.id, authRes.auth.user.id]
        );
        return upd.rows[0];
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({ post: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * DELETE /api/community/[id]
 * FR-COMM-04: Author or admin deletes post (ON DELETE CASCADE removes comments, likes, edits).
 */
export async function DELETE(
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

    const curRes = await query<{ author_id: number }>(
      `SELECT author_id FROM public.community_posts WHERE id = $1`,
      [postId]
    );
    const cur = curRes.rows[0];
    if (!cur) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    if (cur.author_id !== authRes.auth.user.id && authRes.auth.user.role !== "admin") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    await query(`DELETE FROM public.community_posts WHERE id = $1`, [postId]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
