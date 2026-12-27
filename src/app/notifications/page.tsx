"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, CheckCheck, CheckCircle2, MailOpen } from "lucide-react";
import type { Notification } from "@/lib/types";
import { formatDhakaDateTime, formatRelativeTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  EmptyState,
  ErrorBanner,
  ListingGridSkeleton,
  SuccessToast,
} from "@/components/StateViews";

export default function NotificationsPage() {
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch, setUnreadNotifications } = useAuth();

  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ notifications: Notification[]; unreadCount: number }>(
        "/api/notifications"
      );
      setItems(data.notifications ?? []);
      const count = data.unreadCount ?? 0;
      setUnreadCount(count);
      setUnreadNotifications(count);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, setUnreadNotifications]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push("/login?next=/notifications");
      return;
    }
    setLoading(true);
    void loadNotifications();
  }, [authLoading, authenticated, loadNotifications, router]);

  const markRead = async (notificationId?: number) => {
    setError(null);
    if (!notificationId) setMarkingAll(true);
    try {
      const data = await apiFetch<{ notifications: Notification[]; unreadCount: number }>(
        "/api/notifications/read",
        {
          method: "POST",
          json: notificationId ? { notification_id: notificationId } : { all: true },
        }
      );
      setItems(data.notifications ?? items.map((n) => (notificationId ? (n.id === notificationId ? { ...n, is_read: true } : n) : { ...n, is_read: true })));
      const nextUnread = data.unreadCount ?? 0;
      setUnreadCount(nextUnread);
      setUnreadNotifications(nextUnread);
      if (!notificationId) setNotice("All notifications marked as read.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update notification state.");
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#667085] uppercase">
            In-App Confirmation Notices (FR-NOTIFY-01)
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            Notifications
          </h1>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            disabled={markingAll}
            onClick={() => void markRead()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#162040] bg-white px-4 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            <span>{markingAll ? "Updating..." : `Mark all read (${unreadCount})`}</span>
          </button>
        )}
      </div>

      {notice && <SuccessToast title={notice} onDismiss={() => setNotice(null)} />}

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadNotifications()} />
      ) : loading || authLoading ? (
        <ListingGridSkeleton count={4} columns={2} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title="All caught up"
          description="Payment confirmations, ticket eligibility approvals, pickup reminders, and admin exception notices will appear here."
          actionLabel="Explore Live Offers"
          actionHref="/"
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <article
              key={n.id}
              className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                n.is_read
                  ? "border-[#E5E0D6] bg-white"
                  : "border-[#162040]/40 bg-[#FAF8F5] shadow-2xs"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      n.is_read
                        ? "bg-[#F2EFE9] text-[#667085]"
                        : "bg-[#162040] text-white"
                    }`}
                  >
                    {n.is_read ? (
                      <MailOpen className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Bell className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-[#162040]">
                        {n.title}
                      </h2>
                      {!n.is_read && (
                        <span className="rounded-full bg-[#E6484D] px-2 py-0.5 font-mono text-[10px] font-bold text-white uppercase">
                          Unread
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#4B5563]">{n.body}</p>
                    <p className="font-mono text-[11px] text-[#667085] tabular-nums">
                      {formatRelativeTime(n.created_at)} · {formatDhakaDateTime(n.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                  {n.order_id && (
                    <Link
                      href={`/orders/${n.order_id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#162040] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E2954]"
                    >
                      <span>View Order</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D6] bg-white px-2.5 py-1 text-xs font-medium text-[#0B7A57] hover:bg-[#E9F7F1] cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mark read</span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
