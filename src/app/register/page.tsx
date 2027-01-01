"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, UserPlus } from "lucide-react";
import type { Location } from "@/lib/types";
import { safeNextPath } from "@/lib/safe-redirect";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { BrandMark } from "@/components/BrandMark";
import { ErrorBanner, InlineFieldError } from "@/components/StateViews";

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const router = useRouter();
  const nextUrl = safeNextPath(useSearchParams().get("next"));
  const { apiFetch, refresh } = useAuth();

  const [locations, setLocations] = useState<Location[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [locationId, setLocationId] = useState<string>("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ locations: Location[] }>("/api/locations")
      .then((res) => setLocations(res.locations ?? []))
      .catch(() => {});
  }, [apiFetch]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = "Enter your full name (2+ characters).";
    if (!email.trim() || !email.includes("@")) next.email = "Enter a valid email address.";
    if (phone.trim() && !/^(\+?880|0)1[3-9]\d{8}$/.test(phone.trim())) {
      next.phone = "Enter a valid Bangladesh phone number (e.g. 017XXXXXXXX or +88017XXXXXXXX).";
    }
    if (password.length < 8) {
      next.password = "Password must be at least 8 characters.";
    }
    if (password !== confirmPassword) {
      next.confirmPassword = "Passwords do not match.";
    }
    if (!termsAccepted) {
      next.terms = "You must accept LastCall Terms & Compliance Policy to register.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      await apiFetch("/api/auth/register", {
        method: "POST",
        json: {
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || undefined,
          password,
          location_id: locationId ? Number(locationId) : undefined,
          terms_accepted: true,
        },
      });
      await refresh();
      router.push(nextUrl ?? "/");
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Could not create account. Please check inputs."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-[#E5E0D6] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <div>
            <h1 className="font-display text-2xl font-bold text-[#162040]">
              Join LastCall Bangladesh
            </h1>
            <p className="text-xs text-[#667085]">
              Create a buyer account. It is free.
            </p>
          </div>
        </div>

        {submitError && (
          <ErrorBanner title="Registration error" message={submitError} className="mt-5" />
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-sm font-semibold text-[#162040]">
              Full Name <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Tanvir Hasan"
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040]"
            />
            <InlineFieldError message={errors.fullName} />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-semibold text-[#162040]">
              Email Address <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040]"
            />
            <InlineFieldError message={errors.email} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-phone" className="block text-sm font-semibold text-[#162040]">
                BD Phone (Optional)
              </label>
              <input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 font-mono text-sm text-[#111827] focus:border-[#162040]"
              />
              <InlineFieldError message={errors.phone} />
            </div>

            <div>
              <label htmlFor="reg-location" className="block text-sm font-semibold text-[#162040]">
                Primary Hub
              </label>
              <select
                id="reg-location"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3 py-2.5 text-sm text-[#162040] focus:border-[#162040]"
              >
                <option value="">Select neighborhood</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.area}, {loc.city}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-pass" className="block text-sm font-semibold text-[#162040]">
                Password <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="reg-pass"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040]"
              />
              <InlineFieldError message={errors.password} />
            </div>

            <div>
              <label htmlFor="reg-confirm" className="block text-sm font-semibold text-[#162040]">
                Confirm Password <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="reg-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040]"
              />
              <InlineFieldError message={errors.confirmPassword} />
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5 space-y-2">
            <label className="flex items-start gap-2.5 text-xs text-[#162040] cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5E0D6] accent-[#162040]"
              />
              <span>
                I accept the{" "}
                <Link href="/terms" target="_blank" className="font-semibold underline text-[#0B7A57]">
                  LastCall terms and ticket transfer rules
                </Link>
                .
              </span>
            </label>
            <InlineFieldError message={errors.terms} />
          </div>

          <div className="flex items-start gap-2 text-xs text-[#667085]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" aria-hidden="true" />
            <span>
              You start as a buyer. You can turn on ticket resale in your profile or apply to sell
              as a business at any time.
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#162040] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Creating Account..." : "Create Account"}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#4B5563]">
          Already registered?{" "}
          <Link
            href={nextUrl ? `/login?next=${encodeURIComponent(nextUrl)}` : "/login"}
            className="font-semibold text-[#162040] underline hover:text-[#0B7A57]">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
