import React from "react";
import Link from "next/link";
import { ShieldCheck, TrainFront } from "lucide-react";
import { formatBDT } from "@/lib/format";
import { getImpactStats } from "@/lib/impact-stats";
import { BrandMark } from "./BrandMark";

export async function Footer() {
  const stats = await getImpactStats();

  return (
    <footer className="mt-16 bg-[#162040] text-white pb-20 md:pb-0">
      {/* Live Rescued Stats Strip */}
      <div className="border-b border-white/10">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6 lg:px-8">
          <div>
            <p className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums">
              {stats.mealsRescued.toLocaleString("en-IN")} Meals Rescued
            </p>
            <p className="mt-1 text-xs text-white/70">
              Across Dhaka, Chattogram, Sylhet, Rajshahi, Khulna &amp; nationwide
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums">
              {formatBDT(stats.totalSavedMinor)} Saved by Buyers
            </p>
            <p className="mt-1 text-xs text-white/70">
              Verified closing-hour food markdowns &amp; intercity seat transfers
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums">
              100% Verified Custody
            </p>
            <p className="mt-1 text-xs text-white/70">
              Admin-audited Event &amp; Intercity Bus eligibility before publication
            </p>
          </div>
        </div>
      </div>

      {/* Structured Multi-Column E-Commerce Footer */}
      <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-start gap-3">
              <BrandMark size={36} className="ring-1 ring-white/20" />
              <div>
                <p className="font-display text-base font-bold text-white">
                  LastCall Bangladesh
                </p>
                <p className="mt-1 text-xs leading-relaxed text-white/70">
                  Bangladesh&apos;s verified marketplace for time-sensitive surplus meals, event passes, and intercity bus seats.
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs text-white/60">
              © 2026 LastCall Bangladesh · Time-Sensitive Surplus &amp; Verified Tickets · UIU CSE 3412 Team SAD-APJ
            </p>
          </div>

          <nav aria-label="Marketplace links" className="md:col-span-2">
            <h3 className="font-mono text-[11px] font-bold tracking-wider text-white/60 uppercase">
              Marketplace
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-white/80">
              <li><Link href="/" className="hover:text-white">Explore Deals</Link></li>
              <li><Link href="/my-tickets" className="hover:text-white">Ticket Wallet</Link></li>
              <li><Link href="/orders" className="hover:text-white">My Orders</Link></li>
              <li><Link href="/recommendations" className="hover:text-white">For You Picks</Link></li>
            </ul>
          </nav>

          <nav aria-label="Sell and verify links" className="md:col-span-2">
            <h3 className="font-mono text-[11px] font-bold tracking-wider text-white/60 uppercase">
              Sell &amp; Verify
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-white/80">
              <li><Link href="/seller/listings/new" className="hover:text-white">List a Deal</Link></li>
              <li><Link href="/seller/dashboard" className="hover:text-white">Seller Studio</Link></li>
              <li><Link href="/seller-apply" className="hover:text-white">Seller KYC</Link></li>
              <li><Link href="/leaderboard" className="hover:text-white">Leaderboard</Link></li>
            </ul>
          </nav>

          <nav aria-label="Trust and policy links" className="md:col-span-3">
            <h3 className="font-mono text-[11px] font-bold tracking-wider text-white/60 uppercase">
              Trust &amp; Policy
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-white/80">
              <li><Link href="/community" className="hover:text-white">Community Hub</Link></li>
              <li><Link href="/terms" className="hover:text-white">Compliance &amp; Terms</Link></li>
              <li><Link href="/login" className="hover:text-white">Sign In</Link></li>
              <li><Link href="/register" className="hover:text-white">Create Account</Link></li>
            </ul>
          </nav>
        </div>

        <div className="mt-6 flex flex-col gap-3 rounded-xl border border-white/10 bg-[#1E2954]/80 px-4 py-3 text-xs text-white/75 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <TrainFront className="h-4 w-4 shrink-0 text-[#F5B942]" aria-hidden="true" />
            <span>
              <strong>Policy Notice:</strong> Bangladesh Railway Train Tickets remain Draft-Only (NID verification required).
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>
              Dual Payment Sandbox (SSLCOMMERZ V4 + Academic Simulator) · Bangladesh Standard Time (BST · UTC+06:00)
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
