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

      {/* Academic Compliance & Links */}
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <BrandMark size={32} className="ring-1 ring-white/20" />
            <div>
              <p className="font-display text-sm font-semibold text-white">
                © 2026 LastCall Bangladesh · Time-Sensitive Surplus &amp; Verified Tickets
              </p>
              <p className="mt-1 text-xs text-white/65">
                UIU CSE 3412 System Analysis &amp; Design Lab · Team SAD-APJ · SRS v0.2 Baseline
              </p>
            </div>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-white/80">
            <Link href="/" className="transition-colors hover:text-white">
              Explore
            </Link>
            <Link href="/my-tickets" className="transition-colors hover:text-white">
              Ticket Wallet
            </Link>
            <Link href="/orders" className="transition-colors hover:text-white">
              Orders
            </Link>
            <Link href="/community" className="transition-colors hover:text-white">
              Community
            </Link>
            <Link href="/leaderboard" className="transition-colors hover:text-white">
              Leaderboard
            </Link>
            <Link href="/recommendations" className="transition-colors hover:text-white">
              For You
            </Link>
            <Link href="/terms" className="transition-colors hover:text-white">
              Compliance &amp; Terms
            </Link>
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
