"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  FileSearch,
  FlaskConical,
  Flag,
  LayoutGrid,
  Lock,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { DhakaClockChip } from "@/components/CountdownBadge";

const ADMIN_NAV = [
  { href: "/admin", label: "Operations Center", Icon: LayoutGrid, exact: true },
  { href: "/admin/eligibility", label: "Eligibility Desk", Icon: FileSearch },
  { href: "/admin/reports", label: "Reports & D6", Icon: Flag },
  { href: "/admin/orders", label: "Orders & Refunds", Icon: ShoppingCart },
  { href: "/admin/sellers", label: "Seller KYC", Icon: BadgeCheck },
  { href: "/admin/users", label: "Users", Icon: Users },
  { href: "/admin/audit-logs", label: "Audit Logs", Icon: ScrollText },
  { href: "/admin/demo-studio", label: "Demo Studio", Icon: FlaskConical },
];

export interface AdminShellProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AdminShell({
  title,
  subtitle,
  eyebrow = "ADMIN OPERATIONS CENTER · GOVERNANCE, ELIGIBILITY & COMPLIANCE",
  actions,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const { user, authenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="space-y-4 animate-pulse">
          <div className="h-6 w-60 rounded bg-[#F2EFE9]" />
          <div className="h-10 w-80 rounded bg-[#F2EFE9]" />
          <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-28 rounded-xl border border-[#E5E0D6] bg-white" />
            ))}
          </div>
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
            Administrator Sign-In Required
          </h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            The Admin Operations Center, Private Evidence Vault, and Audit Logs require an
            authenticated administrator account (`NFR-SEC-02`).
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={`/login?next=${encodeURIComponent(pathname || "/admin")}`}
              className="rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954]"
            >
              Sign In as Admin
            </Link>
            <Link
              href="/"
              className="rounded-lg border border-[#E5E0D6] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] hover:bg-[#F2EFE9]"
            >
              Explore Marketplace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (user.role !== "admin") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-[#E6484D]/45 bg-white p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FDECEC] text-[#B9282E]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#B9282E]">
                HTTP 403 · RBAC ENFORCEMENT (NFR-SEC-02)
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#162040]">
                Administrator Privileges Required
              </h1>
              <p className="mt-2 text-sm text-[#4B5563]">
                Signed in as <strong className="text-[#162040]">{user.email}</strong> (role:{" "}
                <code className="rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-xs">
                  {user.role}
                </code>
                ). Admin desks, Private Evidence signed URLs, and moderation controls are strictly
                restricted to administrator accounts.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/"
                  className="rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954]"
                >
                  Return to Marketplace
                </Link>
                <Link
                  href="/seller/dashboard"
                  className="rounded-lg border border-[#E5E0D6] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                >
                  Open Seller Studio
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E0D6] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A5106]">
            {eyebrow}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#162040] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#162040]/20 bg-[#162040] px-3 py-1 font-mono text-xs font-semibold text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
            <span>ADMIN · {user.full_name}</span>
          </span>
          <DhakaClockChip className="hidden sm:inline-flex" />
          {actions}
        </div>
      </div>

      {/* Horizontal Admin Desk Navigation */}
      <nav
        aria-label="Admin Operations navigation"
        className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar"
      >
        {ADMIN_NAV.map(({ href, label, Icon, exact }) => {
          const isActive = exact
            ? pathname === href
            : pathname === href || pathname?.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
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

export default AdminShell;
