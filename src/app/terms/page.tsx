import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  Scale,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import { NidComplianceCallout } from "@/components/StateViews";

export default function TermsAndCompliancePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5563] hover:text-[#162040]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Marketplace</span>
        </Link>

        <p className="mt-4 font-mono text-xs font-semibold tracking-wider text-[#0B7A57] uppercase">
          Academic Baseline · SRS v0.2 · UIU CSE 3412 SAD Lab
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#162040] sm:text-4xl">
          Compliance, Transfer Rules &amp; Terms of Service
        </h1>
        <p className="mt-2 text-sm text-[#4B5563]">
          Authoritative policy summary governing LastCall&apos;s three live Dhaka &amp; Bangladesh
          workflows, regulatory exclusions, and dual-mode sandbox payment reconciliation.
        </p>
      </div>

      {/* Prominent Bangladesh Railway NID Compliance Callout */}
      <NidComplianceCallout />

      {/* Section 1: Category Scope */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#162040]">
            1. Live vs Draft-Only Marketplace Categories
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#0B7A57]/30 bg-[#E9F7F1]/50 p-4 space-y-2">
            <p className="font-mono text-xs font-bold text-[#0B7A57] uppercase">
              Live Published Workflows (Must)
            </p>
            <ul className="space-y-1.5 text-sm text-[#162040]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" />
                <span>
                  <strong>Surplus Food Rescue:</strong> Multi-unit meal lots from KYC-verified food
                  businesses with dynamic time-decay markdowns and declared Dhaka pickup &amp;
                  suitability windows.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" />
                <span>
                  <strong>Event Tickets:</strong> Organizer-issued and reseller-submitted passes
                  vetted by the Admin Eligibility Review Desk with canonical duplicate blocking.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" />
                <span>
                  <strong>Intercity Bus Tickets:</strong> Coach routes (e.g., DHK → CXB, DHK → CTG)
                  where operators permit counter passenger-name reassignment before departure.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#C97A10]/40 bg-[#FEF6E6]/65 p-4 space-y-2">
            <p className="font-mono text-xs font-bold text-[#8A5106] uppercase">
              Draft-Only / Publication Blocked (FR-LIST-03)
            </p>
            <ul className="space-y-1.5 text-sm text-[#713F12]">
              <li>
                <strong>Bangladesh Railway Train Tickets:</strong> Legally bound to passenger NID /
                Birth Registration with on-board identity checks and no public reassignment API.
              </li>
              <li>
                <strong>Discount Coupons &amp; Gift Vouchers:</strong> Retained strictly in Draft-Only
                mode without live external issuer balance verification APIs.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section 2: Dual Payment & Financial Invariants */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-[#162040]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#162040]">
            2. Dual-Mode Payment Sandbox &amp; Financial Invariants (D2 / D3)
          </h2>
        </div>

        <ul className="space-y-2.5 text-sm text-[#4B5563]">
          <li>
            <strong>No Real Fiat Settlement:</strong> Checkout runs exclusively against{" "}
            <strong>SSLCOMMERZ Sandbox V4</strong> and the built-in{" "}
            <strong>Academic Payment Simulator</strong> using exact integer BDT minor units (paisa).
          </li>
          <li>
            <strong>Atomic Holds &amp; Frozen Quotes (FR-ORDER-04):</strong> Acquiring a reservation
            locks units exclusively via PostgreSQL row locking (<code className="font-mono text-xs">SELECT ... FOR UPDATE</code>)
            for up to 10 minutes (capped by sales cutoff) and freezes the dynamic BDT price.
          </li>
          <li>
            <strong>Terminal Verified Decline (Decision D2):</strong> A verified payment decline
            immediately closes the order as <code className="font-mono text-xs">Declined</code>,
            releases eligible units back to Available stock, and requires acquiring a fresh hold to retry.
          </li>
          <li>
            <strong>Late/Excess Payments &amp; Zero Auto-Restock (Decision D3):</strong> Verified
            funds arriving after hold expiry or after order closure route to{" "}
            <code className="font-mono text-xs">refund_reviews</code> without altering unit allocation.
            Once a unit is marked <code className="font-mono text-xs">Sold</code> (Payment Verified),
            missed pickup or cancellation never automatically restocks it.
          </li>
        </ul>
      </section>

      {/* Section 3: Custody Chain, Exceptions & Privacy */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#162040]">
            3. Verified Transfer Custody, Blocking Exceptions (D6) &amp; Privacy
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm text-[#4B5563]">
          <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-[#162040]">
              <Scale className="h-4 w-4 text-[#0B7A57]" aria-hidden="true" />
              <span>Custody Seals at Fulfilled Only</span>
            </p>
            <p className="text-xs leading-relaxed">
              Ticket custody shows as <strong>Pending Handover</strong> while an order is Payment
              Verified (<code className="font-mono">confirmed</code>) and appends to the immutable{" "}
              <code className="font-mono">ticket_ownership_history</code> ledger strictly upon{" "}
              <strong>Fulfilled</strong> handover (FR-BUS-03 / FR-TCKT-02).
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-[#162040]">
              <Lock className="h-4 w-4 text-[#162040]" aria-hidden="true" />
              <span>Private Evidence Isolation (NFR-PRIV-01)</span>
            </p>
            <p className="text-xs leading-relaxed">
              Seller KYC documents, booking PNRs, raw ticket barcodes, and canonical duplicate hashes
              are isolated from public discovery APIs and accessible solely to administrators via
              audited signed paths.
            </p>
          </div>
        </div>
      </section>

      {/* Academic Attribution */}
      <div className="rounded-2xl border border-[#E5E0D6] bg-[#F2EFE9] p-5 text-xs text-[#4B5563]">
        <p className="font-semibold text-[#162040]">
          Academic Prototype Attribution — LastCall SRS v0.2
        </p>
        <p className="mt-1">
          United International University (UIU) · CSE 3412 System Analysis &amp; Design Lab (Section
          B, Fall 2026) · Team SAD-APJ (Ahanaf Abtahi · Shawli Sharmin Prionti · Shahriar Alom Joy).
          All seed accounts, Bangladesh kitchens, concerts, and coach PNRs are synthetic academic fixtures.
        </p>
      </div>
    </div>
  );
}
