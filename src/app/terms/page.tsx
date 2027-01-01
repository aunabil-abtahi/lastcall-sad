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
          LastCall Bangladesh · Marketplace Policies &amp; Guidelines
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#162040] sm:text-4xl">
          Compliance, Transfer Rules &amp; Terms of Service
        </h1>
        <p className="mt-2 text-sm text-[#4B5563]">
          Policy summary governing LastCall&apos;s marketplace categories, ticket transfer rules,
          and payment protection across Bangladesh.
        </p>
      </div>

      {/* Prominent Bangladesh Railway NID Compliance Callout */}
      <NidComplianceCallout />

      {/* Section 1: Category Scope */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#162040]">
            1. What Can Be Sold
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#0B7A57]/30 bg-[#E9F7F1]/50 p-4 space-y-2">
            <p className="font-mono text-xs font-bold text-[#0B7A57] uppercase">
              What you can buy and sell
            </p>
            <ul className="space-y-1.5 text-sm text-[#162040]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" />
                <span>
                  <strong>Surplus Food Rescue:</strong> Multi-unit meal lots from KYC-verified food
                  businesses, at prices that drop towards closing time, with a clear pickup
                  deadline and best-before time.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A57]" />
                <span>
                  <strong>Event Tickets:</strong> From organizers and resellers. An administrator
                  checks each ticket, and the same ticket cannot be listed twice.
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
              Drafts only, not for sale
            </p>
            <ul className="space-y-1.5 text-sm text-[#713F12]">
              <li>
                <strong>Bangladesh Railway Train Tickets:</strong> Legally bound to passenger NID /
                Birth Registration with on-board identity checks and no public reassignment API.
              </li>
              <li>
                <strong>Discount Coupons &amp; Gift Vouchers:</strong> We cannot check their
                balance with the issuer, so they can only be saved as drafts.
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
            2. Reservations, Payments &amp; Refunds
          </h2>
        </div>

        <ul className="space-y-2.5 text-sm text-[#4B5563]">
          <li>
            <strong>Test payments only:</strong> Checkout uses the SSLCOMMERZ sandbox, and some
            servers also offer built-in test payments. No real money is taken.
          </li>
          <li>
            <strong>Reservations:</strong> When you reserve, nobody else can buy those units and the
            price stays fixed until the checkout timer ends or sales close, whichever is first.
          </li>
          <li>
            <strong>Declined payments:</strong> The order closes and the units go back on sale. You
            can reserve again if they are still available.
          </li>
          <li>
            <strong>Late payments and missed pickups:</strong> A payment that arrives after the order
            closed goes to an administrator for refund review. Paid orders that are not collected in
            time are marked Missed and are not refunded automatically.
          </li>
        </ul>
      </section>

      {/* Section 3: Custody Chain, Exceptions & Privacy */}
      <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#162040]">
            3. Ticket Handover &amp; Privacy
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm text-[#4B5563]">
          <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-[#162040]">
              <Scale className="h-4 w-4 text-[#0B7A57]" aria-hidden="true" />
              <span>When a ticket becomes yours</span>
            </p>
            <p className="text-xs leading-relaxed">
              After you pay, the ticket shows as <strong>Pending Handover</strong>. It becomes yours
              when the seller completes the handover with your code. If a report is upheld first, the
              handover is paused until an administrator decides.
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-[#162040]">
              <Lock className="h-4 w-4 text-[#162040]" aria-hidden="true" />
              <span>Private documents</span>
            </p>
            <p className="text-xs leading-relaxed">
              Seller documents, PNRs and ticket proofs are never shown publicly. Administrators open
              them through links that expire.
            </p>
          </div>
        </div>
      </section>

      <div className="rounded-2xl border border-[#E5E0D6] bg-[#F2EFE9] p-5 text-xs text-[#4B5563]">
        <p className="font-semibold text-[#162040]">
          LastCall Bangladesh Marketplace
        </p>
        <p className="mt-1">
          Operated for time-sensitive surplus food rescue and verified ticket transfers across Bangladesh.
        </p>
      </div>
    </div>
  );
}
