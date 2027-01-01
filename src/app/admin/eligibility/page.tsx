"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useConfirm } from "@/components/useConfirm";
import { formatBDT, formatDhakaDateTime, formatHandoverMethod, formatRelativeTime } from "@/lib/format";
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
  "The issuer or bus operator is real and still operating",
  "The proof shows an unused ticket that belongs to the seller",
  "The issuer or operator allows the ticket to change hands",
  "The handover deadline is before the event or departure",
  "The same ticket is not already listed or sold",
  "The way the ticket will be handed over is clear",
];

const OBSERVED_STATUS_OPTIONS = [
  "Valid and can be transferred",
  "Duplicate ticket",
  "Transfer not allowed by the issuer",
  "Transfer rules unknown",
  "Proof expired or does not match",
];

const POLICY_FLAG_LABELS: Record<string, string> = {
  PROHIBITED_TRANSFER_POLICY: "The issuer does not allow transfers",
  UNKNOWN_ISSUER_POLICY: "The issuer's transfer rules are unknown",
};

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
  const { confirm, confirmDialog } = useConfirm();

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
          err instanceof ApiError ? err.message : "Could not load the tickets."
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

  // Start a fresh form only when another ticket is selected, so a refresh keeps what was typed
  const formListingId = useRef<number | null>(null);
  useEffect(() => {
    if (!selectedItem || formListingId.current === selectedItem.listing.id) return;
    formListingId.current = selectedItem.listing.id;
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
    setChecks(CHECKLIST_ITEMS.map(() => false));
    setObservedStatus(OBSERVED_STATUS_OPTIONS[isDup ? 1 : hasProhibited ? 2 : hasUnknown ? 3 : 0]);
  }, [selectedItem]);

  const handleLoadEvidence = async (evidenceId: number) => {
    setEvidenceLoadingId(evidenceId);
    setError(null);
    try {
      const data = await apiFetch<EvidencePreviewPayload>(
        `/api/admin/evidence/${evidenceId}`
      );
      setEvidencePreviews((prev) => ({ ...prev, [evidenceId]: data }));
      if (data.signedUrl) {
        // Take the link away once it stops working
        window.setTimeout(
          () =>
            setEvidencePreviews((prev) => {
              if (prev[evidenceId]?.signedUrl !== data.signedUrl) return prev;
              const next = { ...prev };
              delete next[evidenceId];
              return next;
            }),
          (data.expiresInSeconds ?? 180) * 1000
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not open this proof."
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
      setError("Write a reason of at least 3 characters.");
      return;
    }
    if (decision === "approved" && !allChecksPassed) {
      setError("Tick all six checks before you approve this ticket.");
      return;
    }
    const accepted = await confirm(
      decision === "approved"
        ? {
            title: `Approve ${selectedItem.listing.title}?`,
            message: "The ticket goes on sale right away.",
            confirmLabel: "Approve ticket",
          }
        : {
            title: `Reject ${selectedItem.listing.title}?`,
            message: `The seller will see this reason: "${reason.trim()}"`,
            confirmLabel: "Reject ticket",
            danger: true,
          }
    );
    if (!accepted) return;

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
          ? `${selectedItem.listing.title} is now on sale.`
          : `${selectedItem.listing.title} was rejected and the seller was told why.`
      );
      await loadQueue(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not save your decision."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const duplicateCount = items.filter((i) => i.duplicate_warning.has_duplicate).length;

  return (
    <AdminShell
      title="Ticket approvals"
      subtitle="Check the proof for each event or bus ticket before it goes on sale."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#C97A10]/40 bg-[#FEF6E6] px-3 py-1 font-mono text-xs font-semibold text-[#8A5106] tabular-nums">
            {items.length} shown · {duplicateCount} possible duplicate{duplicateCount === 1 ? "" : "s"}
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
      {confirmDialog}
      {/* Queue Filter Pills */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {[
          { key: "pending_review", label: "Waiting for review" },
          { key: "published", label: "Approved" },
          { key: "rejected", label: "Rejected" },
          { key: "all", label: "All" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            aria-pressed={statusFilter === tab.key}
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

      {error && <ErrorBanner message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Decision saved"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 animate-pulse">
          <div className="h-[520px] rounded-2xl border border-[#E5E0D6] bg-white lg:col-span-3" />
          <div className="h-[520px] rounded-2xl border border-[#E5E0D6] bg-white lg:col-span-5" />
          <div className="h-[520px] rounded-2xl border border-[#E5E0D6] bg-white lg:col-span-4" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Nothing to show"
          description="No event or bus tickets match this filter."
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
              <h2 className="font-display text-sm font-bold text-[#162040]">Tickets</h2>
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
                    aria-pressed={isSelected}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#162040] bg-[#FAF8F5] ring-2 ring-[#162040]/15"
                        : isDup
                          ? "border-[#DC2626]/50 bg-[#FDECEC]/45 hover:bg-[#FDECEC]/80"
                          : "border-[#E5E0D6] bg-white hover:bg-[#FAF8F5]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#667085]">
                        #{item.listing.id}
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
                        <span className="inline-flex items-center gap-1 rounded bg-[#DC2626] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                          Duplicate
                        </span>
                      )}
                      {hasPolicyFlag && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#FEF6E6] border border-[#C97A10]/45 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8A5106]">
                          Check transfer rules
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
                    Listing #{selectedItem.listing.id}
                  </p>
                  <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
                    {selectedItem.listing.title}
                  </h2>
                </div>
                <StatusBadge status={selectedItem.listing.listing_status} size="md" />
              </div>

              {/* Canonical Opaque Reference Duplicate Check Banner (FR-EVENT-03 / FR-BUS-02) */}
              {selectedItem.duplicate_warning.has_duplicate ? (
                <div className="rounded-xl border border-[#DC2626] bg-[#FDECEC] p-3.5 text-xs text-[#7F1D1D]">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                    <div>
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#B91C1C]">
                        Possible duplicate ticket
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
                    <strong>No duplicate found.</strong> This ticket number is not listed or sold
                    anywhere else on LastCall.
                  </span>
                </div>
              )}

              {/* Policy Warning Strip (FR-VERIFY-01 / FR-TRANS-03) */}
              {selectedItem.policy_flags.length > 0 && (
                <div className="rounded-xl border border-[#C97A10]/45 bg-[#FEF6E6] p-3.5 text-xs text-[#713F12]">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#8A5106]">
                    Check before approving
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedItem.policy_flags.map((flag) => (
                      <span
                        key={flag}
                        className="rounded border border-[#C97A10]/40 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#8A5106]"
                      >
                        {POLICY_FLAG_LABELS[flag] ?? flag.replace(/_/g, " ").toLowerCase()}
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
                    <span>Ticket details</span>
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
                      <dt className="text-[#667085]">Departs</dt>
                      <dd className="mt-0.5 font-mono text-[#162040] tabular-nums">
                        {formatDhakaDateTime(selectedItem.listing.bus_details.departure_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Hand over by</dt>
                      <dd className="mt-0.5 font-mono text-[#B91C1C] tabular-nums">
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
                      <dt className="text-[#667085]">Event starts</dt>
                      <dd className="mt-0.5 font-mono text-[#162040] tabular-nums">
                        {formatDhakaDateTime(selectedItem.listing.event_details.event_start_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#667085]">Hand over by</dt>
                      <dd className="mt-0.5 font-mono text-[#B91C1C] tabular-nums">
                        {formatDhakaDateTime(selectedItem.listing.event_details.transfer_deadline_at)}
                      </dd>
                    </div>
                  </dl>
                )}

                <div className="mt-3 border-t border-[#E5E0D6] pt-2.5 text-xs text-[#4B5563]">
                  <strong>Seller:</strong> {selectedItem.listing.seller_display_name} ·{" "}
                  <strong>Handover:</strong>{" "}
                  {formatHandoverMethod(
                    selectedItem.listing.bus_details?.permitted_handover_method ||
                      selectedItem.listing.event_details?.permitted_handover_method ||
                      "—"
                  )}
                </div>
              </div>

              {/* PRIVATE EVIDENCE VAULT (Dark Deep Harbor Navy panel matching Stitch 08 & Figma 07) */}
              <div className="overflow-hidden rounded-xl border border-[#162040] bg-[#162040] text-white">
                <div className="flex items-center justify-between gap-2 border-b border-white/15 px-4 py-3">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Private proof, administrators only</span>
                  </div>
                  <Eye className="h-4 w-4 text-white/70" aria-hidden="true" />
                </div>

                <div className="space-y-3 p-4">
                  {selectedItem.evidence.length === 0 ? (
                    <p className="text-xs text-white/75">
                      No proof was attached.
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
                                  ? "Opening..."
                                  : preview
                                    ? "Get a new link"
                                    : "View proof"}
                              </span>
                            </button>
                          </div>

                          {/* Decrypted Admin-Only Verification Context */}
                          {preview && (
                            <div className="mt-3 rounded-lg bg-white p-3.5 text-[#111827]">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D6] pb-2">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0B7A57]">
                                  Ticket reference
                                </span>
                                {preview.adminVerificationContext?.private_reference && (
                                  <span className="rounded border border-[#162040]/25 bg-[#FAF8F5] px-2 py-0.5 font-mono text-xs font-bold text-[#162040]">
                                    {preview.adminVerificationContext.private_reference}
                                  </span>
                                )}
                              </div>

                              {preview.signedUrl ? (
                                <a
                                  href={preview.signedUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#162040] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E2954]"
                                >
                                  <span>
                                    Open document (link works for{" "}
                                    {Math.round((preview.expiresInSeconds ?? 180) / 60)} minutes)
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
                    Earlier decisions ({selectedItem.previous_decisions.length})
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
          {selectedItem && selectedItem.listing.listing_status !== "pending_review" && (
            <section
              aria-label="Decision"
              className="h-fit rounded-2xl border border-[#E5E0D6] bg-white p-5 lg:col-span-4"
            >
              <h2 className="font-display text-base font-bold text-[#162040]">Already decided</h2>
              <p className="mt-2 text-sm text-[#4B5563]">
                This ticket is no longer waiting for review. The earlier decisions are listed with
                its details.
              </p>
            </section>
          )}
          {selectedItem?.listing.listing_status === "pending_review" && (
            <section
              aria-label="Decision"
              className="rounded-2xl border border-[#E5E0D6] bg-white p-5 lg:col-span-4"
            >
              <div className="flex items-center justify-between border-b border-[#E5E0D6] pb-3">
                <h2 className="font-display text-base font-bold text-[#162040]">
                  Your decision
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                    allChecksPassed
                      ? "bg-[#E9F7F1] text-[#0B7A57]"
                      : "bg-[#FEF6E6] text-[#8A5106]"
                  }`}
                >
                  {passedCount} of 6 checked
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
                    Issuer or operator *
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
                    What did you find? *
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
                    Handover method (needed to approve)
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
                    Reason for your decision *
                  </label>
                  <textarea
                    id="elg-reason"
                    rows={3}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Green Line confirmed the seat and allows a name change at the Arambagh counter."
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
                    <span>{submitting ? "Saving..." : "Approve"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting || reason.trim().length < 3}
                    onClick={() => void submitDecision("rejected")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DC2626] bg-[#DC2626] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#C8373C] disabled:opacity-45 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? "Saving..." : "Reject"}</span>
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
