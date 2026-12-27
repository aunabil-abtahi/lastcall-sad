"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp, RefreshCw, ScrollText } from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { EmptyState, ErrorBanner } from "@/components/StateViews";
import { formatDhakaDateTime } from "@/lib/format";
import type { AuditLog } from "@/lib/types";
import { AdminShell } from "../_components/AdminShell";

function computeChangedKeys(
  oldData: Record<string, unknown> | null,
  newData: Record<string, unknown> | null
): string[] {
  const keys = new Set<string>([
    ...Object.keys(oldData ?? {}),
    ...Object.keys(newData ?? {}),
  ]);
  const changed: string[] = [];
  for (const k of keys) {
    const a = JSON.stringify(oldData?.[k] ?? null);
    const b = JSON.stringify(newData?.[k] ?? null);
    if (a !== b) changed.push(k);
  }
  return changed;
}

export default function AdminAuditLogsPage() {
  const { apiFetch } = useAuth();
  const [tableFilter, setTableFilter] = useState<string>("");
  const [limit, setLimit] = useState<string>("100");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (tableFilter) qs.set("table", tableFilter);
      qs.set("limit", limit);
      const res = await apiFetch<{ logs: AuditLog[] }>(
        `/api/admin/audit-logs?${qs.toString()}`
      );
      setLogs(res.logs ?? []);
      if (res.logs?.length && expandedId === null) {
        setExpandedId(res.logs[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load PostgreSQL audit logs.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, tableFilter, limit, expandedId]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <AdminShell
      title="Immutable Database Audit Logs"
      subtitle="Inspect PL/pgSQL trigger-captured JSONB before/after diffs across listings, sale_units, and seller_profiles with attributable actor IDs (NFR-INT-02)."
      actions={
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {/* Filters */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E0D6] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: "", label: "All Triggered Tables" },
            { key: "listings", label: "listings" },
            { key: "sale_units", label: "sale_units" },
            { key: "seller_profiles", label: "seller_profiles" },
          ].map((t) => (
            <button
              key={t.key || "all"}
              type="button"
              onClick={() => setTableFilter(t.key)}
              className={`rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold cursor-pointer ${
                tableFilter === t.key
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-[#FAF8F5] text-[#162040] hover:bg-[#F2EFE9]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="audit-limit" className="font-semibold text-[#4B5563]">
            Rows:
          </label>
          <select
            id="audit-limit"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1 font-mono text-xs text-[#162040]"
          >
            <option value="50">50</option>
            <option value="100">100</option>
            <option value="200">200</option>
          </select>
        </div>
      </div>

      {error && <ErrorBanner message={error} className="mb-5" />}

      {loading ? (
        <div className="h-72 animate-pulse rounded-2xl border border-[#E5E0D6] bg-white" />
      ) : logs.length === 0 ? (
        <EmptyState
          title="No audit log entries recorded yet"
          description="Updating listing statuses/prices, unit holds/sales, or Seller KYC profiles automatically writes JSONB diffs via PostgreSQL triggers."
          icon={<ScrollText className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="space-y-3">
          {logs.map((log) => {
            const isOpen = expandedId === log.id;
            const changedKeys = computeChangedKeys(log.old_data, log.new_data);
            return (
              <div
                key={log.id}
                className="overflow-hidden rounded-2xl border border-[#E5E0D6] bg-white"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : log.id)}
                  className="flex w-full flex-col gap-2 px-5 py-3.5 text-left transition-colors hover:bg-[#FAF8F5] sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#667085] tabular-nums">
                      #AUD-{log.id}
                    </span>
                    <span className="rounded bg-[#162040] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {log.table_name}
                    </span>
                    <span className="rounded border border-[#E5E0D6] bg-[#FAF8F5] px-2 py-0.5 font-mono text-[11px] font-bold text-[#162040] tabular-nums">
                      record #{log.record_id}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        log.action === "DELETE"
                          ? "bg-[#FDECEC] text-[#B9282E]"
                          : log.action === "INSERT"
                            ? "bg-[#E9F7F1] text-[#0B7A57]"
                            : "bg-[#FEF6E6] text-[#8A5106]"
                      }`}
                    >
                      {log.action}
                    </span>
                    {changedKeys.length > 0 && (
                      <span className="font-mono text-[11px] text-[#0B7A57]">
                        changed: {changedKeys.join(", ")}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-[#667085]">
                    <span>
                      Actor:{" "}
                      <strong className="text-[#162040]">
                        {log.actor_name || (log.actor_id ? `User #${log.actor_id}` : "System")}
                      </strong>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {formatDhakaDateTime(log.changed_at)}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-[#162040]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#667085]" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-[#E5E0D6] bg-[#FAF8F5] p-4">
                    {/* Changed Field Summary Table */}
                    {changedKeys.length > 0 && (
                      <div className="mb-4 overflow-x-auto rounded-xl border border-[#E5E0D6] bg-white">
                        <table className="w-full min-w-[520px] border-collapse text-left font-mono text-xs">
                          <thead>
                            <tr className="border-b border-[#E5E0D6] bg-[#F2EFE9] text-[10px] uppercase tracking-wider text-[#667085]">
                              <th className="px-3 py-2">Field</th>
                              <th className="px-3 py-2">Before (old_data)</th>
                              <th className="px-3 py-2">After (new_data)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E0D6]">
                            {changedKeys.map((k) => (
                              <tr key={k}>
                                <td className="px-3 py-2 font-semibold text-[#162040]">{k}</td>
                                <td className="px-3 py-2 text-[#B9282E]">
                                  {JSON.stringify(log.old_data?.[k] ?? null)}
                                </td>
                                <td className="px-3 py-2 font-semibold text-[#0B7A57]">
                                  {JSON.stringify(log.new_data?.[k] ?? null)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Raw JSONB Side-by-Side */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#B9282E]">
                          old_data (JSONB)
                        </p>
                        <pre className="max-h-56 overflow-auto rounded-xl border border-[#E5E0D6] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#111827]">
                          {JSON.stringify(log.old_data, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0B7A57]">
                          new_data (JSONB)
                        </p>
                        <pre className="max-h-56 overflow-auto rounded-xl border border-[#E5E0D6] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#111827]">
                          {JSON.stringify(log.new_data, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </AdminShell>
  );
}
