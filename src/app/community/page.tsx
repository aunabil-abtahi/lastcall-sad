"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Flag,
  Heart,
  History,
  ImagePlus,
  MessageSquare,
  PenSquare,
  ShieldCheck,
  Star,
  ThumbsUp,
  X,
} from "lucide-react";
import type {
  CommunityPost,
  CommunityTopic,
  LeaderboardRow,
  VendorSummary,
} from "@/lib/types";
import { formatBDT, formatRelativeTime, formatSellerRating } from "@/lib/format";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { ReportModal } from "@/components/ReportModal";
import { topicBadgeStyle } from "@/components/community-utils";
import {
  EmptyState,
  ErrorBanner,
  InlineFieldError,
  ListingGridSkeleton,
  SuccessToast,
} from "@/components/StateViews";

const TOPICS: { key: CommunityTopic | "all"; label: string }[] = [
  { key: "all", label: "All Topics" },
  { key: "food", label: "Food Rescue Tips" },
  { key: "bus", label: "Bus Transfers" },
  { key: "events", label: "Event Passes" },
  { key: "general", label: "General" },
  { key: "feedback", label: "Policy & Reviews" },
];

export default function CommunityHubPage() {
  const router = useRouter();
  const { authenticated, user, apiFetch } = useAuth();

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [vendors, setVendors] = useState<VendorSummary[]>([]);
  const [followedIds, setFollowedIds] = useState<Set<number>>(new Set());

  const [topic, setTopic] = useState<CommunityTopic | "all">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const latestRequestRef = useRef(0);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [newTopic, setNewTopic] = useState<CommunityTopic>("food");
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const clearSelectedImage = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview(null);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setCreateError("Please select a JPEG, PNG, or WebP image.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setCreateError("Image must be 4 MB or smaller.");
      e.target.value = "";
      return;
    }
    setCreateError(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  // Report modal target
  const [reportTarget, setReportTarget] = useState<CommunityPost | null>(null);

  const loadPosts = useCallback(async () => {
    // Only the newest request may fill the list, so a slow topic cannot replace the chosen one
    const requestId = ++latestRequestRef.current;
    setError(null);
    try {
      const qs = topic === "all" ? "" : `?topic=${topic}`;
      const data = await apiFetch<{ posts: CommunityPost[] }>(`/api/community${qs}`);
      if (requestId === latestRequestRef.current) setPosts(data.posts ?? []);
    } catch (err) {
      if (requestId !== latestRequestRef.current) return;
      setError(err instanceof ApiError ? err.message : "Could not load community discussions.");
    } finally {
      if (requestId === latestRequestRef.current) setLoading(false);
    }
  }, [apiFetch, topic]);

  const loadSidebar = useCallback(async () => {
    try {
      const lb = await apiFetch<{ leaderboard: LeaderboardRow[]; vendors: VendorSummary[] }>(
        "/api/leaderboard"
      );
      setLeaderboard(lb.leaderboard ?? []);
      setVendors(lb.vendors ?? []);
    } catch {
      // Optional sidebar
    }
    if (authenticated) {
      try {
        const f = await apiFetch<{ follows: { seller_id: number }[] }>("/api/follows");
        setFollowedIds(new Set((f.follows ?? []).map((row) => row.seller_id)));
      } catch {
        // Ignore
      }
    }
  }, [apiFetch, authenticated]);

  useEffect(() => {
    setLoading(true);
    void loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    void loadSidebar();
  }, [loadSidebar]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!authenticated) {
      router.push("/login?next=/community");
      return;
    }
    if (newTitle.trim().length < 4 || newContent.trim().length < 10) {
      setCreateError("Provide a title (4+ chars) and helpful body (10+ chars).");
      return;
    }

    setCreating(true);
    try {
      if (imageFile) {
        const fd = new FormData();
        fd.append("topic", newTopic);
        fd.append("title", newTitle.trim());
        fd.append("content", newContent.trim());
        fd.append("image_file", imageFile);
        await apiFetch("/api/community", {
          method: "POST",
          body: fd,
        });
      } else {
        await apiFetch("/api/community", {
          method: "POST",
          json: {
            topic: newTopic,
            title: newTitle.trim(),
            content: newContent.trim(),
          },
        });
      }
      setNewTitle("");
      setNewContent("");
      clearSelectedImage();
      setComposerOpen(false);
      setNotice("Your post is live.");
      await loadPosts();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "Failed to create post.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleLike = async (post: CommunityPost) => {
    setActionError(null);
    if (!authenticated) {
      router.push("/login?next=/community");
      return;
    }
    try {
      const res = await apiFetch<{ liked: boolean; like_count: number }>(
        `/api/community/${post.id}/like`,
        { method: "POST" }
      );
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, liked_by_me: res.liked, like_count: res.like_count }
            : p
        )
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not save your upvote.");
    }
  };

  const handleToggleFollow = async (sellerId: number) => {
    setActionError(null);
    if (!authenticated) {
      router.push("/login?next=/community");
      return;
    }
    const isFollowing = followedIds.has(sellerId);
    try {
      if (isFollowing) {
        await apiFetch(`/api/follows/${sellerId}`, { method: "DELETE" });
        setFollowedIds((prev) => {
          const next = new Set(prev);
          next.delete(sellerId);
          return next;
        });
      } else {
        await apiFetch("/api/follows", { method: "POST", json: { seller_id: sellerId } });
        setFollowedIds((prev) => new Set(prev).add(sellerId));
      }
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not update follow.");
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#0B7A57] uppercase">
            Community
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            Community Tips &amp; Questions
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Share pickup tips, ticket handover stories and questions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!authenticated) {
              router.push("/login?next=/community");
              return;
            }
            setComposerOpen((o) => !o);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] cursor-pointer"
        >
          {composerOpen ? <X className="h-4 w-4" /> : <PenSquare className="h-4 w-4" />}
          <span>{composerOpen ? "Close Composer" : "Start a Discussion"}</span>
        </button>
      </div>

      {notice && (
        <SuccessToast title={notice} onDismiss={() => setNotice(null)} />
      )}
      {actionError && <ErrorBanner message={actionError} />}

      {/* New Post Composer */}
      {composerOpen && (
        <form
          onSubmit={handleCreatePost}
          className="rounded-2xl border border-[#162040]/30 bg-white p-5 space-y-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#162040]">
              New Community Post
            </h2>
            <select
              aria-label="Discussion topic"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value as CommunityTopic)}
              className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#162040]"
            >
              <option value="food">Food Rescue Tips</option>
              <option value="bus">Bus Transfers</option>
              <option value="events">Event Passes</option>
              <option value="general">General</option>
              <option value="feedback">Policy &amp; Reviews</option>
            </select>
          </div>

          <div>
            <label htmlFor="post-title" className="block text-xs font-semibold text-[#162040]">
              Title
            </label>
            <input
              id="post-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Best closing-hour pastry rescues around Dhanmondi 27?"
              className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#162040]"
            />
          </div>

          <div>
            <label htmlFor="post-content" className="block text-xs font-semibold text-[#162040]">
              Details
            </label>
            <textarea
              id="post-content"
              rows={4}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Share counter locations, pickup timing tips, or handover notes..."
              className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#162040]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="post-image"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
              >
                <ImagePlus className="h-4 w-4 text-[#0B7A57]" aria-hidden="true" />
                <span>{imageFile ? "Change photo" : "Add photo (optional)"}</span>
              </label>
              <input
                id="post-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className="sr-only"
              />
              <span className="text-[11px] text-[#667085]">JPEG, PNG, or WebP · Max 4 MB</span>
              {imageFile && (
                <button
                  type="button"
                  onClick={clearSelectedImage}
                  className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Remove photo
                </button>
              )}
            </div>

            {imagePreview && (
              <div className="overflow-hidden rounded-xl border border-[#E5E0D6] bg-[#FAF8F5]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreview}
                  alt="Selected post preview"
                  className="max-h-56 w-full object-cover"
                />
              </div>
            )}
          </div>

          <InlineFieldError message={createError} />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="rounded-lg border border-[#E5E0D6] bg-white px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F2EFE9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-[#0B7A57] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096446] disabled:opacity-60 cursor-pointer"
            >
              {creating ? "Publishing..." : "Publish Post"}
            </button>
          </div>
        </form>
      )}

      {/* Topic Filter Pills */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {TOPICS.map((t) => {
          const active = topic === t.key;
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={active}
              onClick={() => setTopic(t.key)}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Posts Feed (Left 2 Columns) */}
        <div className="space-y-4 lg:col-span-2">
          {error ? (
            <ErrorBanner message={error} onRetry={() => void loadPosts()} />
          ) : loading ? (
            <ListingGridSkeleton count={3} columns={2} />
          ) : posts.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" />}
              title="No discussions in this topic yet"
              description="Start the first conversation about surplus pickups, intercity bus counter handovers, or concert passes across Bangladesh."
              actionLabel="Start a Discussion"
              onAction={() =>
                authenticated ? setComposerOpen(true) : router.push("/login?next=/community")
              }
            />
          ) : (
            posts.map((post) => {
              const badge = topicBadgeStyle(post.topic);
              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-all hover:border-[#162040]/35"
                >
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
                      {post.author_role === "admin" && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#162040] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Admin Note
                        </span>
                      )}
                      <span className="text-[#667085]">· {formatRelativeTime(post.created_at)}</span>
                    </div>

                    {post.is_edited && (
                      <Link
                        href={`/community/${post.id}#history`}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#667085] hover:text-[#162040]"
                      >
                        <History className="h-3 w-3" aria-hidden="true" />
                        <span>Edited · View History</span>
                      </Link>
                    )}
                  </div>

                  <Link href={`/community/${post.id}`} className="mt-3 block group">
                    <h2 className="font-display text-lg font-bold text-[#162040] group-hover:text-[#1E2954]">
                      {post.title}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#4B5563] line-clamp-3">
                      {post.content}
                    </p>
                    {post.image_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={post.image_url}
                        alt={post.title}
                        className="mt-3 max-h-72 w-full rounded-xl border border-[#E5E0D6] object-cover"
                      />
                    )}
                  </Link>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D6] pt-3 text-xs">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post)}
                        className={`inline-flex items-center gap-1.5 font-semibold transition-colors cursor-pointer ${
                          post.liked_by_me
                            ? "text-[#0B7A57]"
                            : "text-[#4B5563] hover:text-[#162040]"
                        }`}
                      >
                        <ThumbsUp
                          className={`h-3.5 w-3.5 ${post.liked_by_me ? "fill-[#0B7A57]" : ""}`}
                          aria-hidden="true"
                        />
                        <span className="font-mono tabular-nums">{post.like_count}</span>
                        <span>Upvotes</span>
                      </button>

                      <Link
                        href={`/community/${post.id}`}
                        className="inline-flex items-center gap-1.5 font-medium text-[#4B5563] hover:text-[#162040]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono tabular-nums">{post.comment_count}</span>
                        <span>Comments</span>
                      </Link>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setReportTarget(post)}
                        className="inline-flex items-center gap-1 text-[#667085] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Report</span>
                      </button>
                      <Link
                        href={`/community/${post.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#162040] hover:underline"
                      >
                        <span>Read thread</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Right Sidebar: Leaderboard Widget + Verified Vendors */}
        <aside className="space-y-5">
          {/* Bangladesh Food Savings Leaderboard Widget */}
          <div className="overflow-hidden rounded-2xl border border-[#E5E0D6] bg-white">
            <div className="flex items-center justify-between bg-[#162040] px-4 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#F5B942]" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold">Food Savings Leaderboard</h2>
              </div>
              <Link href="/leaderboard" className="text-[11px] font-semibold text-white/80 hover:text-white">
                Full Rank →
              </Link>
            </div>

            <div className="divide-y divide-[#E5E0D6]">
              {leaderboard.length === 0 ? (
                <p className="p-4 text-xs text-[#667085]">
                  Nobody yet. Collect a food order to appear here.
                </p>
              ) : (
                leaderboard.slice(0, 5).map((row) => (
                  <div
                    key={row.buyer_id}
                    className={`flex items-center justify-between gap-2 px-4 py-3 text-xs ${
                      row.rank === 1 ? "bg-[#E9F7F1]/60" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          row.rank === 1 ? "text-[#0B7A57]" : "text-[#667085]"
                        }`}
                      >
                        #{String(row.rank).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#162040]">{row.buyer_name}</p>
                        <p className="font-mono text-[11px] text-[#667085] tabular-nums">
                          {row.rescued_units} {row.rescued_units === 1 ? "meal" : "meals"} rescued
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-[#0B7A57] tabular-nums">
                      {formatBDT(row.total_saved_minor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Top Verified Vendors */}
          {vendors.length > 0 && (
            <div className="rounded-2xl border border-[#E5E0D6] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#162040]">
                  Top Sellers
                </h2>
                <span className="text-[11px] font-medium text-[#0B7A57]">KYC Verified</span>
              </div>

              <div className="divide-y divide-[#E5E0D6]">
                {vendors.slice(0, 4).map((v) => {
                  const isFollowing = followedIds.has(v.seller_id);
                  return (
                    <div
                      key={v.seller_id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#162040]">
                          {v.business_name}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-[#667085] tabular-nums">
                          <Star className="h-3 w-3 fill-[#C97A10] text-[#C97A10]" aria-hidden="true" />
                          <span>
                            {formatSellerRating(v.average_rating, v.review_count) ?? "No ratings yet"}
                          </span>
                          <span>· {v.total_units_sold} sold</span>
                        </p>
                      </div>
                      {user?.id !== v.seller_id && (
                      <button
                        type="button"
                        onClick={() => handleToggleFollow(v.seller_id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          isFollowing
                            ? "border-[#0B7A57]/30 bg-[#E9F7F1] text-[#0B7A57]"
                            : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
                        }`}
                      >
                        <Heart
                          className={`h-3 w-3 ${isFollowing ? "fill-[#0B7A57]" : ""}`}
                          aria-hidden="true"
                        />
                        <span>{isFollowing ? "Following" : "Follow"}</span>
                      </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      <ReportModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetLabel={reportTarget ? `Community Post: ${reportTarget.title}` : ""}
        postId={reportTarget?.id}
        reportedUserId={reportTarget?.author_id}
      />
    </div>
  );
}
