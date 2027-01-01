"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  FileText,
  RefreshCw,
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
import type { AccountStatus, SellerType, VerificationStatus } from "@/lib/types";
import { AdminShell } from "../_components/AdminShell";

interface AdminSellerRow {
  id: number;
  user_id: number;
  seller_type: SellerType;
  business_name: string | null;
  verification_document_path: string | null;
  verification_status: VerificationStatus;
  verified_by: number | null;
  verified_by_name: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  account_status: AccountStatus;
}

export default function AdminSellersKycPage() {
  const { apiFetch } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [sellers, setSellers] = useState<AdminSellerRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  // Signed document links by seller profile id, removed again when they stop working
  const [documentLinks, setDocumentLinks] = useState<Record<number, string>>({});
  const [documentLoadingId, setDocumentLoadingId] = useState<number | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const loadSellers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await apiFetch<{ sellers: AdminSellerRow[] }>(`/api/admin/sellers${qs}`);
      setSellers(res.sellers ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load seller applications."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, statusFilter]);

  useEffect(() => {
    void loadSellers();
  }, [loadSellers]);

  const loadDocument = async (seller: AdminSellerRow) => {
    setDocumentLoadingId(seller.id);
    setError(null);
    try {
      const res = await apiFetch<{ signedUrl: string; expiresInSeconds?: number }>(
        `/api/admin/sellers/${seller.id}/document`
      );
      setDocumentLinks((prev) => ({ ...prev, [seller.id]: res.signedUrl }));
      window.setTimeout(
        () =>
          setDocumentLinks((prev) => {
            const next = { ...prev };
            if (next[seller.id] === res.signedUrl) delete next[seller.id];
            return next;
          }),
        (res.expiresInSeconds ?? 180) * 1000
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not open this document.");
    } finally {
      setDocumentLoadingId(null);
    }
  };

  const handleAction = async (
    seller: AdminSellerRow,
    action: "approve" | "reject" | "suspend"
  ) => {
    setError(null);
    setToast(null);
    const reason = (reasons[seller.id] ?? "").trim();
    if (action === "reject" && reason.length < 3) {
      setError(
        `Write a reason of at least 3 characters before rejecting ${seller.business_name || seller.full_name}.`
      );
      return;
    }
    if (action !== "approve") {
      const name = seller.business_name || seller.full_name;
      const accepted = await confirm(
        action === "reject"
          ? {
              title: `Reject ${name}?`,
              message: `They will see this reason: "${reason}"`,
              confirmLabel: "Reject application",
              danger: true,
            }
          : {
              title: `Suspend ${name}?`,
              message: "They will be signed out right away and cannot sign in until reactivated.",
              confirmLabel: "Suspend account",
              danger: true,
            }
      );
      if (!accepted) return;
    }

    setBusyId(seller.id);
    try {
      await apiFetch("/api/admin/sellers", {
        method: "PATCH",
        json: {
          profile_id: seller.id,
          action,
          rejection_reason: action === "reject" ? reason : null,
        },
      });
      setToast(
        action === "approve"
          ? `${seller.business_name || seller.full_name} is approved and can start selling.`
          : action === "reject"
            ? `${seller.business_name || seller.full_name} was rejected.`
            : `${seller.email} is suspended and signed out.`
      );
      await loadSellers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update this seller.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminShell
      title="Sellers"
      subtitle="Check each application and its document before you approve it."
      actions={
        <button
          type="button"
          onClick={() => void loadSellers()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {confirmDialog}
      {/* Status Filters */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { key: "", label: "All" },
          { key: "pending", label: "Waiting" },
          { key: "approved", label: "Approved" },
          { key: "rejected", label: "Rejected" },
        ].map((tab) => (
          <button
            key={tab.key || "all"}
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
          title="Seller updated"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl border border-[#E5E0D6] bg-white" />
          ))}
        </div>
      ) : sellers.length === 0 ? (
        <EmptyState
          title="No applications here"
          description="New seller applications will appear here."
          icon={<BadgeCheck className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="space-y-4">
          {sellers.map((s) => (
            <article
              key={s.id}
              className="rounded-2xl border border-[#E5E0D6] bg-white p-5"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">

                    <StatusBadge status={s.verification_status} size="md" />
                    <StatusBadge status={s.account_status} size="sm" />
                    <span className="rounded-md bg-[#F2EFE9] px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#162040]">
                      {s.seller_type.replace(/_/g, " ")}
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-bold text-[#162040]">
                    {s.business_name || s.full_name}
                  </h2>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#4B5563]">
                    <span>
                      Applicant: <strong className="text-[#162040]">{s.full_name}</strong>
                    </span>
                    <span className="font-mono">{s.email}</span>
                    {s.phone && <span className="font-mono">{s.phone}</span>}
                    <span>
                      Submitted:{" "}
                      <span className="font-mono tabular-nums">
                        {formatDhakaDateTime(s.created_at)}
                      </span>
                    </span>
                  </div>

                  {s.verification_document_path && (
                    <div>
                      {documentLinks[s.id] ? (
                        <a
                          href={documentLinks[s.id]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E2954]"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open document (link works for 3 minutes)</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled={documentLoadingId === s.id}
                          onClick={() => void loadDocument(s)}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#162040]/25 bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-60 cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {documentLoadingId === s.id ? "Getting link..." : "View document"}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {s.rejection_reason && (
                    <p className="rounded-lg border border-[#DC2626]/35 bg-[#FDECEC] px-3 py-2 text-xs text-[#B91C1C]">
                      <strong>Rejected because:</strong> {s.rejection_reason}
                    </p>
                  )}

                  {s.verified_at && (
                    <p className="text-[11px] text-[#667085]">
                      Last reviewed by {s.verified_by_name || `Admin #${s.verified_by}`} on{" "}
                      <span className="font-mono tabular-nums">
                        {formatDhakaDateTime(s.verified_at)}
                      </span>
                    </p>
                  )}
                </div>

                {/* Action Controls */}
                <div className="flex flex-col gap-2.5 lg:w-80">
                  <input
                    type="text"
                    value={reasons[s.id] ?? ""}
                    onChange={(e) =>
                      setReasons((prev) => ({ ...prev, [s.id]: e.target.value }))
                    }
                    aria-label={`Reason for rejecting ${s.business_name || s.full_name}`}
                    placeholder="Reason (needed to reject)"
                    className="w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] placeholder:text-[#667085]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === s.id || s.verification_status === "approved"}
                      onClick={() => void handleAction(s, "approve")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B7A57] px-3 py-2 text-xs font-semibold text-white hover:bg-[#096347] disabled:opacity-45 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === s.id || s.verification_status === "rejected"}
                      onClick={() => void handleAction(s, "reject")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#DC2626] px-3 py-2 text-xs font-semibold text-white hover:bg-[#C8373C] disabled:opacity-45 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === s.id || s.account_status === "suspended" || s.role === "admin"}
                      onClick={() => void handleAction(s, "suspend")}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-45 cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Suspend</span>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
