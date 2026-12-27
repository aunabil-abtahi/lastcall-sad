"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Eye,
  FileSearch,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  XCircle,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CategoryPill } from "@/components/CategoryPill";
import {
  EmptyState,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { formatBDT, formatDhakaDateTime, formatRelativeTime } from "@/lib/format";
import type { AdminEligibilityQueueItem } from "@/lib/types";
import { AdminShell } from "../_components/AdminShell";

interface EvidencePreviewPayload {
  evidence: {
    id: number;
    evidence_type: string;
    storage_path: string;
    summary_note: string | null;
    uploader_name?: string;
    created_at: string;
  };
  signedUrl: string | null;
  expiresInSeconds?: number;
  mode: string;
  note?: string;
  adminVerificationContext?: {
    issuer_slug: string | null;
    canonical_ref_hash_prefix: string | null;
    private_reference: string | null;
  };
}

const CHECKLIST_ITEMS = [
  "1. Issuer / Operator Identified & Active",
  "2. Unused Booking / Ownership Evidence Valid",
  "3. Issuer / Operator Permits Name / Counter Transfer (No NID Lock)",
  "4. Transfer Cutoff <= Event Start / Bus Departure (FR-LIST-10)",
  "5. Canonical Reference Hash Unique — No Active/Sold Duplicate",
  "6. Supported Handover Channel & Evidence Documented",
];

const OBSERVED_STATUS_OPTIONS = [
  "Verified Active & Transferable",
  "Duplicate Canonical Reference Detected",
  "Non-Transferable / Prohibited Issuer Policy",
  "Unknown Issuer Policy (Insufficient Evidence)",
  "Expired or Mismatched Booking Evidence",
];

export default function AdminEligibilityDeskPage() {
  const { apiFetch } = useAuth();

  const [statusFilter, setStatusFilter] = useState<string>("pending_review");
  const [items, setItems] = useState<AdminEligibilityQueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Evidence Vault preview state
  const [evidenceLoadingId, setEvidenceLoadingId] = useState<number | null>(null);
  const [evidencePreviews, setEvidencePreviews] = useState<Record<number, EvidencePreviewPayload>>(
    {}
  );

  // 6-Point Checklist & Decision form state
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false, false, false]);
  const [issuerSource, setIssuerSource] = useState<string>("");
  const [observedStatus, setObservedStatus] = useState<string>(OBSERVED_STATUS_OPTIONS[0]);
  const [handoverMethod, setHandoverMethod] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadQueue = useCallback(
    async (keepSelectedId?: number | null) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<{ items: AdminEligibilityQueueItem[] }>(
          `/api/admin/eligibility?status=${encodeURIComponent(statusFilter)}`
        );
        const list = res.items ?? [];
        setItems(list);
        if (list.length === 0) {
          setSelectedId(null);
        } else if (keepSelectedId && list.some((i) => i.listing.id === keepSelectedId)) {
          setSelectedId(keepSelectedId);
        } else {
          setSelectedId(list[0].listing.id);
        }
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Failed to load Eligibility Review queue."
        );
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, statusFilter]
  );

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const selectedItem = useMemo(
    () => items.find((i) => i.listing.id === selectedId) ?? null,
    [items, selectedId]
  );

  // Sync decision form defaults when selected submission changes
  useEffect(() => {
    if (!selectedItem) return;
    const l = selectedItem.listing;
    const isDup = selectedItem.duplicate_warning.has_duplicate;
    const hasProhibited = selectedItem.policy_flags.includes("PROHIBITED_TRANSFER_POLICY");
    const hasUnknown = selectedItem.policy_flags.includes("UNKNOWN_ISSUER_POLICY");

    const source =
      l.bus_details?.operator_name ||
      l.event_details?.issuer_name ||
      l.seller_display_name;
    const method =
      l.bus_details?.permitted_handover_method ||
      l.event_details?.permitted_handover_method ||
      "";

    setIssuerSource(source);
    setHandoverMethod(method);
    setReason("");

    if (isDup) {
      setObservedStatus("Duplicate Canonical Reference Detected");
      setChecks([true, true, true, true, false, true]);
    } else if (hasProhibited) {
      setObservedStatus("Non-Transferable / Prohibited Issuer Policy");
      setChecks([true, true, false, true, true, false]);
    } else if (hasUnknown) {
      setObservedStatus("Unknown Issuer Policy (Insufficient Evidence)");
      setChecks([true, false, false, true, true, false]);
    } else {
      setObservedStatus("Verified Active & Transferable");
      setChecks([false, false, false, false, !isDup, false]);
    }
  }, [selectedItem]);

  const handleLoadEvidence = async (evidenceId: number) => {
    setEvidenceLoadingId(evidenceId);
    setError(null);
    try {
      const data = await apiFetch<EvidencePreviewPayload>(
        `/api/admin/evidence/${evidenceId}`
      );
      setEvidencePreviews((prev) => ({ ...prev, [evidenceId]: data }));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to fetch signed admin evidence preview."
      );
    } finally {
      setEvidenceLoadingId(null);
    }
  };

  const toggleCheck = (index: number) => {
    setChecks((prev) => prev.map((v, i) => (i === index ? !v : v)));
  };

  const passedCount = checks.filter(Boolean).length;
  const allChecksPassed = passedCount === CHECKLIST_ITEMS.length;

  const submitDecision = async (decision: "approved" | "rejected") => {
    if (!selectedItem) return;
    setError(null);
    setToast(null);

    if (reason.trim().length < 3) {
      setError("Mandatory Decision Reason (min 3 characters) is required for audit trail (FR-VERIFY-03).");
      return;
    }
    if (decision === "approved" && !allChecksPassed) {
      setError("All 6 Eligibility Verification Checklist points must pass before publishing live (FR-VERIFY-01).");
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/eligibility/${selectedItem.listing.id}/decide`, {
        method: "POST",
        json: {
          decision,
          issuer_source: issuerSource.trim(),
          observed_status: observedStatus,
          permitted_handover_method: handoverMethod.trim() || null,
          reason: reason.trim(),
          checklist_passed: allChecksPassed,
        },
      });
      setToast(
        decision === "approved"
          ? `Listing #${selectedItem.listing.id} (${selectedItem.listing.title}) APPROVED & PUBLISHED LIVE. Decision logged in eligibility_decisions & audit_logs.`
          : `Listing #${selectedItem.listing.id} (${selectedItem.listing.title}) REJECTED with recorded reason and seller notified.`
      );
      await loadQueue(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to record eligibility decision."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const duplicateCount = items.filter((i) => i.duplicate_warning.has_duplicate).length;

  return (
    <AdminShell
      title="Entitlement Eligibility Review Desk"
      subtitle="3-pane Event Ticket & Intercity Bus verification desk backed by Private Evidence Vault (NFR-PRIV-01) and Canonical Duplicate Guard (FR-EVENT-03 / FR-BUS-02)."
      eyebrow="ADMIN REVIEW DESK · PRIVATE EVIDENCE VAULT & CANONICAL DUPLICATE GUARD"
      actions={
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[#C97A10]/40 bg-[#FEF6E6] px-3 py-1 font-mono text-xs font-semibold text-[#8A5106] tabular-nums">
            {items.length} QUEUED · {duplicateCount} DUPLICATE ALERT
          </span>
          <button
            type="button"
            onClick={() => void loadQueue(selectedId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      {/* Queue Filter Pills */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {[
          { key: "pending_review", label: "Pending Review Queue" },
          { key: "published", label: "Approved & Live" },
          { key: "rejected", label: "Rejected History" },
          { key: "all", label: "All Entitlements" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === tab.key
                ? "border-[#162040] bg-[#162040] text-white"
                : "border-[#E5E0D6] bg-white text-[#4B5563] hover:bg-[#F2EFE9]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner title="Eligibility Decision Blocked" message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Eligibility Decision Recorded"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 animate-pulse">
          <div className="h-[520px] rounded-2xl border border-[#E5E0D6] bg-white lg:col-span-3" />
          <div className="h-[520px] rounded-2xl border border-[#E5E0D6] bg-white lg:col-span-5" />
          <div className="h-[520px] rounded-2xl border border-[#E5E0D6] bg-white lg:col-span-4" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Eligibility queue is clear"
          description="No Event Ticket or Intercity Bus submissions match this queue filter right now."
          icon={<FileSearch className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        /* 3-Pane Split Desk matching Stitch 08 & Figma 07 */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT PANE: Pending Review Queue */}
          <section
            aria-label="Review Queue"
            className="rounded-2xl border border-[#E5E0D6] bg-white p-4 lg:col-span-3"
          >
            <div className="flex items-center justify-between border-b border-[#E5E0D6] pb-3">
              <h2 className="font-display text-sm font-bold text-[#162040]">Review Queue</h2>
              <span className="rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[11px] font-bold text-[#162040] tabular-nums">
                {items.length}
              </span>
            </div>

            <div className="mt-3 space-y-2.5 max-h-[680px] overflow-y-auto pr-0.5">
              {items.map((item) => {
                const isSelected = item.listing.id === selectedId;
                const isDup = item.duplicate_warning.has_duplicate;
                const hasPolicyFlag = item.policy_flags.some(
                  (f) => f === "PROHIBITED_TRANSFER_POLICY" || f === "UNKNOWN_ISSUER_POLICY"
                );
                return (
                  <button
                    key={item.listing.id}
                    type="button"
                    onClick={() => setSelectedId(item.listing.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#162040] bg-[#FAF8F5] ring-2 ring-[#162040]/15"
                        : isDup
                          ? "border-[#E6484D]/50 bg-[#FDECEC]/45 hover:bg-[#FDECEC]/80"
                          : "border-[#E5E0D6] bg-white hover:bg-[#FAF8F5]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#667085]">
                        #ELG-{item.listing.id}
                      </span>
                      <span className="font-mono text-[10px] text-[#667085]">
                        {formatRelativeTime(item.listing.created_at)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs font-bold text-[#162040] line-clamp-2">
                      {item.listing.title}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <CategoryPill category={item.listing.category} size="sm" />
                      {isDup && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#E6484D] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                          DUPLICATE
                        </span>
                      )}
                      {hasPolicyFlag && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#FEF6E6] border border-[#C97A10]/45 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8A5106]">
                          POLICY FLAG
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#667085]">
                      <span className="truncate max-w-[130px]">{item.listing.seller_display_name}</span>
                      <span className="font-mono font-semibold text-[#162040] tabular-nums">
                        {formatBDT(item.listing.sale_price_minor)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* CENTER PANE: Submission Details + Canonical Guard + Private Evidence Vault */}
          {selectedItem && (
            <section
              aria-label="Submission and Private Evidence Vault"
              className="space-y-4 rounded-2xl border border-[#E5E0D6] bg-white p-5 lg:col-span-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D6] pb-3">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    SUBMISSION #{selectedItem.listing.id} · UNIT #{selectedItem.sale_unit.id}
                  </p>
                  <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
                    {selectedItem.listing.title}
                  </h2>
                </div>
                <StatusBadge status={selectedItem.listing.listing_status} size="md" />
              </div>

              {/* Canonical Opaque Reference Duplicate Check Banner (FR-EVENT-03 / FR-BUS-02) */}
              {selectedItem.duplicate_warning.has_duplicate ? (
                <div className="rounded-xl border border-[#E6484D] bg-[#FDECEC] p-3.5 text-xs text-[#7F1D1D]">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#E6484D]" aria-hidden="true" />
                    <div>
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#B9282E]">
                        CANONICAL OPAQUE REF DUPLICATE WARNING (FR-EVENT-03 / FR-BUS-02)
                      </p>
                      <p className="mt-1 leading-relaxed">
                        {selectedItem.duplicate_warning.reason}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-xl border border-[#0B7A57]/30 bg-[#E9F7F1] px-3.5 py-2.5 text-xs text-[#065F46]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
                  <span>
                    <strong>Canonical Duplicate Check: CLEAR</strong> — 0 active, held, or sold
                    matches for issuer{" "}
                    <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px] text-[#0B7A57]">
                      {selectedItem.duplicate_warning.issuer_slug || "verified"}
                    </code>
                    .
                  </span>
                </div>
              )}

              {/* Policy Warning Strip (FR-VERIFY-01 / FR-TRANS-03) */}
              {selectedItem.policy_flags.length > 0 && (
                <div className="rounded-xl border border-[#C97A10]/45 bg-[#FEF6E6] p-3.5 text-xs text-[#713F12]">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#8A5106]">
                    AUTOMATED POLICY FLAGS DETECTED
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedItem.policy_flags.map((flag) => (
                      <span
                        key={flag}
                        className="rounded border border-[#C97A10]/40 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#8A5106]"
                      >
                        {flag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Ticket Metadata Summary */}
              <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#E5E0D6] pb-2.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    {selectedItem.listing.category === "bus_ticket" ? (
                      <Bus className="h-3.5 w-3.5 text-[#C97A10]" aria-hidden="true" />
                    ) : (
                      <Ticket className="h-3.5 w-3.5 text-[#C97A10]" aria-hidden="true" />
                    )}
                    <span>Ticket Metadata Summary</span>
                  </span>
                  <span className="font-mono text-sm font-bold text-[#162040] tabular-nums">
                    {formatBDT(selectedItem.listing.sale_price_minor)}{" "}
                    <span className="text-xs font-normal text-[#667085] line-through">
                      {formatBDT(selectedItem.listing.original_price_minor)}
                    </span>
                  </span>
                </div>

                {selectedItem.listing.bus_details && (
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                    <div>
                      <dt className="text-[#667085]">Operator &amp; Coach</dt>
                      <dd className="mt-0.5 font-semibold text-[#162040]">
                        {selectedItem.listing.bus_details.operator_name} ·{" "}
                        <span className="font-mono">
                          {selectedItem.listing.bus_details.coach_number}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Route</dt>
                      <dd className="mt-0.5 font-semibold text-[#162040]">
                        {selectedItem.listing.bus_details.origin_city} →{" "}
                        {selectedItem.listing.bus_details.destination_city}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Seat &amp; Class</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#162040]">
                        Seat {selectedItem.listing.bus_details.seat_number} ·{" "}
                        {selectedItem.listing.bus_details.coach_class}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Boarding Counter</dt>
                      <dd className="mt-0.5 font-medium text-[#162040]">
                        {selectedItem.listing.bus_details.boarding_point}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Departure (+06:00)</dt>
                      <dd className="mt-0.5 font-mono text-[#162040] tabular-nums">
                        {formatDhakaDateTime(selectedItem.listing.bus_details.departure_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Transfer Cutoff</dt>
                      <dd className="mt-0.5 font-mono text-[#B9282E] tabular-nums">
                        {formatDhakaDateTime(selectedItem.listing.bus_details.transfer_deadline_at)}
                      </dd>
                    </div>
                  </dl>
                )}

                {selectedItem.listing.event_details && (
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                    <div>
                      <dt className="text-[#667085]">Issuer / Organizer</dt>
                      <dd className="mt-0.5 font-semibold text-[#162040]">
                        {selectedItem.listing.event_details.issuer_name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Event Name</dt>
                      <dd className="mt-0.5 font-semibold text-[#162040]">
                        {selectedItem.listing.event_details.event_name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Venue</dt>
                      <dd className="mt-0.5 font-medium text-[#162040]">
                        {selectedItem.listing.event_details.venue_name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Seat / Zone / Tier</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#162040]">
                        {selectedItem.listing.event_details.seat_or_tier}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Event Start (+06:00)</dt>
                      <dd className="mt-0.5 font-mono text-[#162040] tabular-nums">
                        {formatDhakaDateTime(selectedItem.listing.event_details.event_start_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Transfer Cutoff</dt>
                      <dd className="mt-0.5 font-mono text-[#B9282E] tabular-nums">
                        {formatDhakaDateTime(selectedItem.listing.event_details.transfer_deadline_at)}
                      </dd>
                    </div>
                  </dl>
                )}

                <div className="mt-3 border-t border-[#E5E0D6] pt-2.5 text-xs text-[#4B5563]">
                  <strong>Seller:</strong> {selectedItem.listing.seller_display_name} ·{" "}
                  <strong>Declared Handover:</strong>{" "}
                  {selectedItem.listing.bus_details?.permitted_handover_method ||
                    selectedItem.listing.event_details?.permitted_handover_method ||
                    "—"}
                </div>
              </div>

              {/* PRIVATE EVIDENCE VAULT (Dark Deep Harbor Navy panel matching Stitch 08 & Figma 07) */}
              <div className="overflow-hidden rounded-xl border border-[#162040] bg-[#162040] text-white">
                <div className="flex items-center justify-between gap-2 border-b border-white/15 px-4 py-3">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>PRIVATE EVIDENCE VAULT (NFR-PRIV-01) · ADMIN REVIEWERS ONLY</span>
                  </div>
                  <Eye className="h-4 w-4 text-white/70" aria-hidden="true" />
                </div>

                <div className="space-y-3 p-4">
                  {selectedItem.evidence.length === 0 ? (
                    <p className="text-xs text-white/75">
                      No private evidence records attached to this submission.
                    </p>
                  ) : (
                    selectedItem.evidence.map((ev) => {
                      const preview = evidencePreviews[ev.id];
                      return (
                        <div
                          key={ev.id}
                          className="rounded-xl border border-white/15 bg-white/10 p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-[11px] font-bold uppercase text-[#93C5FD]">
                                {ev.evidence_type.replace(/_/g, " ")} · #EV-{ev.id}
                              </p>
                              <p className="mt-0.5 truncate font-mono text-xs text-white">
                                {ev.storage_path}
                              </p>
                              {ev.summary_note && (
                                <p className="mt-1 text-xs text-white/80">{ev.summary_note}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={evidenceLoadingId === ev.id}
                              onClick={() => void handleLoadEvidence(ev.id)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-60 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {evidenceLoadingId === ev.id
                                  ? "Decrypting..."
                                  : preview
                                    ? "Refresh Signed URL"
                                    : "Inspect Private Proof"}
                              </span>
                            </button>
                          </div>

                          {/* Decrypted Admin-Only Verification Context */}
                          {preview && (
                            <div className="mt-3 rounded-lg bg-white p-3.5 text-[#111827]">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D6] pb-2">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0B7A57]">
                                  ADMIN-ONLY VERIFIED METADATA · MODE: {preview.mode}
                                </span>
                                {preview.adminVerificationContext?.private_reference && (
                                  <span className="rounded border border-[#162040]/25 bg-[#FAF8F5] px-2 py-0.5 font-mono text-xs font-bold text-[#162040]">
                                    REF: {preview.adminVerificationContext.private_reference}
                                  </span>
                                )}
                              </div>
                              <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                                <p>
                                  <span className="text-[#667085]">Issuer Slug: </span>
                                  <span className="font-mono font-semibold text-[#162040]">
                                    {preview.adminVerificationContext?.issuer_slug || "—"}
                                  </span>
                                </p>
                                <p>
                                  <span className="text-[#667085]">SHA-256 Hash: </span>
                                  <span className="font-mono text-[#162040]">
                                    {preview.adminVerificationContext?.canonical_ref_hash_prefix ||
                                      "—"}
                                  </span>
                                </p>
                              </div>
                              {preview.signedUrl ? (
                                <a
                                  href={preview.signedUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#162040] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E2954]"
                                >
                                  <span>
                                    Open Short-Lived Signed Document ({preview.expiresInSeconds ?? 180}s)
                                  </span>
                                </a>
                              ) : (
                                preview.note && (
                                  <p className="mt-2 rounded bg-[#FEF6E6] px-2.5 py-1.5 text-[11px] text-[#8A5106]">
                                    {preview.note}
                                  </p>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Prior Eligibility Decisions */}
              {selectedItem.previous_decisions.length > 0 && (
                <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Previous Audit Decisions ({selectedItem.previous_decisions.length})
                  </p>
                  <div className="mt-2 space-y-2">
                    {selectedItem.previous_decisions.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-lg border border-[#E5E0D6] bg-white p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge status={d.decision} />
                          <span className="font-mono text-[11px] text-[#667085]">
                            {d.reviewer_name} · {formatDhakaDateTime(d.decided_at)}
                          </span>
                        </div>
                        <p className="mt-1 text-[#111827]">{d.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* RIGHT PANE: 6-Point Eligibility Checklist & Decision Controls */}
          {selectedItem && (
            <section
              aria-label="6-Point Eligibility Verification Decision"
              className="rounded-2xl border border-[#E5E0D6] bg-white p-5 lg:col-span-4"
            >
              <div className="flex items-center justify-between border-b border-[#E5E0D6] pb-3">
                <h2 className="font-display text-base font-bold text-[#162040]">
                  6-Point Eligibility Decision
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                    allChecksPassed
                      ? "bg-[#E9F7F1] text-[#0B7A57]"
                      : "bg-[#FEF6E6] text-[#8A5106]"
                  }`}
                >
                  {passedCount}/6 PASSED
                </span>
              </div>

              {/* Interactive 6-Point Checklist */}
              <div className="mt-3.5 space-y-2">
                {CHECKLIST_ITEMS.map((label, idx) => (
                  <label
                    key={label}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                      checks[idx]
                        ? "border-[#0B7A57]/35 bg-[#E9F7F1]/60 text-[#065F46]"
                        : "border-[#E5E0D6] bg-[#FAF8F5] text-[#111827]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checks[idx]}
                      onChange={() => toggleCheck(idx)}
                      className="mt-0.5 h-4 w-4 rounded border-[#E5E0D6] accent-[#0B7A57]"
                    />
                    <span className="font-medium leading-snug">{label}</span>
                  </label>
                ))}
              </div>

              {/* Structured Audit Decision Fields */}
              <div className="mt-4 space-y-3 border-t border-[#E5E0D6] pt-4">
                <div>
                  <label
                    htmlFor="elg-source"
                    className="block text-xs font-semibold text-[#162040]"
                  >
                    Issuer / Operator Source *
                  </label>
                  <input
                    id="elg-source"
                    type="text"
                    value={issuerSource}
                    onChange={(e) => setIssuerSource(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="elg-observed"
                    className="block text-xs font-semibold text-[#162040]"
                  >
                    Observed Eligibility Status *
                  </label>
                  <select
                    id="elg-observed"
                    value={observedStatus}
                    onChange={(e) => setObservedStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827]"
                  >
                    {OBSERVED_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="elg-handover"
                    className="block text-xs font-semibold text-[#162040]"
                  >
                    Approved Handover Method (required to Approve)
                  </label>
                  <input
                    id="elg-handover"
                    type="text"
                    value={handoverMethod}
                    onChange={(e) => setHandoverMethod(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="elg-reason"
                    className="block text-xs font-semibold text-[#162040]"
                  >
                    Reviewer Decision Reason (Logged in Audit Trail) *
                  </label>
                  <textarea
                    id="elg-reason"
                    rows={3}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Verified Green Line Arambagh counter transfer eligibility, unique canonical PNR hash, and valid cutoff <= departure."
                    className="mt-1 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] placeholder:text-[#667085]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={
                      submitting ||
                      !allChecksPassed ||
                      selectedItem.duplicate_warning.has_duplicate ||
                      reason.trim().length < 3
                    }
                    onClick={() => void submitDecision("approved")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B7A57] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#096347] disabled:opacity-45 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? "Saving..." : "Approve & Publish"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting || reason.trim().length < 3}
                    onClick={() => void submitDecision("rejected")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E6484D] bg-[#E6484D] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#C8373C] disabled:opacity-45 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? "Saving..." : "Reject with Reason"}</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </AdminShell>
  );
}
