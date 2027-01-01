"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  Flag,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  EmptyState,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { useConfirm } from "@/components/useConfirm";
import { formatDhakaDateTime } from "@/lib/format";
import type { Report, ReportStatus } from "@/lib/types";
import { AdminShell } from "../_components/AdminShell";

interface DecideReportResponse {
  report: Report;
  voidedHolds: number;
  openedExceptions: number;
}

export default function AdminReportsPage() {
  const { apiFetch } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | ReportStatus>("all");
  const [loading, setLoading] = useState<boolean>(true);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const { confirm, confirmDialog } = useConfirm();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ reports: Report[] }>("/api/admin/reports");
      setReports(res.reports ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load reports."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleDecision = async (
    rep: Report,
    action: "dismiss" | "uphold_withdraw" | "remove_post" | "suspend_user"
  ) => {
    const note = (notes[rep.id] ?? "").trim();
    if (note.length < 3) {
      setError("Write a note of at least 3 characters before you decide.");
      return;
    }

    if (action !== "dismiss") {
      const paidOrders = Number(rep.affected_paid_orders ?? 0);
      const accepted = await confirm({
        ...(action === "uphold_withdraw"
          ? {
              title: `Take ${rep.listing_title || "this listing"} off sale?`,
              message:
                paidOrders > 0
                  ? `Unpaid reservations are cancelled and ${paidOrders} paid order${paidOrders === 1 ? "" : "s"} will be paused until you review ${paidOrders === 1 ? "it" : "them"}.`
                  : "The listing is withdrawn and unpaid reservations are cancelled.",
              confirmLabel: "Take off sale",
            }
          : action === "remove_post"
            ? {
                title: `Remove ${rep.post_title || "this post"}?`,
                message: "Nobody will be able to see the post any more.",
                confirmLabel: "Remove post",
              }
            : {
                title: `Suspend ${rep.reported_user_name || "this user"}?`,
                message: "They will be signed out right away and cannot sign in until reactivated.",
                confirmLabel: "Suspend account",
              }),
        danger: true,
      });
      if (!accepted) return;
    }

    setBusyId(rep.id);
    setError(null);
    setToast(null);
    try {
      const outcome = await apiFetch<DecideReportResponse>(
        `/api/admin/reports/${rep.id}/decide`,
        {
          method: "POST",
          json: {
            action,
            resolution_note: note,
          },
        }
      );

      if (action === "uphold_withdraw") {
        setToast(
          `The listing is off sale. ${outcome.voidedHolds} unpaid reservation(s) cancelled and ${outcome.openedExceptions} paid order(s) paused.`
        );
      } else if (action === "dismiss") {
        setToast("The report was dismissed.");
      } else if (action === "remove_post") {
        setToast("The post was removed.");
      } else {
        setToast("The account was suspended and signed out.");
      }

      await loadReports();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save your decision.");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    if (statusFilter === "all") return reports;
    return reports.filter((r) => r.report_status === statusFilter);
  }, [reports, statusFilter]);

  return (
    <AdminShell
      title="Reports"
      subtitle="Reports from users about listings, community posts and sellers."
      actions={
        <button
          type="button"
          onClick={() => void loadReports()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {confirmDialog}
      {/* Status Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            { key: "all", label: "All" },
            { key: "open", label: "Open" },
            { key: "reviewing", label: "In Review" },
            { key: "resolved_upheld", label: "Upheld" },
            { key: "dismissed", label: "Dismissed" },
          ] as { key: "all" | ReportStatus; label: string }[]
        ).map((tab) => {
          const count =
            tab.key === "all"
              ? reports.length
              : reports.filter((r) => r.report_status === tab.key).length;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              aria-pressed={statusFilter === tab.key}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                statusFilter === tab.key
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-white text-[#4B5563] hover:bg-[#F2EFE9]"
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {error && <ErrorBanner message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Decision saved"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 rounded-2xl border border-[#E5E0D6] bg-white" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No reports here"
          description="New reports from users will appear here."
          icon={<Flag className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((rep) => {
            const isActionable =
              rep.report_status === "open" || rep.report_status === "reviewing";
            const paidAffected = Number(rep.affected_paid_orders ?? 0);

            return (
              <article
                key={rep.id}
                className={`rounded-2xl border bg-white p-5 ${
                  isActionable && paidAffected > 0
                    ? "border-[#DC2626]"
                    : "border-[#E5E0D6]"
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#162040]">
                        Report #{rep.id}
                      </span>
                      <StatusBadge status={rep.report_status} size="md" />
                      {rep.listing_id && (
                        <span className="rounded bg-[#FEF6E6] border border-[#C97A10]/35 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#8A5106]">
                          Listing #{rep.listing_id}
                        </span>
                      )}
                      {rep.post_id && (
                        <span className="rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#162040]">
                          Community Post #{rep.post_id}
                        </span>
                      )}
                      {rep.reported_user_id && (
                        <span className="rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#162040]">
                          User #{rep.reported_user_id}
                        </span>
                      )}
                      {paidAffected > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#DC2626] px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          {paidAffected} paid order{paidAffected > 1 ? "s" : ""} affected
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-base font-bold text-[#162040]">
                      {rep.listing_title
                        ? `Listing: ${rep.listing_title}`
                        : rep.post_title
                          ? `Community Post: ${rep.post_title}`
                          : `Reported Account: ${rep.reported_user_name || `#${rep.reported_user_id}`}`}
                    </h2>

                    <p className="text-xs text-[#667085]">
                      Filed by <strong className="text-[#162040]">{rep.reporter_name}</strong> ·{" "}
                      <span className="font-mono tabular-nums">
                        {formatDhakaDateTime(rep.created_at)}
                      </span>
                    </p>

                    <p className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs text-[#111827]">
                      <strong>Report Reason:</strong> {rep.report_reason}
                    </p>

                    {rep.resolution_note && (
                      <p className="text-xs text-[#4B5563]">
                        <strong>Resolution ({rep.reviewed_by_name}):</strong> {rep.resolution_note}
                      </p>
                    )}
                  </div>

                  {/* Moderation Triage Decision Panel */}
                  {isActionable && (
                    <div className="flex flex-col gap-2.5 lg:w-96">
                      <textarea
                        rows={2}
                        value={notes[rep.id] ?? ""}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                        }
                        aria-label={`Decision note for report ${rep.id}`}
                        placeholder="Why did you decide this? (required)"
                        className="w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827]"
                      />

                      <div className="flex flex-col gap-2">
                        {rep.listing_id && (
                          <button
                            type="button"
                            disabled={busyId === rep.id}
                            onClick={() => void handleDecision(rep, "uphold_withdraw")}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C8373C] disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {paidAffected > 0
                                ? `Take off sale and pause ${paidAffected} paid order${paidAffected > 1 ? "s" : ""}`
                                : "Take listing off sale"}
                            </span>
                          </button>
                        )}

                        {rep.post_id && (
                          <button
                            type="button"
                            disabled={busyId === rep.id}
                            onClick={() => void handleDecision(rep, "remove_post")}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C8373C] disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove post</span>
                          </button>
                        )}

                        <div className="flex gap-2">
                          {rep.reported_user_id && (
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() => void handleDecision(rep, "suspend_user")}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#C97A10]/45 bg-[#FEF6E6] px-3 py-2 text-xs font-semibold text-[#8A5106] hover:bg-[#FDEBC8] disabled:opacity-50 cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Suspend User</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyId === rep.id}
                            onClick={() => void handleDecision(rep, "dismiss")}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Dismiss Report</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AdminShell>
  );
}
