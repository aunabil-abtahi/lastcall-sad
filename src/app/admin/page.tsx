"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Clock,
  FileSearch,
  Flag,
  FlaskConical,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShoppingCart,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { ErrorBanner } from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { formatBDT, formatDhakaDateTime, formatOrderRef, stripRequirementCodes } from "@/lib/format";
import type { AdminOverviewStats } from "@/lib/types";
import { AdminShell } from "./_components/AdminShell";

export default function AdminOverviewPage() {
  const { apiFetch } = useAuth();
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<AdminOverviewStats>("/api/admin/overview");
      setStats(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load the overview."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  return (
    <AdminShell
      title="Overview"
      subtitle="What is happening on LastCall and what needs your attention."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <Link
            href="/admin/demo-studio"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] sm:text-sm"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            <span>System Tools &amp; Sample Data</span>
          </Link>
        </div>
      }
    >
      {error && <ErrorBanner message={error} onRetry={() => void loadOverview()} className="mb-6" />}

      {/* 6 Live KPI Cards matching Figma Screen 08 */}
      <section
        aria-label="Platform Live Operations KPIs"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Total sales
            </span>
            <Wallet className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#162040] tabular-nums">
            {loading ? "—" : formatBDT(stats?.gross_rescued_volume_minor ?? 0)}
          </p>
          <p className="mt-1.5 text-xs text-[#667085]">
            {stats?.published_live_listings ?? 0} live listings · {stats?.total_users ?? 0}{" "}
            registered accounts
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Active reservations
            </span>
            <Clock className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#8A5106] tabular-nums">
            {loading ? "—" : (stats?.active_exclusive_holds ?? 0)}
          </p>
          <p className="mt-1.5 text-xs text-[#667085]">
            Buyers at checkout who have not paid yet
          </p>
        </div>

        <Link
          href="/admin/eligibility"
          className="group rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Tickets to approve
            </span>
            <FileSearch className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#8A5106] tabular-nums">
            {loading ? "—" : (stats?.pending_eligibility_count ?? 0)}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>Event and bus tickets waiting for review</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>

        <Link
          href="/admin/reports"
          className="group rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Open reports
            </span>
            <Flag className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#DC2626] tabular-nums">
            {loading ? "—" : (stats?.open_reports_count ?? 0)}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>About listings, posts and sellers</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>

        <Link
          href="/admin/orders?tab=exceptions"
          className={`group rounded-2xl border p-5 transition-colors ${
            (stats?.open_blocking_exceptions_count ?? 0) > 0
              ? "border-[#DC2626] bg-[#FDECEC]/40 hover:bg-[#FDECEC]/70"
              : "border-[#E5E0D6] bg-white hover:border-[#162040]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Paused orders
            </span>
            <ShieldAlert className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#B91C1C] tabular-nums">
            {loading ? "—" : (stats?.open_blocking_exceptions_count ?? 0)}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>Paid orders waiting for your decision</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>

        <Link
          href="/admin/orders?tab=refunds"
          className="group rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Refund reviews
            </span>
            <ShoppingCart className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#162040] tabular-nums">
            {loading ? "—" : (stats?.pending_refund_reviews_count ?? 0)}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>Late or extra payments to check</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>
      </section>

      {/* Paused orders alert (SRS D6) */}
      {stats && stats.open_blocking_exceptions_count > 0 && (
        <section
          aria-label="Active Blocking Exception Cases"
          className="mt-6 rounded-2xl border border-[#DC2626] bg-[#FDECEC] p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#B91C1C]">
                    {stats.open_blocking_exceptions_count} paused order
                    {stats.open_blocking_exceptions_count > 1 ? "s" : ""}
                  </span>
                  <StatusBadge status="open_blocking" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D] sm:text-sm">
                  A report about these listings was upheld after someone had paid. The seller cannot
                  hand over the order until you decide.
                </p>
              </div>
            </div>
            <Link
              href="/admin/orders?tab=exceptions"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C8373C]"
            >
              <span>Review orders</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {stats.recent_blocking_exceptions.length > 0 && (
            <div className="mt-4 space-y-2">
              {stats.recent_blocking_exceptions.map((exc) => (
                <div
                  key={exc.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#DC2626]/35 bg-white px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-[#B91C1C]">
                      Order {formatOrderRef(exc.order_id)}
                    </span>
                    <span className="mx-2 text-[#E5E0D6]">|</span>
                    <strong className="text-[#162040]">{exc.listing_title}</strong>
                    <p className="mt-0.5 text-[#4B5563]">{stripRequirementCodes(exc.reason)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-[11px] text-[#667085] tabular-nums">
                      {formatDhakaDateTime(exc.created_at)}
                    </span>
                    <Link
                      href="/admin/orders?tab=exceptions"
                      className="rounded-md border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1 font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                    >
                      Review
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Fast Operations Desk Navigation Grid */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#162040]">
            Admin pages
          </h2>
          {stats?.serverNow && (
            <span className="font-mono text-xs text-[#667085] tabular-nums">
              Updated {formatDhakaDateTime(stats.serverNow)}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              href: "/admin/eligibility",
              title: "Ticket approvals",
              desc: "Check the proof for event and bus tickets, then approve or reject them.",
              badge: `${stats?.pending_eligibility_count ?? 0} waiting`,
              Icon: FileSearch,
            },
            {
              href: "/admin/sellers",
              title: "Sellers",
              desc: "Check business documents and approve, reject or suspend sellers.",
              badge: `${stats?.pending_seller_kyc_count ?? 0} waiting`,
              Icon: BadgeCheck,
            },
            {
              href: "/admin/reports",
              title: "Reports",
              desc: "Dismiss a report, remove a post, or take a reported listing off sale.",
              badge: `${stats?.open_reports_count ?? 0} open`,
              Icon: Flag,
            },
            {
              href: "/admin/orders",
              title: "Orders and refunds",
              desc: "Decide on paused orders and refund reviews, and look up any order.",
              badge: `${Number(stats?.pending_refund_reviews_count ?? 0) + Number(stats?.open_blocking_exceptions_count ?? 0)} waiting`,
              Icon: ShoppingCart,
            },
            {
              href: "/admin/users",
              title: "Users",
              desc: "Find an account, then suspend, block or reactivate it.",
              badge: `${stats?.total_users ?? 0} users`,
              Icon: Users,
            },
            {
              href: "/admin/audit-logs",
              title: "Change log",
              desc: "See who changed a listing, unit or seller profile, and what changed.",
              badge: "History",
              Icon: ScrollText,
            },
            {
              href: "/admin/demo-studio",
              title: "System tools",
              desc: "Set the checkout time limit, clear out expired items, and add or remove sample listings.",
              badge: "Tools",
              Icon: FlaskConical,
            },
            {
              href: "/seller/dashboard",
              title: "Seller Studio",
              desc: "Open the seller pages to create or manage listings.",
              badge: "Seller view",
              Icon: Store,
            },
          ].map(({ href, title, desc, badge, Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-colors hover:border-[#162040]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#162040] transition-colors group-hover:bg-[#162040] group-hover:text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#162040] tabular-nums">
                    {badge}
                  </span>
                </div>
                <h3 className="mt-3.5 font-display text-base font-bold text-[#162040]">
                  {title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">{desc}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#162040]">
                <span>Open</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </AdminShell>
  );
}
