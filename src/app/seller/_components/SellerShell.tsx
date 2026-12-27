"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  CalendarPlus,
  LayoutDashboard,
  Lock,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { DhakaClockChip } from "@/components/CountdownBadge";
import { StatusBadge } from "@/components/StatusBadge";
import type { SellerType, User } from "@/lib/types";

export function canAccessSellerConsole(user: User | null): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.can_sell_individual) return true;
  if (user.seller_profile?.verification_status === "approved") return true;
  return false;
}

export function getSellerTypeLabel(type: SellerType | string | null | undefined): string {
  switch (type) {
    case "food_business":
      return "Commercial Food Business";
    case "event_organizer":
      return "Event Organizer";
    case "bus_operator":
      return "Intercity Bus Operator";
    case "individual_ticket_seller":
      return "Individual Ticket Reseller";
    default:
      return "Verified Seller";
  }
}

const SELLER_NAV = [
  { href: "/seller/dashboard", label: "Dashboard & BI", Icon: LayoutDashboard },
  { href: "/seller/listings/new", label: "Listing Studio", Icon: PlusCircle },
  { href: "/seller/sales", label: "Sales & Fulfilment", Icon: ShoppingBag },
  { href: "/seller/events/new", label: "Create Event", Icon: CalendarPlus },
  { href: "/seller/reviews", label: "Buyer Reviews", Icon: Star },
  { href: "/seller-apply", label: "Seller KYC", Icon: BadgeCheck },
];

export interface SellerShellProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  requireCommercialTypes?: SellerType[];
}

export function SellerShell({
  title,
  subtitle,
  eyebrow = "SELLER CONSOLE · BUSINESS + INDIVIDUAL ENTITLEMENT STUDIO",
  actions,
  children,
  requireCommercialTypes,
}: SellerShellProps) {
  const pathname = usePathname();
  const { user, loading, authenticated } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="space-y-4 animate-pulse">
          <div className="h-6 w-56 rounded bg-[#F2EFE9]" />
          <div className="h-10 w-80 rounded bg-[#F2EFE9]" />
          <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 rounded-xl border border-[#E5E0D6] bg-white" />
            ))}
          </div>
          <div className="h-72 rounded-xl border border-[#E5E0D6] bg-white" />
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
            Sign in to access Seller Studio
          </h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            Seller tools require an authenticated buyer account with Individual Reseller access or
            approved Seller KYC verification.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={`/login?next=${encodeURIComponent(pathname || "/seller/dashboard")}`}
              className="inline-flex items-center justify-center rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954]"
            >
              Sign In
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-lg border border-[#E5E0D6] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9]"
            >
              Explore Marketplace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const hasSellerAccess = canAccessSellerConsole(user);

  if (!hasSellerAccess) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#C97A10]/35 bg-[#FEF6E6] text-[#8A5106]">
              <Store className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8A5106]">
                Seller Permissions Required · FR-USER-02 / FR-SELLER-01
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#162040]">
                Activate Selling or Complete Seller KYC
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                Your account (<span className="font-mono text-xs text-[#162040]">{user.email}</span>
                ) currently holds standard buyer privileges. You can self-activate{" "}
                <strong>Individual Ticket Reseller</strong> access immediately for Event &amp;
                Intercity Bus resale, or apply for Commercial Seller KYC to publish multi-unit
                Surplus Food Rescue lots or organize events.
              </p>
              {user.seller_profile && (
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-4 py-3 text-sm">
                  <span className="text-[#4B5563]">Current KYC Application:</span>
                  <strong className="text-[#162040]">
                    {user.seller_profile.business_name ||
                      getSellerTypeLabel(user.seller_profile.seller_type)}
                  </strong>
                  <StatusBadge status={user.seller_profile.verification_status} />
                </div>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/seller-apply"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954]"
                >
                  <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Open Seller Onboarding &amp; KYC</span>
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center justify-center rounded-lg border border-[#E5E0D6] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9]"
                >
                  Return to Catalogue
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (requireCommercialTypes && user.role !== "admin") {
    const approvedType =
      user.seller_profile?.verification_status === "approved"
        ? user.seller_profile.seller_type
        : null;
    if (!approvedType || !requireCommercialTypes.includes(approvedType)) {
      return (
        <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
          <div className="rounded-2xl border border-[#E5E0D6] bg-white p-8">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8A5106]">
              Commercial Role Gate · NFR-SEC-02
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#162040]">
              Commercial Verification Required for This Tool
            </h1>
            <p className="mt-2 text-sm text-[#4B5563]">
              This workspace requires an approved{" "}
              <strong className="text-[#162040]">
                {requireCommercialTypes.map(getSellerTypeLabel).join(" or ")}
              </strong>{" "}
              profile. Your current access permits{" "}
              {approvedType ? getSellerTypeLabel(approvedType) : "Individual Ticket Reseller"}{" "}
              submissions.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/seller-apply"
                className="inline-flex items-center justify-center rounded-lg bg-[#162040] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954]"
              >
                Review / Update Seller KYC
              </Link>
              <Link
                href="/seller/dashboard"
                className="inline-flex items-center justify-center rounded-lg border border-[#E5E0D6] bg-white px-4 py-2.5 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9]"
              >
                Back to Seller Dashboard
              </Link>
            </div>
          </div>
        </div>
      );
    }
  }

  const businessLabel =
    user.seller_profile?.business_name ||
    (user.role === "admin"
      ? "Platform Administrator"
      : user.can_sell_individual
        ? "Individual Reseller"
        : user.full_name);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Editorial Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E0D6] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0B7A57]">
            {eyebrow}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#162040] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0B7A57]/30 bg-[#E9F7F1] px-3 py-1 font-mono text-xs font-semibold text-[#0B7A57]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[220px]">
              {user.seller_profile?.verification_status === "approved"
                ? `KYC VERIFIED · ${businessLabel.toUpperCase()}`
                : user.role === "admin"
                  ? "ADMIN SELLER ACCESS"
                  : "INDIVIDUAL RESELLER ACTIVE"}
            </span>
          </span>
          <DhakaClockChip className="hidden sm:inline-flex" />
          {actions}
        </div>
      </div>

      {/* Sub-navigation bar */}
      <nav
        aria-label="Seller Console navigation"
        className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar"
      >
        {SELLER_NAV.map(({ href, label, Icon }) => {
          const isActive = pathname === href || pathname?.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
                isActive
                  ? "border-[#162040] bg-[#162040] text-white shadow-xs"
                  : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-6">{children}</div>
    </div>
  );
}

export default SellerShell;
