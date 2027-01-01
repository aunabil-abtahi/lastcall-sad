"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CornerDownRight,
  Edit3,
  Flag,
  History,
  ImagePlus,
  MessageSquare,
  Send,
  ShieldCheck,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import type { CommunityComment, CommunityPost, CommunityTopic } from "@/lib/types";
import { formatDhakaDateTime, formatRelativeTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { useConfirm } from "@/components/useConfirm";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
import { ReportModal } from "@/components/ReportModal";
import { topicBadgeStyle } from "@/components/community-utils";
import {
  DetailSkeleton,
  ErrorBanner,
  InlineFieldError,
  SuccessToast,
} from "@/components/StateViews";

export default function CommunityThreadDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { authenticated, user, apiFetch } = useAuth();

  const [post, setPost] = useState<CommunityPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit post state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editTopic, setEditTopic] = useState<CommunityTopic>("food");
  const [savingEdit, setSavingEdit] = useState(false);

  // Edit history drawer toggle
  const [showHistory, setShowHistory] = useState(false);

  // Comment & reply state
  const [commentText, setCommentText] = useState("");
  const [commentImageFile, setCommentImageFile] = useState<File | null>(null);
  const [commentImagePreview, setCommentImagePreview] = useState<string | null>(null);
  const [replyToId, setReplyToId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyImageFile, setReplyImageFile] = useState<File | null>(null);
  const [replyImagePreview, setReplyImagePreview] = useState<string | null>(null);
  const [commenting, setCommenting] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    return () => {
      if (commentImagePreview) URL.revokeObjectURL(commentImagePreview);
    };
  }, [commentImagePreview]);

  useEffect(() => {
    return () => {
      if (replyImagePreview) URL.revokeObjectURL(replyImagePreview);
    };
  }, [replyImagePreview]);

  const clearCommentImage = () => {
    if (commentImagePreview) URL.revokeObjectURL(commentImagePreview);
    setCommentImageFile(null);
    setCommentImagePreview(null);
  };

  const clearReplyImage = () => {
    if (replyImagePreview) URL.revokeObjectURL(replyImagePreview);
    setReplyImageFile(null);
    setReplyImagePreview(null);
  };

  const validateAndPickImage = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "comment" | "reply"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setCommentError("Please select a JPEG, PNG, or WebP image.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setCommentError("Image must be 4 MB or smaller.");
      e.target.value = "";
      return;
    }
    setCommentError(null);
    const nextUrl = URL.createObjectURL(file);
    if (kind === "comment") {
      if (commentImagePreview) URL.revokeObjectURL(commentImagePreview);
      setCommentImageFile(file);
      setCommentImagePreview(nextUrl);
    } else {
      if (replyImagePreview) URL.revokeObjectURL(replyImagePreview);
      setReplyImageFile(file);
      setReplyImagePreview(nextUrl);
    }
  };

  const loadPost = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ post: CommunityPost }>(`/api/community/${params.id}`);
      setPost(data.post);
      setEditTitle(data.post.title);
      setEditContent(data.post.content);
      setEditTopic(data.post.topic);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load this discussion.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, params.id]);

  useEffect(() => {
    setLoading(true);
    void loadPost();
  }, [loadPost]);

  const handleToggleLike = async () => {
    if (!post) return;
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(`/community/${post.id}`)}`);
      return;
    }
    try {
      const res = await apiFetch<{ liked: boolean; like_count: number }>(
        `/api/community/${post.id}/like`,
        { method: "POST" }
      );
      setPost((prev) =>
        prev ? { ...prev, liked_by_me: res.liked, like_count: res.like_count } : prev
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not save your upvote.");
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post) return;
    setSavingEdit(true);
    setActionError(null);
    try {
      await apiFetch(`/api/community/${post.id}`, {
        method: "PATCH",
        json: {
          title: editTitle.trim(),
          content: editContent.trim(),
          topic: editTopic,
        },
      });
      setEditing(false);
      setNotice("Post updated. The earlier version is in the edit history.");
      await loadPost();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to save edits.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePost = async () => {
    if (!post) return;
    const accepted = await confirm({
      title: "Delete this post?",
      message: "The post and its comments will disappear. This cannot be undone.",
      confirmLabel: "Delete post",
      danger: true,
    });
    if (!accepted) return;
    setActionError(null);
    try {
      await apiFetch(`/api/community/${post.id}`, { method: "DELETE" });
      router.push("/community");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not delete post.");
    }
  };

  const handleSubmitComment = async (parentId: number | null) => {
    if (!post) return;
    setCommentError(null);
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(`/community/${post.id}`)}`);
      return;
    }
    const text = (parentId ? replyText : commentText).trim();
    const attachedFile = parentId ? replyImageFile : commentImageFile;
    if (text.length < 2) {
      setCommentError("Enter at least 2 characters for your comment.");
      return;
    }
    setCommenting(true);
    try {
      if (attachedFile) {
        const fd = new FormData();
        fd.append("content", text);
        if (parentId) fd.append("parent_id", String(parentId));
        fd.append("image_file", attachedFile);
        await apiFetch(`/api/community/${post.id}/comments`, {
          method: "POST",
          body: fd,
        });
      } else {
        await apiFetch(`/api/community/${post.id}/comments`, {
          method: "POST",
          json: {
            content: text,
            parent_id: parentId ?? undefined,
          },
        });
      }
      if (parentId) {
        setReplyText("");
        clearReplyImage();
        setReplyToId(null);
      } else {
        setCommentText("");
        clearCommentImage();
      }
      await loadPost();
    } catch (err) {
      setCommentError(err instanceof ApiError ? err.message : "Failed to post comment.");
    } finally {
      setCommenting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <DetailSkeleton />
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-4">
        <Link
          href="/community"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#162040]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Community</span>
        </Link>
        <ErrorBanner message={error ?? "Discussion not found."} onRetry={() => void loadPost()} />
      </div>
    );
  }

  const badge = topicBadgeStyle(post.topic);
  const canEdit = user?.id === post.author_id || user?.role === "admin";
  const comments: CommunityComment[] = post.comments ?? [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <Link
        href="/community"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#162040]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Community</span>
      </Link>

      {confirmDialog}
      {notice && <SuccessToast title={notice} onDismiss={() => setNotice(null)} />}
      {actionError && <ErrorBanner message={actionError} />}

      {/* Main Post Card */}
      <article className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 font-semibold ${badge.classes}`}>
              {badge.label}
            </span>
            <span className="font-semibold text-[#162040]">{post.author_name}</span>
            {post.author_role === "seller" && (
              <span className="inline-flex items-center gap-1 rounded bg-[#E9F7F1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0B7A57]">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Seller
              </span>
            )}
            <span className="text-[#667085]">· {formatDhakaDateTime(post.created_at)}</span>
          </div>

          <div className="flex items-center gap-2">
            {post.is_edited && (
              <button
                type="button"
                id="history"
                onClick={() => setShowHistory((h) => !h)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
              >
                <History className="h-3 w-3" aria-hidden="true" />
                <span>{showHistory ? "Hide History" : `Edit History (${post.edits?.length ?? 0})`}</span>
              </button>
            )}

            {canEdit && !editing && (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeletePost}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DC2626]/35 bg-[#FDECEC] px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-[#FAD6D6] cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        </div>

        {editing ? (
          <form onSubmit={handleSaveEdit} className="space-y-3 border-t border-[#E5E0D6] pt-4">
            <select
              aria-label="Topic"
              value={editTopic}
              onChange={(e) => setEditTopic(e.target.value as CommunityTopic)}
              className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#162040]"
            >
              <option value="food">Food Rescue Tips</option>
              <option value="bus">Bus Transfers</option>
              <option value="events">Event Passes</option>
              <option value="general">General</option>
              <option value="feedback">Policy &amp; Reviews</option>
            </select>
            <input
              type="text"
              aria-label="Title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-lg border border-[#E5E0D6] px-3 py-2 text-sm font-semibold text-[#162040]"
            />
            <textarea
              rows={5}
              aria-label="Post text"
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full rounded-lg border border-[#E5E0D6] px-3 py-2 text-sm text-[#111827]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditTitle(post.title);
                  setEditContent(post.content);
                  setEditTopic(post.topic);
                  setActionError(null);
                  setEditing(false);
                }}
                className="rounded-lg border border-[#E5E0D6] px-4 py-2 text-xs font-semibold text-[#4B5563] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-lg bg-[#162040] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2954] cursor-pointer"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold text-[#162040]">{post.title}</h1>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#374151]">
              {post.content}
            </p>
            {post.image_url && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={post.image_url}
                alt={post.title}
                className="max-h-[480px] w-full rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] object-contain"
              />
            )}
          </>
        )}

        {/* Edit History Drawer */}
        {showHistory && post.edits && post.edits.length > 0 && (
          <div className="rounded-xl border border-[#C97A10]/35 bg-[#FEF6E6] p-4 space-y-3">
            <p className="font-mono text-xs font-bold text-[#8A5106] uppercase">
              Archived Edit Revisions
            </p>
            {post.edits.map((ed) => (
              <div
                key={ed.id}
                className="rounded-lg border border-[#C97A10]/25 bg-white p-3 text-xs space-y-1"
              >
                <p className="font-mono text-[11px] text-[#667085]">
                  Archived at {formatDhakaDateTime(ed.edited_at)} · Topic: {ed.old_topic}
                </p>
                <p className="font-semibold text-[#162040]">{ed.old_title}</p>
                <p className="text-[#4B5563]">{ed.old_content}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between border-t border-[#E5E0D6] pt-4 text-xs">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleToggleLike}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                post.liked_by_me
                  ? "border-[#0B7A57]/35 bg-[#E9F7F1] text-[#0B7A57]"
                  : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
              }`}
            >
              <ThumbsUp
                className={`h-3.5 w-3.5 ${post.liked_by_me ? "fill-[#0B7A57]" : ""}`}
                aria-hidden="true"
              />
              <span className="font-mono tabular-nums">{post.like_count}</span>
              <span>{post.liked_by_me ? "Upvoted" : "Upvote"}</span>
            </button>

            <span className="inline-flex items-center gap-1.5 text-[#4B5563]">
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{post.comment_count}</span> Comments
            </span>
          </div>

          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1 text-[#667085] hover:text-[#B91C1C] cursor-pointer"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Report Post</span>
          </button>
        </div>
      </article>

      {/* Comment Composer & Nested Comments */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-5">
        <h2 className="font-display text-lg font-bold text-[#162040]">
          Comments ({post.comment_count})
        </h2>

        <div className="space-y-2">
          <textarea
            rows={3}
            aria-label="Your comment"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={
              authenticated
                ? "Add a helpful pickup note or handover tip..."
                : "Sign in to join the Bangladesh community discussion..."
            }
            className="w-full rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040] focus:bg-white"
          />
          <InlineFieldError message={commentError} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="comment-image"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5 text-[#0B7A57]" aria-hidden="true" />
                <span>{commentImageFile ? "Change photo" : "Add photo"}</span>
              </label>
              <input
                id="comment-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => validateAndPickImage(e, "comment")}
                className="sr-only"
              />
              {commentImageFile && (
                <button
                  type="button"
                  onClick={clearCommentImage}
                  className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Remove photo
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={commenting}
              onClick={() => handleSubmitComment(null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#162040] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{commenting ? "Posting..." : "Post Comment"}</span>
            </button>
          </div>
          {commentImagePreview && (
            <div className="overflow-hidden rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={commentImagePreview}
                alt="Comment attachment preview"
                className="max-h-48 rounded-lg object-cover"
              />
            </div>
          )}
        </div>

        <div className="space-y-4 border-t border-[#E5E0D6] pt-4">
          {comments.length === 0 ? (
            <p className="text-sm text-[#667085]">No comments yet. Be the first to reply.</p>
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className="space-y-3">
                <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#162040]">{comment.author_name}</span>
                      {comment.author_role === "seller" && (
                        <span className="rounded bg-[#E9F7F1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0B7A57]">
                          Seller
                        </span>
                      )}
                      {comment.author_role === "admin" && (
                        <span className="rounded bg-[#162040] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Admin
                        </span>
                      )}
                      <span className="text-[#667085]">
                        · {formatRelativeTime(comment.created_at)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setReplyToId((curr) => (curr === comment.id ? null : comment.id))
                      }
                      className="font-semibold text-[#162040] hover:underline cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                  <p className="mt-2 text-sm text-[#374151]">{comment.content}</p>
                  {comment.image_url && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={comment.image_url}
                      alt={`Attachment by ${comment.author_name}`}
                      className="mt-2 max-h-64 rounded-lg border border-[#E5E0D6] object-cover"
                    />
                  )}

                  {replyToId === comment.id && (
                    <div className="mt-3 space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Reply to ${comment.author_name}...`}
                          className="flex-1 rounded-lg border border-[#E5E0D6] bg-white px-3 py-1.5 text-xs text-[#111827]"
                        />
                        <label
                          htmlFor={`reply-image-${comment.id}`}
                          className="inline-flex items-center justify-center rounded-lg border border-[#E5E0D6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
                          title="Attach photo"
                        >
                          <ImagePlus className="h-3.5 w-3.5 text-[#0B7A57]" aria-hidden="true" />
                        </label>
                        <input
                          id={`reply-image-${comment.id}`}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => validateAndPickImage(e, "reply")}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          disabled={commenting}
                          onClick={() => handleSubmitComment(comment.id)}
                          className="rounded-lg bg-[#162040] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E2954] cursor-pointer"
                        >
                          Send
                        </button>
                      </div>
                      {replyImagePreview && (
                        <div className="flex items-start gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={replyImagePreview}
                            alt="Reply attachment preview"
                            className="max-h-32 rounded-lg border border-[#E5E0D6] object-cover"
                          />
                          <button
                            type="button"
                            onClick={clearReplyImage}
                            className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                          >
                            Remove photo
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Nested Replies */}
                {comment.replies && comment.replies.length > 0 && (
                  <div className="ml-5 space-y-2.5 border-l-2 border-[#E5E0D6] pl-4">
                    {comment.replies.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-xl border border-[#E5E0D6] bg-white p-3.5"
                      >
                        <div className="flex items-center gap-2 text-xs">
                          <CornerDownRight className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                          <span className="font-semibold text-[#162040]">{reply.author_name}</span>
                          {reply.author_role === "seller" && (
                            <span className="rounded bg-[#E9F7F1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0B7A57]">
                              Seller
                            </span>
                          )}
                          <span className="text-[#667085]">
                            · {formatRelativeTime(reply.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-[#374151]">{reply.content}</p>
                        {reply.image_url && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={reply.image_url}
                            alt={`Attachment by ${reply.author_name}`}
                            className="mt-2 max-h-64 rounded-lg border border-[#E5E0D6] object-cover"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetLabel={`Community Post: ${post.title}`}
        postId={post.id}
        reportedUserId={post.author_id}
      />
    </div>
  );
}
