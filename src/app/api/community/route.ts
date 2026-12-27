import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, requireAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { uploadPublicMedia } from "@/lib/storage";
import type { CommunityPost } from "@/lib/types";
import { communityPostSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const topic = req.nextUrl.searchParams.get("topic")?.trim() || "";
    const uid = auth?.user.id ?? 0;

    const params: unknown[] = [uid];
    const conds: string[] = [];
    if (topic && ["food", "events", "bus", "general", "feedback"].includes(topic)) {
      params.push(topic);
      conds.push(`p.topic = $${params.length}`);
    }

    const whereSql = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
    const res = await query<CommunityPost>(
      `
      SELECT
        p.id, p.author_id, u.full_name AS author_name, u.role AS author_role,
        p.topic, p.title, p.content, p.image_url, p.is_edited,
        p.created_at, p.updated_at,
        (SELECT COUNT(*)::INT FROM public.community_likes cl WHERE cl.post_id = p.id) AS like_count,
        (SELECT COUNT(*)::INT FROM public.community_comments cc WHERE cc.post_id = p.id) AS comment_count,
        EXISTS (
          SELECT 1 FROM public.community_likes cl WHERE cl.post_id = p.id AND cl.user_id = $1
        ) AS liked_by_me
      FROM public.community_posts p
      JOIN public.users u ON u.id = p.author_id
      ${whereSql}
      ORDER BY p.created_at DESC
      LIMIT 60
      `,
      params
    );

    return NextResponse.json({ posts: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    let rawBody: Record<string, unknown> = {};
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      rawBody = {
        topic: fd.get("topic") || "general",
        title: fd.get("title"),
        content: fd.get("content"),
      };
      const file = fd.get("image_file");
      if (file instanceof File && file.size > 0) {
        const up = await uploadPublicMedia({
          buffer: Buffer.from(await file.arrayBuffer()),
          fileName: file.name,
          mimeType: file.type,
          folder: "community",
        });
        rawBody.image_url = up.publicUrl;
      }
    } else {
      rawBody = (await req.json()) as Record<string, unknown>;
    }

    const parsed = communityPostSchema.parse(rawBody);
    const ins = await query<{ id: number; created_at: string; updated_at: string }>(
      `
      INSERT INTO public.community_posts (author_id, topic, title, content, image_url)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, created_at, updated_at
      `,
      [
        authRes.auth.user.id,
        parsed.topic,
        parsed.title,
        parsed.content,
        parsed.image_url ?? null,
      ]
    );

    const post: CommunityPost = {
      id: ins.rows[0].id,
      author_id: authRes.auth.user.id,
      author_name: authRes.auth.user.full_name,
      author_role: authRes.auth.user.role,
      topic: parsed.topic,
      title: parsed.title,
      content: parsed.content,
      image_url: parsed.image_url ?? null,
      is_edited: false,
      like_count: 0,
      comment_count: 0,
      liked_by_me: false,
      created_at: ins.rows[0].created_at,
      updated_at: ins.rows[0].updated_at,
    };

    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
