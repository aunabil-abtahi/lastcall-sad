"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  Bus,
  CheckCircle2,
  FileText,
  Lock,
  ShieldCheck,
  Ticket,
  Upload,
  UserCheck,
  UtensilsCrossed,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  ErrorBanner,
  InlineFieldError,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDhakaDateTime } from "@/lib/format";
import type { SellerProfile, SellerType } from "@/lib/types";

interface SellerApplyResponse {
  profile: SellerProfile | null;
}

const SELLER_TYPE_CARDS: {
  value: SellerType;
  title: string;
  desc: string;
  requirements: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: "food_business",
    title: "Commercial Food Business",
    desc: "Restaurants, bakeries, cafés, and caterers publishing multi-unit surplus food lots with dynamic time-decay pricing.",
    requirements: "Trade License / BSTI / Restaurant Business Registration",
    Icon: UtensilsCrossed,
  },
  {
    value: "event_organizer",
    title: "Event Organizer",
    desc: "Verified concert, festival, sports, and conference organizers issuing structured Dhaka events and serialized tickets.",
    requirements: "Organization Trade License / Venue Authorization Letter",
    Icon: Ticket,
  },
  {
    value: "bus_operator",
    title: "Intercity Bus Operator Desk",
    desc: "Authorized intercity coach counters (Green Line, Hanif, Shyamoli, Desh Travels) managing counter-transferable bus seats.",
    requirements: "BRTA / Operator Counter Authorization & Trade License",
    Icon: Bus,
  },
  {
    value: "individual_ticket_seller",
    title: "Verified Individual Reseller",
    desc: "KYC-verified individual ticket holder reselling unused Event or Intercity Bus tickets via Admin Eligibility Review.",
    requirements: "Synthetic NID / Student ID Proof (sealed in private-evidence)",
    Icon: UserCheck,
  },
];

