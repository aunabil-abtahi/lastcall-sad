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
import { formatBDT, formatDhakaDateTime } from "@/lib/format";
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
        err instanceof ApiError ? err.message : "Failed to load Admin Operations Center KPIs."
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
      title="Operations Center & Moderation Desk"
      subtitle="Live platform health across Bangladesh surplus food lots, Event & Intercity Bus eligibility queues, SRS D6 blocking exceptions, and late-success refund reviews."
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Sync</span>
          </button>
          <Link
            href="/admin/demo-studio"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#162040] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2954] sm:text-sm"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            <span>Open Academic Demo Studio</span>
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
              Gross Rescued Volume
            </span>
            <Wallet className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#162040] tabular-nums">
            {loading ? "—" : formatBDT(stats?.gross_rescued_volume_minor ?? 0)}
          </p>
          <p className="mt-1.5 text-xs text-[#667085]">
            {stats?.published_live_listings ?? 0} live catalogue listings · {stats?.total_users ?? 0}{" "}
            registered accounts
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Active Exclusive Holds
            </span>
            <Clock className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#C97A10] tabular-nums">
            {loading ? "—" : `${stats?.active_exclusive_holds ?? 0} Holds`}
          </p>
          <p className="mt-1.5 text-xs text-[#667085]">
            Locked via PostgreSQL <code className="font-mono">FOR UPDATE</code> strictly before cutoff
          </p>
        </div>

        <Link
          href="/admin/eligibility"
          className="group rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Eligibility Queue
            </span>
            <FileSearch className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#C97A10] tabular-nums">
            {loading ? "—" : `${stats?.pending_eligibility_count ?? 0} Pending`}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>Event &amp; Intercity Bus vetting desk</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>

        <Link
          href="/admin/reports"
          className="group rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Open Moderation Reports
            </span>
            <Flag className="h-4 w-4 text-[#E6484D]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#E6484D] tabular-nums">
            {loading ? "—" : `${stats?.open_reports_count ?? 0} Reports`}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>Listing, post &amp; seller triage queue</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>

        <Link
          href="/admin/orders?tab=exceptions"
          className={`group rounded-2xl border p-5 transition-colors ${
            (stats?.open_blocking_exceptions_count ?? 0) > 0
              ? "border-[#E6484D] bg-[#FDECEC]/40 hover:bg-[#FDECEC]/70"
              : "border-[#E5E0D6] bg-white hover:border-[#162040]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Blocking Exception Cases
            </span>
            <ShieldAlert className="h-4 w-4 text-[#E6484D]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#B9282E] tabular-nums">
            {loading ? "—" : `${stats?.open_blocking_exceptions_count ?? 0} Active`}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>Paid orders halted per SRS D6</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>

        <Link
          href="/admin/orders?tab=refunds"
          className="group rounded-2xl border border-[#E5E0D6] bg-white p-5 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Late-Success Refund Queue
            </span>
            <ShoppingCart className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-[#162040] tabular-nums">
            {loading ? "—" : `${stats?.pending_refund_reviews_count ?? 0} Cases`}
          </p>
          <p className="mt-1.5 flex items-center justify-between text-xs text-[#667085]">
            <span>Zero auto-restock verified (SRS D3)</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#162040] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
        </Link>
      </section>

      {/* Prominent SRS D6 Blocking Exception Alert Strip */}
      {stats && stats.open_blocking_exceptions_count > 0 && (
        <section
          aria-label="Active SRS D6 Blocking Exception Cases"
          className="mt-6 rounded-2xl border border-[#E6484D] bg-[#FDECEC] p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E6484D]" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#B9282E]">
                    SRS D6 BLOCKING EXCEPTION ALERT · {stats.open_blocking_exceptions_count} OPEN CASE
                    {stats.open_blocking_exceptions_count > 1 ? "S" : ""}
                  </span>
                  <StatusBadge status="open_blocking" label="FULFILMENT BLOCKED · SRS D6" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D] sm:text-sm">
                  Upheld listing reports affecting paid orders halt pickup / handover until an
                  administrator resolves the exception case. Original verified payment is preserved
                  and units never automatically restock (`FR-ADMIN-06`, `FR-ORDER-14`, `FR-LIST-08`).
                </p>
              </div>
            </div>
            <Link
              href="/admin/orders?tab=exceptions"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#E6484D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C8373C]"
            >
              <span>Resolve Exceptions</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {stats.recent_blocking_exceptions.length > 0 && (
            <div className="mt-4 space-y-2">
              {stats.recent_blocking_exceptions.map((exc) => (
                <div
                  key={exc.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#E6484D]/35 bg-white px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-[#B9282E]">
                      #EXC-{exc.id} · Order #ORD-{exc.order_id}
                    </span>
                    <span className="mx-2 text-[#E5E0D6]">|</span>
                    <strong className="text-[#162040]">{exc.listing_title}</strong>
                    <p className="mt-0.5 text-[#4B5563]">{exc.reason}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-[11px] text-[#667085] tabular-nums">
                      {formatDhakaDateTime(exc.created_at)}
                    </span>
                    <Link
                      href="/admin/orders?tab=exceptions"
                      className="rounded-md border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1 font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                    >
                      Inspect Case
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
            Operations Desks &amp; Governance Tools
          </h2>
          {stats?.serverNow && (
            <span className="font-mono text-xs text-[#667085] tabular-nums">
              Server Sync · {formatDhakaDateTime(stats.serverNow)}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              href: "/admin/eligibility",
              title: "Eligibility Review Desk",
              desc: "3-pane Event & Intercity Bus vetting queue with Private Evidence Vault signed URLs, canonical duplicate check, and 6-point checklist.",
              badge: `${stats?.pending_eligibility_count ?? 0} queued`,
              Icon: FileSearch,
            },
            {
              href: "/admin/sellers",
              title: "Seller KYC Verification",
              desc: "Approve, reject with mandatory reason, or suspend commercial Food Business, Event Organizer, and Bus Operator applications.",
              badge: `${stats?.pending_seller_kyc_count ?? 0} pending KYC`,
              Icon: BadgeCheck,
            },
            {
              href: "/admin/reports",
              title: "Moderation Report Triage",
              desc: "Dismiss reports, remove abusive community posts, or uphold listing fraud reports to withdraw stock & open SRS D6 blocking exceptions.",
              badge: `${stats?.open_reports_count ?? 0} open`,
              Icon: Flag,
            },
            {
              href: "/admin/orders",
              title: "Orders, Refunds (D3) & Exceptions (D6)",
              desc: "Resolve late-success refund reviews (zero auto-restock), clear/cancel blocking exceptions, and audit full platform orders.",
              badge: `${(stats?.pending_refund_reviews_count ?? 0) + (stats?.open_blocking_exceptions_count ?? 0)} alerts`,
              Icon: ShoppingCart,
            },
            {
              href: "/admin/users",
              title: "User Directory & Account Governance",
              desc: "Filter accounts by buyer/seller/admin role and suspend, block, or reactivate users with immediate session revocation (FR-ADM-01).",
              badge: `${stats?.total_users ?? 0} users`,
              Icon: Users,
            },
            {
              href: "/admin/audit-logs",
              title: "Immutable Audit Logs",
              desc: "Inspect PL/pgSQL trigger JSONB diffs across listings, sale_units, and seller_profiles with actor attribution (NFR-INT-02).",
              badge: "100% logged",
              Icon: ScrollText,
            },
            {
              href: "/admin/demo-studio",
              title: "Academic Demo Studio (Faculty Viva)",
              desc: "Live-tune default_hold_minutes (NFR-MNT-01), trigger instant maintenance sweeps (FR-MAINT-01), and refresh demo fixtures.",
              badge: "Viva Ready",
              Icon: FlaskConical,
            },
            {
              href: "/seller/dashboard",
              title: "Seller Studio View",
              desc: "Switch directly into the Seller Console to test multi-unit Food publishing, Bus submissions, or Train NID Draft-Only flows.",
              badge: "Admin Access",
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
                <span>Open Desk</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </AdminShell>
  );
}
