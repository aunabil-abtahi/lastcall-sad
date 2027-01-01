"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save, ShieldCheck, Store, Ticket, User as UserIcon } from "lucide-react";
import type { Location, User } from "@/lib/types";
import { formatDhakaDateTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import {
  DetailSkeleton,
  ErrorBanner,
  InlineFieldError,
  SuccessToast,
} from "@/components/StateViews";

export default function ProfilePage() {
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch, refresh } = useAuth();

  const [profile, setProfile] = useState<User | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [locationId, setLocationId] = useState<string>("");
  const [canSellIndividual, setCanSellIndividual] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const loadProfile = useCallback(async () => {
    setError(null);
    try {
      const [profRes, locRes] = await Promise.all([
        apiFetch<{ user: User }>("/api/profile"),
        apiFetch<{ locations: Location[] }>("/api/locations"),
      ]);
      setProfile(profRes.user);
      setLocations(locRes.locations ?? []);
      setFullName(profRes.user.full_name ?? "");
      setPhone(profRes.user.phone ?? "");
      setLocationId(profRes.user.location_id ? String(profRes.user.location_id) : "");
      setCanSellIndividual(Boolean(profRes.user.can_sell_individual));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load your profile.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push("/login?next=/profile");
      return;
    }
    setLoading(true);
    void loadProfile();
  }, [authLoading, authenticated, loadProfile, router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldError(null);
    setPhoneError(null);
    setSaved(false);

    if (fullName.trim().length < 2) {
      setFieldError("Full name must be at least 2 characters.");
      return;
    }
    if (phone.trim() && !/^(\+?880|0)1[3-9]\d{8}$/.test(phone.trim())) {
      setPhoneError("Enter a valid Bangladesh phone number (e.g. 017XXXXXXXX).");
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{ user: User }>("/api/profile", {
        method: "PATCH",
        json: {
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          location_id: locationId ? Number(locationId) : null,
          // Only buyers see this switch, and the server refuses changes from anyone else
          can_sell_individual: profile?.role === "buyer" ? canSellIndividual : undefined,
        },
      });
      setProfile(res.user);
      setSaved(true);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save profile changes.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <DetailSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#667085] uppercase">
            Account settings
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            Account Profile
          </h1>
        </div>
        {profile && <StatusBadge status={profile.account_status} size="md" />}
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadProfile()} />}
      {saved && (
        <SuccessToast
          title="Profile updated"
          message="Your account details and permissions have been saved."
          onDismiss={() => setSaved(false)}
        />
      )}

      {/* Role & Seller KYC Summary Strip */}
      {profile && (
        <section className="rounded-2xl border border-[#E5E0D6] bg-white p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#162040] text-white">
              <UserIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-lg font-bold text-[#162040]">{profile.full_name}</p>
              <p className="font-mono text-xs text-[#667085]">{profile.email}</p>
              <p className="mt-0.5 text-xs text-[#4B5563]">
                Role: <strong className="capitalize">{profile.role}</strong> · Joined{" "}
                {formatDhakaDateTime(profile.created_at)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile.seller_profile?.verification_status === "approved" ||
            profile.can_sell_individual ? (
              <Link
                href="/seller/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B7A57] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096446]"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Seller Studio</span>
              </Link>
            ) : (
              <Link
                href="/seller-apply"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#162040] bg-white px-4 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {profile.seller_profile
                    ? `Seller Application (${profile.seller_profile.verification_status})`
                    : "Apply to Sell as a Business"}
                </span>
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Editable Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prof-name" className="block text-sm font-semibold text-[#162040]">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040]"
            />
            <InlineFieldError message={fieldError} />
          </div>

          <div>
            <label htmlFor="prof-phone" className="block text-sm font-semibold text-[#162040]">
              Bangladesh Phone
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+88017XXXXXXXX"
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 font-mono text-sm text-[#111827] focus:border-[#162040]"
            />
            <InlineFieldError message={phoneError} />
          </div>
        </div>

        <div>
          <label htmlFor="prof-location" className="block text-sm font-semibold text-[#162040]">
            Default City / Area Hub
          </label>
          <select
            id="prof-location"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 text-sm text-[#162040] focus:border-[#162040]"
          >
            <option value="">No default hub</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.area}, {loc.city}
              </option>
            ))}
          </select>
        </div>

        {/* FR-USER-02 Individual Reseller Self-Activation */}
        {profile?.role === "buyer" && (
          <div className="rounded-xl border border-[#C97A10]/40 bg-[#FEF6E6]/60 p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={canSellIndividual}
                onChange={(e) => setCanSellIndividual(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[#C97A10] accent-[#162040]"
              />
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-[#162040]">
                  <Ticket className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
                  <span>Let me resell event and bus tickets</span>
                </p>
                <p className="mt-1 text-xs text-[#4B5563]">
                  You can list tickets you own with proof, and an administrator checks each one. You
                  can still buy as usual. Selling food needs a separate business application.
                </p>
              </div>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D6] pt-4">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#0B7A57]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Terms accepted
          </span>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? "Saving..." : "Save Profile"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
