"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Clock,
  Database,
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

export default function AdminDemoStudioPage() {
  const { apiFetch } = useAuth();
  const [studio, setStudio] = useState<DemoStudioGetResponse | null>(null);
  const [holdMinutesInput, setHoldMinutesInput] = useState<string>("10");
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastSweep, setLastSweep] = useState<SweepResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DemoStudioGetResponse>("/api/admin/demo-studio");
      setStudio(data);
      setHoldMinutesInput(String(data.config.default_hold_minutes));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load System Tools status."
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
      setError("Hold duration must be an integer between 1 and 60 minutes.");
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
      setError(err instanceof ApiError ? err.message : "Failed to run expiry sweep.");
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
      setError(err instanceof ApiError ? err.message : "Failed to refresh sample timers.");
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
      setError(err instanceof ApiError ? err.message : "Failed to seed sample listings.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearDemoData = async () => {
    if (
      !window.confirm(
        "Clear all sample listings and their associated orders? Live user listings will remain untouched."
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
      setError(err instanceof ApiError ? err.message : "Failed to clear sample data.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <AdminShell
      title="System Tools & Sample Data"
      subtitle="Configure checkout hold timers, run on-demand expiry sweeps, and manage sample marketplace listings."
      eyebrow="PLATFORM SETTINGS & MAINTENANCE"
      actions={
        <button
          type="button"
          onClick={() => void loadStudio()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Sync</span>
        </button>
      }
    >
      {error && <ErrorBanner message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Action Completed"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {/* Live Dataset Snapshot Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Live Listings", value: studio?.demoStats?.live_catalogue ?? 0 },
          { label: "Ending <60m", value: studio?.demoStats?.expiring_soon ?? 0 },
          { label: "Pending Approval", value: studio?.demoStats?.pending_review ?? 0 },
          { label: "Train Drafts", value: studio?.demoStats?.train_nid_drafts ?? 0 },
          { label: "Active Holds", value: studio?.demoStats?.active_holds ?? 0 },
          { label: "Sample Listings", value: studio?.demoStats?.demo_listings ?? 0 },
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
        {/* Control 1: Reservation Hold Timer */}
        <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0B7A57]">
                CHECKOUT CONFIGURATION
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
                Reservation Hold Timer
              </h2>
              <p className="mt-1 text-xs text-[#4B5563]">
                Adjust how long reserved items remain locked for a buyer during checkout before
                automatically returning to available stock.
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

        {/* Control 2: Maintenance & Sample Data */}
        <section className="space-y-4 rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C97A10]">
              CATALOGUE &amp; EXPIRY TOOLS
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
              Maintenance &amp; Sample Data
            </h2>
            <p className="mt-1 text-xs text-[#4B5563]">
              Seed curated sample listings across Bangladesh cities, refresh sample deadlines, run
              an expiry sweep, or clear sample data without affecting real user listings.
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
                  ? "Seeding Sample Listings..."
                  : "Seed Sample Listings"}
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
                  : "Refresh Sample Timers"}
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
                {busyAction === "run_sweep" ? "Running Sweep..." : "Run Expiry Sweep"}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleClearDemoData()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E6484D]/45 bg-[#FDECEC] px-5 py-2.5 text-sm font-semibold text-[#B9282E] transition-colors hover:bg-[#FAD6D6] disabled:opacity-50 cursor-pointer"
            >
              <span>
                {busyAction === "clear_demo_data" ? "Clearing Sample Data..." : "Clear Sample Data"}
              </span>
            </button>
          </div>

          {lastSweep && (
            <div className="rounded-xl border border-[#0B7A57]/35 bg-[#E9F7F1] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B7A57]">
                  LAST SWEEP SUMMARY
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
    </AdminShell>
  );
}
