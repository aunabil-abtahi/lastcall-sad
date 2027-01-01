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
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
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
    desc: "Restaurants, bakeries, cafés and caterers selling surplus food at prices that drop before closing.",
    requirements: "Trade License / BSTI / Restaurant Business Registration",
    Icon: UtensilsCrossed,
  },
  {
    value: "event_organizer",
    title: "Event Organizer",
    desc: "Concert, festival, sports and conference organizers selling tickets to their own events.",
    requirements: "Organization Trade License / Venue Authorization Letter",
    Icon: Ticket,
  },
  {
    value: "bus_operator",
    title: "Intercity Bus Operator Desk",
    desc: "Intercity coach counters selling seats that can be moved to another passenger's name.",
    requirements: "BRTA / Operator Counter Authorization & Trade License",
    Icon: Bus,
  },
  {
    value: "individual_ticket_seller",
    title: "Individual Reseller",
    desc: "People reselling their own unused event or bus tickets. An administrator checks each ticket.",
    requirements: "NID or student ID (use sample documents only, this is a demo)",
    Icon: UserCheck,
  },
];

export default function SellerApplyPage() {
  const { user, authenticated, loading: authLoading, apiFetch, refresh } = useAuth();

  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);
  const [sellerType, setSellerType] = useState<SellerType>("food_business");
  const [businessName, setBusinessName] = useState<string>("");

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
        "You can now list event and bus tickets you own. An administrator checks each one before it goes on sale."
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
        "Unsupported file type. Upload JPEG, PNG, WebP, or PDF only."
      );
      setDocFile(null);
      return;
    }
    if (selected.size > MAX_UPLOAD_BYTES) {
      setFileError("The document must be 4 MB or smaller.");
      setDocFile(null);
      return;
    }
    setDocFile(selected);
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (businessName.trim().length < 2) {
      setErrorMsg("Please enter a valid business, organization, or seller display name.");
      return;
    }
    if (fileError) {
      setErrorMsg(fileError);
      return;
    }
    if (!docFile && !profile?.verification_document_path) {
      setErrorMsg("Please attach your trade license, permit or NID document.");
      return;
    }

    setSubmittingKyc(true);
    try {
      let res: SellerApplyResponse;
      if (docFile) {
        const formData = new FormData();
        formData.append("seller_type", sellerType);
        formData.append("business_name", businessName.trim());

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
          },
        });
      }

      setProfile(res.profile);
      await refresh();
      setSuccessMsg(
        "Application sent. An administrator will review it."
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
            You need an account first. Then you can apply to sell.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/seller-apply"
              className="rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954]"
            >
              Sign In
            </Link>
            <Link
              href="/register?next=/seller-apply"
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
            SELLER ONBOARDING &amp; KYC
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#162040] sm:text-3xl">
            Sell on LastCall
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Resell your own tickets right away, or apply as a business to sell food, event tickets
            or bus seats.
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
          title="Something needs fixing"
          message={errorMsg}
          className="mt-6"
        />
      )}
      {successMsg && (
        <SuccessToast
          title="Saved"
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
                ? "border-[#DC2626]/45 bg-[#FDECEC]"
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
                <div className="mt-2 rounded-lg border border-[#DC2626]/35 bg-white/80 px-3.5 py-2.5 text-sm text-[#B91C1C]">
                  <strong>Admin Rejection Reason:</strong> {profile.rejection_reason}
                  <span className="block mt-1 text-xs text-[#4B5563]">
                    Update your business details or proof below and resubmit for review.
                  </span>
                </div>
              )}
              {profile.verification_status === "pending" && (
                <p className="pt-1 text-xs text-[#713F12]">
                  An administrator will review your application. You can still update it below.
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
                INSTANT ACTIVATION
              </p>
              <h2 className="font-display text-lg font-bold text-[#162040]">
                Individual Ticket Reseller Access
              </h2>
              <p className="mt-1 text-sm text-[#4B5563]">
                Have a concert or bus ticket you cannot use? Turn on reselling and keep buying as
                usual. An administrator checks each ticket before it goes on sale.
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
      {profile?.verification_status !== "approved" && (
      <form
        onSubmit={handleSubmitKyc}
        className="mt-6 rounded-2xl border border-[#E5E0D6] bg-white p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E0D6] pb-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0B7A57]">
              BUSINESS SELLERS
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
              Business Seller Application
            </h2>
            <p className="mt-1 text-sm text-[#4B5563]">
              Choose what you sell and attach a document that proves it. Only administrators can
              open your document.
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
                  aria-pressed={selected}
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
        <div className="mt-6">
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
                      : "e.g., Rafiqul Islam"
              }
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#667085] focus:border-[#162040] focus:bg-white focus:outline-none"
            />
          </div>

        </div>

        {/* File Upload Box */}
        <div className="mt-5">
          <label
            htmlFor="kyc-doc-file"
            className="block text-sm font-semibold text-[#162040]"
          >
            3. Document{profile?.verification_document_path ? " (leave empty to keep the one you sent)" : " *"}{" "}
            <span className="font-normal text-[#667085]">JPEG, PNG, WebP or PDF, up to 4 MB</span>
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
                    : "No file chosen"}
                </p>
                <p className="text-xs text-[#667085]">
                  Kept private. Only administrators can open it.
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
              You can start selling once an administrator approves your application.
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
                ? "Sending..."
                : profile?.verification_status === "rejected"
                  ? "Send Again"
                  : profile
                    ? "Update Application"
                    : "Send Application"}
            </span>
          </button>
        </div>
      </form>
      )}
    </div>
  );
}
