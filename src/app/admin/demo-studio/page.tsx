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
import { useConfirm } from "@/components/useConfirm";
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
  const { confirm, confirmDialog } = useConfirm();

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
      setError("Enter a whole number from 1 to 60 minutes.");
      return;
    }
    const accepted = await confirm({
      title: `Give buyers ${minutes} minute${minutes === 1 ? "" : "s"} to pay?`,
      message: "This applies to every new reservation on the site.",
      confirmLabel: "Change time limit",
    });
    if (!accepted) return;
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
    const accepted = await confirm({
      title: "Delete all sample listings?",
      message:
        "Sample listings and every order made on them are deleted for good. Listings made by real users stay.",
      confirmLabel: "Delete sample data",
      danger: true,
    });
    if (!accepted) return;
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
      title="System tools"
      subtitle="Set the checkout time limit, clear out expired items, and manage sample listings."
      actions={
        <button
          type="button"
          onClick={() => void loadStudio()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {confirmDialog}
      {error && <ErrorBanner message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Done"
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
                Checkout
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
                Time limit to pay
              </h2>
              <p className="mt-1 text-xs text-[#4B5563]">
                How long a reserved item is kept for a buyer before it goes back on sale.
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
                {busyAction === "update_config" ? "Saving..." : "Save"}
              </span>
            </button>
          </div>

          {studio?.config && (
            <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-[#E5E0D6] pt-4 font-mono text-[11px] text-[#4B5563]">
              <p>
                Sign-in limit:{" "}
                <strong className="text-[#162040]">
                  {studio.config.login_throttle_max_failures} tries in{" "}
                  {studio.config.login_throttle_window_minutes} min
                </strong>
              </p>
              <p>
                Signed out after:{" "}
                <strong className="text-[#162040]">
                  {studio.config.session_idle_minutes} min idle or{" "}
                  {studio.config.session_absolute_hours} h
                </strong>
              </p>
            </div>
          )}
        </section>

        {/* Control 2: Maintenance & Sample Data */}
        <section className="space-y-4 rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8A5106]">
              Listings
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
              Sample data and clean-up
            </h2>
            <p className="mt-1 text-xs text-[#4B5563]">
              Add sample listings for a demo, give them new deadlines, or delete them. Real user
              listings are not touched. Clean-up ends reservations and listings that are out of time.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleCreateDemoData()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-50 cursor-pointer"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>
                {busyAction === "create_demo_data"
                  ? "Adding..."
                  : "Add sample listings"}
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
                  ? "Updating..."
                  : "Reset sample deadlines"}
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
                {busyAction === "run_sweep" ? "Cleaning up..." : "Run clean-up"}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleClearDemoData()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DC2626]/45 bg-[#FDECEC] px-5 py-2.5 text-sm font-semibold text-[#B91C1C] transition-colors hover:bg-[#FAD6D6] disabled:opacity-50 cursor-pointer"
            >
              <span>
                {busyAction === "clear_demo_data" ? "Deleting..." : "Delete sample data"}
              </span>
            </button>
          </div>

          {lastSweep && (
            <div className="rounded-xl border border-[#0B7A57]/35 bg-[#E9F7F1] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B7A57]">
                  Last clean-up
                </span>
                {lastSweep.ran_at && (
                  <span className="font-mono text-[10px] text-[#065F46] tabular-nums">
                    {formatDhakaDateTime(lastSweep.ran_at)}
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: "Reservations ended", val: lastSweep.expired_holds },
                  { label: "Units back on sale", val: lastSweep.released_units },
                  { label: "Orders missed", val: lastSweep.missed_orders },
                  { label: "Listings ended", val: lastSweep.expired_listings },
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
