"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  FlaskConical,
  Play,
  RefreshCw,
  Sliders,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { ErrorBanner, SuccessToast } from "@/components/StateViews";
import { formatDhakaDateTime } from "@/lib/format";
import { AdminShell } from "../_components/AdminShell";

interface AppConfigView {
  default_hold_minutes: number;
  login_throttle_max_failures: number;
  login_throttle_window_minutes: number;
  session_idle_minutes: number;
  session_absolute_hours: number;
}

interface DemoStatsView {
  demo_listings: number;
  live_catalogue: number;
  expiring_soon: number;
  pending_review: number;
  train_nid_drafts: number;
  active_holds: number;
}

interface DemoStudioGetResponse {
  config: AppConfigView;
  demoStats: DemoStatsView;
  serverNow: string;
}

interface SweepResult {
  expired_holds: number;
  released_units: number;
  missed_orders: number;
  expired_listings: number;
  ran_at?: string;
}

interface VivaStep {
  id: string;
  srs: string;
  title: string;
  steps: string;
  href: string;
  cta: string;
}

const VIVA_CHECKLIST: VivaStep[] = [
  {
    id: "viva-1",
    srs: "FR-ORDER-01 / NFR-MNT-01",
    title: "1. Atomic Concurrency Hold & Live Hold Timer Tuning",
    steps:
      "Switch default_hold_minutes above from 10 min to 1 min live, open a multi-unit Food lot or Bus seat in two sessions, reserve concurrently (PostgreSQL SELECT ... FOR UPDATE SKIP LOCKED), then trigger Run Maintenance Sweep after 1 min to prove clean unit release.",
    href: "/",
    cta: "Open Live Marketplace",
  },
  {
    id: "viva-2",
    srs: "FR-PAY-14 / D2 / D3",
    title: "2. Dual Payment Mode: SSLCOMMERZ Sandbox V4 + All 5 Simulator Cases",
    steps:
      "Reserve any live listing and open /checkout/[orderId]. Demonstrate SSLCOMMERZ Sandbox V4 rail init alongside all 5 deterministic Academic Payment Simulator cases: Timely Success, Verified Decline (D2 immediate unit release), Hold Expiry, Idempotent Webhook Replay, and Late Success → Refund Review (D3 zero auto-restock).",
    href: "/admin/orders?tab=refunds",
    cta: "Inspect Refund Reviews",
  },
  {
    id: "viva-3",
    srs: "FR-BUS-01..03 vs FR-LIST-03 / FR-TRANS-03",
    title: "3. Intercity Bus Live Approval vs Bangladesh Railway Train NID Draft-Only Lock",
    steps:
      "Open Seller Listing Studio → Tab 3 (Intercity Bus) vs Tab 4 (Train Ticket). Show the Signal Coral Bangladesh Railway NID compliance callout with Publish disabled & DB CHECK constraint enforced, then approve a pending Bus Ticket in the 3-Pane Eligibility Desk.",
    href: "/seller/listings/new?tab=train_ticket",
    cta: "Open Listing Studio",
  },
  {
    id: "viva-4",
    srs: "FR-EVENT-03 / FR-BUS-02 / NFR-PRIV-01",
    title: "4. Canonical Opaque Reference Duplicate Blocking & Private Evidence Vault",
    steps:
      "In the Eligibility Review Desk, inspect the Private Evidence Vault (dark Navy panel calling /api/admin/evidence/[id] for admin-only PNR/ticket preview), verify public catalogue omits private codes, and show duplicate SHA-256 canonical reference rejection.",
    href: "/admin/eligibility",
    cta: "Open Eligibility Desk",
  },
  {
    id: "viva-5",
    srs: "SRS D6 · FR-ADMIN-06 / FR-ORDER-14",
    title: "5. Upheld Listing Report → Blocking Exception Case Halting Fulfilment",
    steps:
      "File or inspect a report against a listing with a Confirmed paid order, uphold it in Moderation Reports (opening an open_blocking Exception Case), verify Seller Sales Desk disables Fulfilment with a D6 alert, then clear or cancel it in Admin Orders.",
    href: "/admin/reports",
    cta: "Open Moderation Reports",
  },
  {
    id: "viva-6",
    srs: "NFR-INT-02 / FR-TCKT-02",
    title: "6. Immutable Audit Logs (JSONB Diffs) & Digital Ticket Wallet Custody Chain",
    steps:
      "Open Audit Logs to inspect live PL/pgSQL trigger JSONB diffs across listings, sale_units, and seller_profiles, and open Digital Ticket Wallet to verify custody seals strictly upon Fulfilled status.",
    href: "/admin/audit-logs",
    cta: "Open Audit Logs",
  },
];

