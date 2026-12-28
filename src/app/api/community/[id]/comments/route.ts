import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError, parsePositiveIntId } from "@/lib/http";
import { uploadPublicMedia } from "@/lib/storage";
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

    let rawBody: Record<string, unknown> = {};
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      const parentVal = fd.get("parent_id");
      rawBody = {
        content: fd.get("content"),
        parent_id:
          typeof parentVal === "string" && parentVal.trim().length > 0
            ? parentVal
            : undefined,
      };
      const file = fd.get("image_file");
      if (file instanceof File && file.size > 0) {
        const up = await uploadPublicMedia({
          buffer: Buffer.from(await file.arrayBuffer()),
          fileName: file.name,
          mimeType: file.type,
          folder: "community-comments",
        });
        rawBody.image_url = up.publicUrl;
      }
    } else {
      rawBody = (await req.json()) as Record<string, unknown>;
    }

    const parsed = communityCommentSchema.parse(rawBody);

    if (parsed.parent_id != null) {
      const parentCheck = await query<{ id: number }>(
        `SELECT id FROM public.community_comments WHERE id = $1 AND post_id = $2`,
        [parsed.parent_id, postId]
      );
      if (parentCheck.rows.length === 0) {
        return NextResponse.json(
          { error: "Parent comment not found on this post", code: "INVALID_PARENT_COMMENT" },
          { status: 400 }
        );
      }
    }

    const ins = await query<{ id: number; created_at: string }>(
      `
      INSERT INTO public.community_comments (post_id, parent_id, author_id, content, image_url)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, created_at
      `,
      [
        postId,
        parsed.parent_id ?? null,
        authRes.auth.user.id,
        parsed.content,
        parsed.image_url ?? null,
      ]
    );

    const comment: CommunityComment = {
      id: ins.rows[0].id,
      post_id: postId,
      parent_id: parsed.parent_id ?? null,
      author_id: authRes.auth.user.id,
      author_name: authRes.auth.user.full_name,
      author_role: authRes.auth.user.role,
      content: parsed.content,
      image_url: parsed.image_url ?? null,
      created_at: ins.rows[0].created_at,
      replies: [],
    };

    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
