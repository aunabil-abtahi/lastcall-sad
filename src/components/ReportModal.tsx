"use client";

import React, { useState } from "react";
import { Flag, X } from "lucide-react";
import { ApiError, useAuth } from "./AuthProvider";
import { ErrorBanner, InlineFieldError, SuccessToast } from "./StateViews";

export interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  targetLabel: string;
  listingId?: number;
  postId?: number;
  reportedUserId?: number;
}

const PRESET_REASONS = [
  "Suspicious or duplicate ticket / PNR listing",
  "Misleading pickup window or food description",
  "Handover refusal or unverified transfer terms",
  "Prohibited item (e.g. non-transferable NID ticket)",
  "Abusive or off-topic community content",
];

export function ReportModal({
  open,
  onClose,
  targetLabel,
  listingId,
  postId,
  reportedUserId,
}: ReportModalProps) {
  const { authenticated, apiFetch } = useAuth();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldError(null);

    if (!authenticated) {
      setError("Please sign in before submitting a safety or integrity report.");
      return;
    }

    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setFieldError("Please describe the issue in at least 10 characters.");
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch("/api/reports", {
        method: "POST",
        json: {
          listing_id: listingId,
          post_id: postId,
          reported_user_id: reportedUserId,
          report_reason: trimmed,
        },
      });
      setSubmitted(true);
      setReason("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#162040]/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E5E0D6] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FDECEC] text-[#B9282E]">
              <Flag className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="report-modal-title" className="font-display text-lg font-bold text-[#162040]">
                Report Integrity Issue
              </h2>
              <p className="text-xs text-[#667085]">{targetLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setError(null);
              onClose();
            }}
            aria-label="Close report dialog"
            className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2EFE9] hover:text-[#162040] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-4">
            <SuccessToast
              title="Report logged for Admin Desk triage"
              message="Per SRS FR-ADMIN-05 (D6), existing paid orders remain intact while an administrator reviews your report."
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  onClose();
                }}
                className="rounded-lg bg-[#162040] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E2954] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && <ErrorBanner message={error} />}

            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-[#4B5563] uppercase">
                Quick templates
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setReason(preset);
                      setFieldError(null);
                    }}
                    className="rounded-full border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-1 text-xs text-[#162040] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="report-reason-input"
                className="block text-sm font-medium text-[#162040]"
              >
                Describe what happened <span className="text-[#E6484D]">*</span>
              </label>
              <textarea
                id="report-reason-input"
                rows={4}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                placeholder="Include counter name, timing details, or handover discrepancy..."
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#667085] focus:border-[#162040]"
              />
              <InlineFieldError message={fieldError} />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E5E0D6] bg-white px-4 py-2 text-sm font-medium text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#E6484D] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#C9363B] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default ReportModal;