export default function AdminDemoStudioPage() {
  const { apiFetch } = useAuth();
  const [studio, setStudio] = useState<DemoStudioGetResponse | null>(null);
  const [holdMinutesInput, setHoldMinutesInput] = useState<string>("10");
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastSweep, setLastSweep] = useState<SweepResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DemoStudioGetResponse>("/api/admin/demo-studio");
      setStudio(data);
      setHoldMinutesInput(String(data.config.default_hold_minutes));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load Academic Demo Studio status."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  const handleUpdateHoldConfig = async (minutes: number) => {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) {
      setError("default_hold_minutes must be an integer between 1 and 60.");
      return;
    }
    setBusyAction("update_config");
    setError(null);
    setToast(null);
    try {
      const res = await apiFetch<{ message: string; config: AppConfigView }>(
        "/api/admin/demo-studio",
        {
          method: "POST",
          json: {
            action: "update_config",
            default_hold_minutes: minutes,
          },
        }
      );
      setHoldMinutesInput(String(res.config.default_hold_minutes));
      setToast(res.message);
      await loadStudio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update hold duration config.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunSweep = async () => {
    setBusyAction("run_sweep");
    setError(null);
    setToast(null);
    try {
      const res = await apiFetch<{ message: string; sweep: SweepResult }>(
        "/api/admin/demo-studio",
        {
          method: "POST",
          json: { action: "run_sweep" },
        }
      );
      setLastSweep({ ...res.sweep, ran_at: new Date().toISOString() });
      setToast(res.message);
      await loadStudio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to run maintenance sweep.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshDemoData = async () => {
    setBusyAction("seed_demo");
    setError(null);
    setToast(null);
    try {
      const res = await apiFetch<{ message: string; refreshedCount: number }>(
        "/api/admin/demo-studio",
        {
          method: "POST",
          json: { action: "seed_demo" },
        }
      );
      setToast(res.message);
      await loadStudio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to refresh demo fixtures.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateDemoData = async () => {
    setBusyAction("create_demo_data");
    setError(null);
    setToast(null);
    try {
      const res = await apiFetch<{ message: string; createdCount: number }>(
        "/api/admin/demo-studio",
        {
          method: "POST",
          json: { action: "create_demo_data" },
        }
      );
      setToast(res.message);
      await loadStudio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to seed fresh demo listings.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearDemoData = async () => {
    if (
      !window.confirm(
        "Clear all demo listings and their demo orders? Non-demo listings will remain untouched."
      )
    ) {
      return;
    }
    setBusyAction("clear_demo_data");
    setError(null);
    setToast(null);
    try {
      const res = await apiFetch<{ message: string }>(
        "/api/admin/demo-studio",
        {
          method: "POST",
          json: { action: "clear_demo_data" },
        }
      );
      setToast(res.message);
      await loadStudio();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to clear demo data.");
    } finally {
      setBusyAction(null);
    }
  };

  const completedChecklistCount = Object.values(checkedSteps).filter(Boolean).length;

  return (
    <AdminShell
      title="Academic Demo Studio (Faculty Viva Console)"
      subtitle="Live runtime configuration (NFR-MNT-01), one-click transactional maintenance sweeps (FR-MAINT-01), demo fixture window refresh (FR-ADM-02), and viva walkthrough checklist."
      eyebrow="CSE 3412 SAD LAB · LIVE EVALUATION & DETERMINISTIC DEMO HARNESS"
      actions={
        <button
          type="button"
          onClick={() => void loadStudio()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Sync State</span>
        </button>
      }
    >
      {error && <ErrorBanner message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Demo Studio Command Executed"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {/* Live Dataset Snapshot Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Live Catalogue", value: studio?.demoStats?.live_catalogue ?? 0 },
          { label: "<60m Urgent", value: studio?.demoStats?.expiring_soon ?? 0 },
          { label: "Pending Review", value: studio?.demoStats?.pending_review ?? 0 },
          { label: "Train NID Drafts", value: studio?.demoStats?.train_nid_drafts ?? 0 },
          { label: "Active Holds", value: studio?.demoStats?.active_holds ?? 0 },
          { label: "Demo Fixtures", value: studio?.demoStats?.demo_listings ?? 0 },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[#E5E0D6] bg-white px-4 py-3"
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
              {stat.label}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#162040] tabular-nums">
              {loading ? "—" : stat.value}
            </p>
          </div>
        ))}
      </section>

      {/* Main Controls Grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Control 1: Live Hold Duration Config Editor (NFR-MNT-01) */}
        <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0B7A57]">
                SINGLE-SETTING RUNTIME CONFIG · NFR-MNT-01
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
                Live Hold Duration (`default_hold_minutes`)
              </h2>
              <p className="mt-1 text-xs text-[#4B5563]">
                Switch between 10 minutes and 1 minute live without editing reservation code to
                demonstrate real-time hold expiry &amp; automatic unit release during viva.
              </p>
            </div>
            <Sliders className="h-5 w-5 shrink-0 text-[#162040]" aria-hidden="true" />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {[1, 2, 5, 10, 15].map((preset) => {
              const isCurrent = studio?.config.default_hold_minutes === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleUpdateHoldConfig(preset)}
                  className={`rounded-lg border px-3.5 py-2 font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                    isCurrent
                      ? "border-[#162040] bg-[#162040] text-white"
                      : "border-[#E5E0D6] bg-[#FAF8F5] text-[#162040] hover:bg-[#F2EFE9]"
                  }`}
                >
                  {preset} min{isCurrent ? " (Active)" : ""}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-2">
            <label htmlFor="hold-min-input" className="sr-only">
              Custom hold duration in minutes
            </label>
            <input
              id="hold-min-input"
              type="number"
              min={1}
              max={60}
              value={holdMinutesInput}
              onChange={(e) => setHoldMinutesInput(e.target.value)}
              className="w-28 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm font-semibold text-[#162040] tabular-nums"
            />
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleUpdateHoldConfig(Number(holdMinutesInput))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#162040] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2954] disabled:opacity-50 cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {busyAction === "update_config" ? "Saving..." : "Apply Custom Minutes"}
              </span>
            </button>
          </div>

          {studio?.config && (
            <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-[#E5E0D6] pt-4 font-mono text-[11px] text-[#4B5563]">
              <p>
                Login Throttle:{" "}
                <strong className="text-[#162040]">
                  {studio.config.login_throttle_max_failures} fails /{" "}
                  {studio.config.login_throttle_window_minutes}m
                </strong>
              </p>
              <p>
                Session Expiry:{" "}
                <strong className="text-[#162040]">
                  {studio.config.session_idle_minutes}m idle /{" "}
                  {studio.config.session_absolute_hours}h max
                </strong>
              </p>
            </div>
          )}
        </section>

        {/* Control 2: One-Click Maintenance Sweep & Demo Fixture Refresh */}
        <section className="space-y-4 rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C97A10]">
              TRANSACTIONAL SWEEP &amp; DEMO FIXTURES · FR-MAINT-01 / FR-ADM-02
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
              Run Maintenance Sweep &amp; Refresh Demo Windows
            </h2>
            <p className="mt-1 text-xs text-[#4B5563]">
              Execute the idempotent expiry sweep (`hold_expiry`, `auto_missed`, `listing_expiry`)
              on demand, or refresh synthetic demo listing timestamps before starting your defense.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleCreateDemoData()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C2410C] disabled:opacity-50 cursor-pointer"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>
                {busyAction === "create_demo_data"
                  ? "Seeding Demo Listings..."
                  : "Seed Fresh Demo Listings"}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleRefreshDemoData()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#162040] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>
                {busyAction === "seed_demo"
                  ? "Refreshing Timers..."
                  : "Refresh Demo Timers"}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleRunSweep()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B7A57] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#096347] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>
                {busyAction === "run_sweep" ? "Running Sweep..." : "Run Maintenance Sweep Now"}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleClearDemoData()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E6484D]/45 bg-[#FDECEC] px-5 py-2.5 text-sm font-semibold text-[#B9282E] transition-colors hover:bg-[#FAD6D6] disabled:opacity-50 cursor-pointer"
            >
              <span>
                {busyAction === "clear_demo_data" ? "Clearing Demo Data..." : "Clear Demo Data"}
              </span>
            </button>
          </div>

          {/* Sweep Audit Counters Card */}
          {lastSweep && (
            <div className="rounded-xl border border-[#0B7A57]/35 bg-[#E9F7F1] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B7A57]">
                  LAST SWEEP TRANSITION COUNTS
                </span>
                {lastSweep.ran_at && (
                  <span className="font-mono text-[10px] text-[#065F46] tabular-nums">
                    {formatDhakaDateTime(lastSweep.ran_at)}
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: "Expired Holds", val: lastSweep.expired_holds },
                  { label: "Released Units", val: lastSweep.released_units },
                  { label: "Auto-Missed Orders", val: lastSweep.missed_orders },
                  { label: "Expired Listings", val: lastSweep.expired_listings },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="rounded-lg border border-[#0B7A57]/20 bg-white px-3 py-2 text-center"
                  >
                    <p className="font-mono text-xl font-bold text-[#162040] tabular-nums">
                      {c.val}
                    </p>
                    <p className="text-[10px] font-medium text-[#4B5563]">{c.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Faculty Viva Step-by-Step Interactive Checklist */}
      <section className="mt-8 rounded-2xl border border-[#E5E0D6] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D6] pb-4">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="h-5 w-5 text-[#162040]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#162040]">
                Faculty Viva Interactive Demonstration Checklist
              </h2>
              <p className="text-xs text-[#667085]">
                Step-by-step walkthrough covering every core SRS v0.2 invariant &amp; edge case.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#E9F7F1] px-3 py-1 font-mono text-xs font-bold text-[#0B7A57] tabular-nums">
            {completedChecklistCount} / {VIVA_CHECKLIST.length} DEMONSTRATED
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {VIVA_CHECKLIST.map((item) => {
            const done = Boolean(checkedSteps[item.id]);
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  done
                    ? "border-[#0B7A57]/40 bg-[#E9F7F1]/45"
                    : "border-[#E5E0D6] bg-[#FAF8F5]"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() =>
                          setCheckedSteps((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        className="mt-0.5 h-4 w-4 rounded accent-[#0B7A57]"
                      />
                      <div>
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8A5106]">
                          {item.srs}
                        </span>
                        <h3 className="mt-0.5 font-display text-sm font-bold text-[#162040]">
                          {item.title}
                        </h3>
                      </div>
                    </label>
                    {done && (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-[#0B7A57]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-2 pl-6 text-xs leading-relaxed text-[#4B5563]">{item.steps}</p>
                </div>

                <div className="mt-3 flex justify-end pl-6">
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </AdminShell>
  );
}
