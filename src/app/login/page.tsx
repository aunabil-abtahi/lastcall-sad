"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { User } from "@/lib/types";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { safeNextPath } from "@/lib/safe-redirect";
import { BrandMark } from "@/components/BrandMark";
import {
  ErrorBanner,
  InlineFieldError,
  SuccessToast,
} from "@/components/StateViews";

interface DemoAccount {
  label: string;
  roleTag: string;
  email: string;
  password: string;
  accent: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: "Buyer (Rahim)",
    roleTag: "Buyer",
    email: "buyer@lastcall.test",
    password: "Demo@1234",
    accent: "bg-[#E9F7F1] text-[#0B7A57]",
  },
  {
    label: "Food Kitchen",
    roleTag: "Food Seller",
    email: "food@lastcall.test",
    password: "Demo@1234",
    accent: "bg-[#E9F7F1] text-[#0B7A57]",
  },
  {
    label: "Bus Desk",
    roleTag: "Bus Operator",
    email: "bus@lastcall.test",
    password: "Demo@1234",
    accent: "bg-[#FEF6E6] text-[#8A5106]",
  },
  {
    label: "Event Organizer",
    roleTag: "Events",
    email: "events@lastcall.test",
    password: "Demo@1234",
    accent: "bg-[#F2EFE9] text-[#162040]",
  },
  {
    label: "Ticket Reseller",
    roleTag: "Reseller",
    email: "reseller@lastcall.test",
    password: "Demo@1234",
    accent: "bg-[#FEF6E6] text-[#8A5106]",
  },
  {
    label: "Admin Desk",
    roleTag: "Admin",
    email: "admin@lastcall.test",
    password: "Admin@1234",
    accent: "bg-[#162040] text-white",
  },
];

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { apiFetch, refresh } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [filledNotice, setFilledNotice] = useState<string | null>(null);

  const nextUrl = safeNextPath(searchParams.get("next"));

  const doSignIn = async (loginEmail: string, loginPassword: string) => {
    setEmailError(null);
    setPasswordError(null);
    setSubmitError(null);

    const trimmedEmail = loginEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setEmailError("Enter a valid email address.");
      return;
    }
    if (!loginPassword || loginPassword.length < 6) {
      setPasswordError("Enter your account password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: User; csrfToken: string }>("/api/auth/login", {
        method: "POST",
        json: { email: trimmedEmail, password: loginPassword },
      });
      await refresh();

      if (nextUrl) {
        router.push(nextUrl);
      } else if (res.user.role === "admin") {
        router.push("/admin");
      } else if (res.user.role === "seller") {
        router.push("/seller/dashboard");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : "Sign-in failed. Verify your email and password."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await doSignIn(email, password);
  };

  const handleQuickFill = (acc: DemoAccount) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setEmailError(null);
    setPasswordError(null);
    setSubmitError(null);
    setFilledNotice(`Filled ${acc.label} (${acc.email}). Click Sign In to continue.`);
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-[#E5E0D6] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <div>
            <h1 className="font-display text-2xl font-bold text-[#162040]">
              Sign In to LastCall
            </h1>
            <p className="text-xs text-[#667085]">
              Time-Sensitive Surplus Food &amp; Verified Tickets · Bangladesh
            </p>
          </div>
        </div>

        {submitError && (
          <ErrorBanner title="Authentication error" message={submitError} className="mt-5" />
        )}
        {filledNotice && (
          <SuccessToast
            title={filledNotice}
            onDismiss={() => setFilledNotice(null)}
            className="mt-5"
          />
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-[#162040]">
              Email Address <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              placeholder="buyer@lastcall.test"
              className="mt-1.5 w-full rounded-xl border border-[#E5E0D6] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#667085] focus:border-[#162040]"
            />
            <InlineFieldError message={emailError} />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-semibold text-[#162040]"
            >
              Password <span className="text-[#DC2626]">*</span>
            </label>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#E5E0D6] bg-white py-2.5 pr-11 pl-3.5 text-sm text-[#111827] placeholder:text-[#667085] focus:border-[#162040]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-[#667085] hover:text-[#162040] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <InlineFieldError message={passwordError} />
          </div>

          {/* NFR-SEC-03 Throttle Notice */}
          <div className="flex items-start gap-2 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs text-[#4B5563]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#162040]" aria-hidden="true" />
            <span>
              5 failed attempts within 5 minutes trigger a temporary server-side sign-in throttle.
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#162040] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Verifying Session..." : "Sign In"}</span>
          </button>
        </form>

        {/* One-Click Demo Account Quick-Fill Drawer */}
        <div className="mt-6 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5]">
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-expanded={drawerOpen}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-[#162040] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#C97A10]" aria-hidden="true" />
              <span>Quick Test Accounts</span>
            </span>
            {drawerOpen ? (
              <ChevronUp className="h-4 w-4 text-[#667085]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#667085]" />
            )}
          </button>

          {drawerOpen && (
            <div className="border-t border-[#E5E0D6] p-3.5 space-y-2.5">
              <p className="text-[11px] text-[#667085]">
                Select any seeded role to auto-fill email &amp; password, or click Instant Login.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <div
                    key={acc.email}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleQuickFill(acc)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${acc.accent}`}>
                        {acc.roleTag}
                      </span>
                      <p className="mt-1 truncate font-mono text-[11px] font-semibold text-[#162040]">
                        {acc.email}
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(acc.password);
                        void doSignIn(acc.email, acc.password);
                      }}
                      title={`Instant sign in as ${acc.label}`}
                      className="shrink-0 rounded-md border border-[#E5E0D6] bg-[#FAF8F5] p-1.5 text-[#162040] hover:bg-[#162040] hover:text-white cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-[#4B5563]">
          New to LastCall Bangladesh?{" "}
          <Link
            href={nextUrl ? `/register?next=${encodeURIComponent(nextUrl)}` : "/register"}
            className="font-semibold text-[#162040] underline hover:text-[#0B7A57]">
            Create a free Buyer account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-12 text-center text-sm text-[#667085]">
          Loading sign-in form...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