export default function SellerApplyPage() {
  const { user, authenticated, loading: authLoading, apiFetch, refresh } = useAuth();

  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);
  const [sellerType, setSellerType] = useState<SellerType>("food_business");
  const [businessName, setBusinessName] = useState<string>("");
  const [docReference, setDocReference] = useState<string>("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const [submittingKyc, setSubmittingKyc] = useState<boolean>(false);
  const [activatingIndividual, setActivatingIndividual] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!authenticated) {
      setLoadingProfile(false);
      return;
    }
    setLoadingProfile(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<SellerApplyResponse>("/api/seller/apply", {
        method: "GET",
      });
      setProfile(data.profile ?? null);
      if (data.profile) {
        setSellerType(data.profile.seller_type);
        setBusinessName(data.profile.business_name ?? "");
        setDocReference(data.profile.verification_document_path ?? "");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Could not load your current Seller KYC profile.");
      }
    } finally {
      setLoadingProfile(false);
    }
  }, [apiFetch, authenticated]);

  useEffect(() => {
    if (!authLoading) {
      void loadProfile();
    }
  }, [authLoading, loadProfile]);

  const handleActivateIndividual = async () => {
    setActivatingIndividual(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiFetch("/api/profile", {
        method: "PATCH",
        json: { can_sell_individual: true },
      });
      await refresh();
      setSuccessMsg(
        "Individual Ticket Reseller access activated (FR-USER-02). You can now submit owned Event & Intercity Bus tickets for Admin Eligibility Review."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Failed to activate individual reseller access."
      );
    } finally {
      setActivatingIndividual(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const selected = e.target.files?.[0] ?? null;
    if (!selected) {
      setDocFile(null);
      return;
    }
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
    if (!allowed.has(selected.type)) {
      setFileError(
        "Unsupported file type. Upload JPEG, PNG, WebP, or PDF only (FR-SELLER-03)."
      );
      setDocFile(null);
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setFileError("Verification document must be 10 MB or smaller (FR-SELLER-03).");
      setDocFile(null);
      return;
    }
    setDocFile(selected);
    if (!docReference.trim()) {
      setDocReference(`kyc/${selected.name}`);
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (businessName.trim().length < 2) {
      setErrorMsg("Please enter a valid business, organization, or seller display name.");
      return;
    }
    if (!docFile && docReference.trim().length < 3) {
      setErrorMsg(
        "Please attach a Trade License / NID verification file or enter a synthetic document reference."
      );
      return;
    }
    if (fileError) {
      setErrorMsg(fileError);
      return;
    }

    setSubmittingKyc(true);
    try {
      let res: SellerApplyResponse;
      if (docFile) {
        const formData = new FormData();
        formData.append("seller_type", sellerType);
        formData.append("business_name", businessName.trim());
        if (docReference.trim()) {
          formData.append("verification_document_path", docReference.trim());
        }
        formData.append("verification_document", docFile);
        res = await apiFetch<SellerApplyResponse>("/api/seller/apply", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await apiFetch<SellerApplyResponse>("/api/seller/apply", {
          method: "POST",
          json: {
            seller_type: sellerType,
            business_name: businessName.trim(),
            verification_document_path: docReference.trim(),
          },
        });
      }

      setProfile(res.profile);
      await refresh();
      setSuccessMsg(
        "Seller KYC application submitted and queued for Administrator review (FR-SELLER-02)."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Failed to submit Seller KYC application."
      );
    } finally {
      setSubmittingKyc(false);
    }
  };

  if (authLoading || loadingProfile) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="space-y-4 animate-pulse">
          <div className="h-8 w-64 rounded bg-[#F2EFE9]" />
          <div className="h-36 rounded-2xl border border-[#E5E0D6] bg-white" />
          <div className="h-80 rounded-2xl border border-[#E5E0D6] bg-white" />
        </div>
      </div>
    );
  }

  if (!authenticated || !user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#E5E0D6] bg-[#F2EFE9] text-[#162040]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#162040]">
            Sign in to Apply as a LastCall Seller
          </h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            Create or sign in to a buyer account first. Public registration never self-grants
            commercial seller or administrator roles (FR-USER-01).
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/seller-apply"
              className="rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg border border-[#E5E0D6] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] hover:bg-[#F2EFE9]"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E5E0D6] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0B7A57]">
            SELLER ONBOARDING &amp; KYC · FR-USER-02 / FR-SELLER-01..03
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#162040] sm:text-3xl">
            Become a Verified LastCall Seller
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Activate individual ticket reselling immediately, or apply for commercial business KYC
            to rescue time-sensitive surplus food lots and organize events.
          </p>
        </div>
        {(user.can_sell_individual ||
          user.seller_profile?.verification_status === "approved" ||
          user.role === "admin") && (
          <Link
            href="/seller/dashboard"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#162040] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954]"
          >
            <span>Open Seller Studio</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {errorMsg && (
        <ErrorBanner
          title="KYC Request Issue"
          message={errorMsg}
          className="mt-6"
        />
      )}
      {successMsg && (
        <SuccessToast
          title="Seller Onboarding Updated"
          message={successMsg}
          onDismiss={() => setSuccessMsg(null)}
          className="mt-6"
        />
      )}

      {/* Current Application Status Banner */}
      {profile && (
        <section
          aria-label="Current Seller KYC Status"
          className={`mt-6 rounded-2xl border p-5 ${
            profile.verification_status === "approved"
              ? "border-[#0B7A57]/35 bg-[#E9F7F1]"
              : profile.verification_status === "rejected"
                ? "border-[#E6484D]/45 bg-[#FDECEC]"
                : "border-[#C97A10]/40 bg-[#FEF6E6]"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={profile.verification_status} size="md" />
                <span className="font-mono text-xs font-semibold uppercase text-[#162040]">
                  {profile.seller_type.replace(/_/g, " ")}
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#162040]">
                {profile.business_name || user.full_name}
              </h2>
              <p className="text-xs text-[#4B5563]">
                Submitted{" "}
                <span className="font-mono tabular-nums">
                  {formatDhakaDateTime(profile.created_at)}
                </span>
                {profile.verified_at && (
                  <>
                    {" "}
                    · Reviewed{" "}
                    <span className="font-mono tabular-nums">
                      {formatDhakaDateTime(profile.verified_at)}
                    </span>
                  </>
                )}
              </p>
              {profile.verification_status === "rejected" && profile.rejection_reason && (
                <div className="mt-2 rounded-lg border border-[#E6484D]/35 bg-white/80 px-3.5 py-2.5 text-sm text-[#B9282E]">
                  <strong>Admin Rejection Reason:</strong> {profile.rejection_reason}
                  <span className="block mt-1 text-xs text-[#4B5563]">
                    Update your business details or proof below and resubmit for review.
                  </span>
                </div>
              )}
              {profile.verification_status === "pending" && (
                <p className="pt-1 text-xs text-[#713F12]">
                  Your documents are sealed in the private-evidence vault awaiting administrator
                  approval. You may still update your application below if needed.
                </p>
              )}
            </div>
            {profile.verification_status === "approved" && (
              <Link
                href="/seller/listings/new"
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#0B7A57] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096347]"
              >
                <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                <span>Launch Listing Studio</span>
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Path A: Self-Activated Individual Ticket Reseller (FR-USER-02) */}
      <section className="mt-6 rounded-2xl border border-[#E5E0D6] bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#162040]/15 bg-[#F2EFE9] text-[#162040]">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                INSTANT ACTIVATION · FR-USER-02
              </p>
              <h2 className="font-display text-lg font-bold text-[#162040]">
                Individual Ticket Reseller Access
              </h2>
              <p className="mt-1 text-sm text-[#4B5563]">
                Have an unused concert pass or intercity bus ticket? Activate individual selling
                immediately while retaining full buyer privileges. Every Event &amp; Bus ticket
                still passes Admin Eligibility Review before publication.
              </p>
            </div>
          </div>

          {user.can_sell_individual ? (
            <div className="flex shrink-0 items-center gap-2 rounded-xl border border-[#0B7A57]/30 bg-[#E9F7F1] px-4 py-2.5 text-sm font-semibold text-[#0B7A57]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Active on Account</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleActivateIndividual}
              disabled={activatingIndividual}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {activatingIndividual
                  ? "Activating..."
                  : "Activate Individual Reseller"}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Path B: Commercial Seller KYC Application Form */}
      <form
        onSubmit={handleSubmitKyc}
        className="mt-6 rounded-2xl border border-[#E5E0D6] bg-white p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E0D6] pb-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0B7A57]">
              COMMERCIAL &amp; VERIFIED KYC · FR-SELLER-01..03
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
              Seller KYC Verification Application
            </h2>
            <p className="mt-1 text-sm text-[#4B5563]">
              Choose your commercial category and attach Trade License, Operator Permit, or NID
              verification proof. Documents are stored exclusively in{" "}
              <code className="rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-xs text-[#162040]">
                private-evidence
              </code>{" "}
              (NFR-PRIV-01).
            </p>
          </div>
          <Building2 className="hidden h-7 w-7 shrink-0 text-[#667085] sm:block" aria-hidden="true" />
        </div>

        {/* Seller Type Selector Grid */}
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-[#162040]">
            1. Select Seller Category *
          </legend>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SELLER_TYPE_CARDS.map(({ value, title, desc, requirements, Icon }) => {
              const selected = sellerType === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSellerType(value)}
                  className={`flex flex-col items-start rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    selected
                      ? "border-[#162040] bg-[#FAF8F5] ring-2 ring-[#162040]/15"
                      : "border-[#E5E0D6] bg-white hover:bg-[#FAF8F5]"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                          selected
                            ? "bg-[#162040] text-white"
                            : "bg-[#F2EFE9] text-[#162040]"
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="font-display text-sm font-bold text-[#162040]">
                        {title}
                      </span>
                    </div>
                    {selected && (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-[#0B7A57]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">{desc}</p>
                  <p className="mt-2 font-mono text-[11px] text-[#667085]">
                    Proof: {requirements}
                  </p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Business Details & Private Evidence Proof */}
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="kyc-business-name"
              className="block text-sm font-semibold text-[#162040]"
            >
              2. Business / Organization / Display Name *
            </label>
            <input
              id="kyc-business-name"
              type="text"
              required
              minLength={2}
              maxLength={140}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder={
                sellerType === "food_business"
                  ? "e.g., Dhanmondi Artisan Bakery & Kitchen"
                  : sellerType === "event_organizer"
                    ? "e.g., Dhaka Live Concerts Ltd."
                    : sellerType === "bus_operator"
                      ? "e.g., Green Line Arambagh Counter Desk"
                      : "e.g., Rafiqul Islam — Verified Reseller"
              }
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#667085] focus:border-[#162040] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="kyc-doc-ref"
              className="block text-sm font-semibold text-[#162040]"
            >
              3. Trade License / NID / Permit Reference *
            </label>
            <input
              id="kyc-doc-ref"
              type="text"
              maxLength={500}
              value={docReference}
              onChange={(e) => setDocReference(e.target.value)}
              placeholder="e.g., TRAD/DSCC/2026-04182 or synthetic-nid-kyc-09.pdf"
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-sm text-[#111827] placeholder:text-[#667085] focus:border-[#162040] focus:bg-white focus:outline-none"
            />
            <p className="mt-1 text-xs text-[#667085]">
              Academic prototype note: use synthetic license/NID numbers only (Section 6.1).
            </p>
          </div>
        </div>

        {/* File Upload Box */}
        <div className="mt-5">
          <label
            htmlFor="kyc-doc-file"
            className="block text-sm font-semibold text-[#162040]"
          >
            4. Attach Verification Document (Optional Upload · JPEG, PNG, WebP, or PDF ≤ 10 MB)
          </label>
          <div className="mt-1.5 flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-[#C97A10]/45 bg-[#FAF8F5] p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#162040] text-white">
                {docFile ? (
                  <FileText className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Upload className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#162040] truncate">
                  {docFile
                    ? `${docFile.name} (${Math.max(1, Math.round(docFile.size / 1024))} KB)`
                    : "Upload to Supabase private-evidence bucket"}
                </p>
                <p className="text-xs text-[#667085]">
                  Strictly restricted to Admin KYC reviewers via short-lived signed URLs.
                </p>
              </div>
            </div>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-[#E5E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{docFile ? "Change File" : "Choose File"}</span>
              <input
                id="kyc-doc-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
          <InlineFieldError message={fileError} />
        </div>

        {/* Privacy Notice + Submit */}
        <div className="mt-6 flex flex-col gap-4 border-t border-[#E5E0D6] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-xs text-[#4B5563]">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#C97A10]"
              aria-hidden="true"
            />
            <span>
              Commercial applications stay <strong>pending</strong> until approved by a LastCall
              administrator (FR-SELLER-02). Never upload real personal NID documents in demo mode.
            </span>
          </div>
          <button
            type="submit"
            disabled={submittingKyc}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
          >
            <BadgeCheck className="h-4 w-4" aria-hidden="true" />
            <span>
              {submittingKyc
                ? "Submitting KYC..."
                : profile?.verification_status === "rejected"
                  ? "Resubmit Revised KYC"
                  : profile
                    ? "Update KYC Application"
                    : "Submit KYC Application"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
