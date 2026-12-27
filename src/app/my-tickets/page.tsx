"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import type { WalletPass } from "@/lib/types";
import { formatBDT, formatDhakaDateTime, formatDhakaTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { cityToCode } from "@/components/TicketStubCard";
import {
  EmptyState,
  ErrorBanner,
  ListingGridSkeleton,
} from "@/components/StateViews";

/**
 * Deterministic SVG QR-like verification matrix generated purely client-side
 * from pass metadata (zero external APIs, crisp vector rendering).
 */
function PassQrSvg({ seed }: { seed: string }) {
  const size = 9;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells: boolean[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      // Corner finder patterns
      const inTopLeft = r < 3 && c < 3;
      const inTopRight = r < 3 && c >= size - 3;
      const inBottomLeft = r >= size - 3 && c < 3;
      if (inTopLeft || inTopRight || inBottomLeft) {
        const lr = r >= size - 3 ? r - (size - 3) : r;
        const lc = c >= size - 3 ? c - (size - 3) : c;
        return lr === 0 || lr === 2 || lc === 0 || lc === 2 || (lr === 1 && lc === 1);
      }
      const bit = ((hash >>> ((r * size + c) % 24)) ^ (r * 7 + c * 13)) & 1;
      return bit === 1;
    })
  );

  return (
    <svg
      width={68}
      height={68}
      viewBox={`0 0 ${size} ${size}`}
      aria-label={`Verification QR pass ${seed}`}
      className="shrink-0 rounded-lg border border-[#E5E0D6] bg-white p-1.5"
    >
      {cells.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c} y={r} width={0.92} height={0.92} fill="#162040" rx={0.1} /> : null
        )
      )}
    </svg>
  );
}

type WalletFilter = "all" | "pending_handover" | "sealed_fulfilled" | "missed";

export default function DigitalTicketWalletPage() {
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch } = useAuth();

  const [passes, setPasses] = useState<WalletPass[]>([]);
  const [filter, setFilter] = useState<WalletFilter>("all");
  const [selectedPassId, setSelectedPassId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ passes: WalletPass[] }>("/api/wallet");
      const list = data.passes ?? [];
      setPasses(list);
      if (list.length > 0) {
        setSelectedPassId((prev) => prev ?? list[0].order_id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load Digital Ticket Wallet.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push("/login?next=/my-tickets");
      return;
    }
    setLoading(true);
    void loadWallet();
  }, [authLoading, authenticated, loadWallet, router]);

  const filtered = useMemo(() => {
    if (filter === "all") return passes;
    return passes.filter((p) => p.custody_status === filter);
  }, [passes, filter]);

  const activeLedgerPass =
    filtered.find((p) => p.order_id === selectedPassId) ?? filtered[0] ?? null;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#667085] uppercase">
            Digital Ticket Wallet · Verified Custody (FR-WALLET-01)
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
            Event &amp; Intercity Bus Passes
          </h1>
        </div>

        <Link
          href="/orders"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5E0D6] bg-white px-4 py-2.5 text-sm font-semibold text-[#162040] hover:bg-[#F2EFE9]"
        >
          <span>All Buyer Orders</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: "all", label: "All Passes", count: passes.length },
            {
              key: "pending_handover",
              label: "Pending Handover",
              count: passes.filter((p) => p.custody_status === "pending_handover").length,
            },
            {
              key: "sealed_fulfilled",
              label: "Custody Sealed",
              count: passes.filter((p) => p.custody_status === "sealed_fulfilled").length,
            },
            {
              key: "missed",
              label: "Missed",
              count: passes.filter((p) => p.custody_status === "missed").length,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              filter === item.key
                ? "border-[#162040] bg-[#162040] text-white"
                : "border-[#E5E0D6] bg-white text-[#162040] hover:bg-[#F2EFE9]"
            }`}
          >
            <span>{item.label}</span>
            <span className="font-mono tabular-nums opacity-75">({item.count})</span>
          </button>
        ))}
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadWallet()} />
      ) : loading || authLoading ? (
        <ListingGridSkeleton count={2} columns={2} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Ticket className="h-5 w-5" />}
          title="No Event or Bus passes in your wallet yet"
          description="Once payment is verified for an Event Ticket or Intercity Bus Ticket, your perforated digital pass and custody ledger appear here."
          actionLabel="Browse Verified Tickets"
          actionHref="/"
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {filtered.map((pass) => {
              const isBus = pass.category === "bus_ticket";
              const bus = pass.bus_details;
              const evt = pass.event_details;
              const selected = activeLedgerPass?.order_id === pass.order_id;

              return (
                <article
                  key={pass.order_id}
                  onClick={() => setSelectedPassId(pass.order_id)}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white transition-all cursor-pointer ${
                    selected
                      ? "border-2 border-[#162040] shadow-md"
                      : "border-[#E5E0D6] hover:border-[#162040]/45"
                  }`}
                >
                  {/* Pass Header Band */}
                  {isBus ? (
                    <div className="flex items-center justify-between gap-2 border-b border-[#C97A10]/25 bg-[#FEF6E6] px-5 py-3 text-[#8A5106]">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase">
                        <Bus className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
                        <span>
                          {bus?.operator_name ?? pass.seller_display_name} ·{" "}
                          {bus?.coach_class ?? "Intercity Bus"}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-bold uppercase">
                        INTERCITY BUS
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 bg-[#162040] px-5 py-3 text-white">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase">
                        <Ticket className="h-4 w-4 text-[#F5B942]" aria-hidden="true" />
                        <span className="truncate">{evt?.venue_name ?? pass.listing_title}</span>
                      </div>
                      <span className="font-mono text-[11px] font-bold uppercase">EVENT PASS</span>
                    </div>
                  )}

                  {/* Pass Upper Body */}
                  <div className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      {isBus && bus ? (
                        <div>
                          <h2 className="font-mono text-2xl font-bold tracking-tight text-[#162040] tabular-nums">
                            {cityToCode(bus.origin_city)}{" "}
                            <span className="text-[#C97A10]">→</span>{" "}
                            {cityToCode(bus.destination_city)} · SEAT {bus.seat_number}
                          </h2>
                          <p className="mt-1 text-xs text-[#4B5563]">
                            {formatDhakaDateTime(bus.departure_at)} · {bus.boarding_point}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <h2 className="font-display text-xl font-bold text-[#162040]">
                            {evt?.event_name ?? pass.listing_title}
                          </h2>
                          <p className="mt-1 text-xs text-[#4B5563]">
                            {evt?.seat_or_tier ?? pass.unit_label} ·{" "}
                            {formatDhakaDateTime(evt?.event_start_at ?? pass.fulfilment_deadline_at)}
                          </p>
                        </div>
                      )}

                      <StatusBadge status={pass.custody_status} />
                    </div>

                    {pass.has_blocking_exception && (
                      <div className="flex items-center gap-2 rounded-lg border border-[#E6484D] bg-[#FDECEC] px-3 py-2 text-xs font-semibold text-[#B9282E]">
                        <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Handover paused by an open Admin Blocking Exception (D6).</span>
                      </div>
                    )}

                    <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono text-[10px] font-semibold text-[#667085] uppercase">
                          Handover Method
                        </span>
                        <p className="font-medium text-[#162040]">
                          {bus?.permitted_handover_method ??
                            evt?.permitted_handover_method ??
                            pass.fulfilment_method ??
                            "Authorised Counter / Issuer Handover"}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#162040] tabular-nums">
                        {formatBDT(pass.quoted_amount_minor)}
                      </span>
                    </div>
                  </div>

                  {/* Perforated Tear Line + QR Pass Stub */}
                  <div className="ticket-perforation mt-auto px-5 py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <PassQrSvg seed={`LASTCALL-ORDER-${pass.order_id}-UNIT-${pass.sale_unit_id}`} />
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-[#162040] tabular-nums">
                          PASS #LC-{String(pass.order_id).padStart(4, "0")}
                        </p>
                        <p className="mt-0.5 text-xs text-[#4B5563]">
                          {pass.custody_status === "sealed_fulfilled"
                            ? "Handover completed · Custody sealed in ledger"
                            : `Complete authorised handover before ${formatDhakaTime(pass.fulfilment_deadline_at)}`}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={`/orders/${pass.order_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                    >
                      Details
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Immutable ticket_ownership_history Custody Ledger */}
          {activeLedgerPass && (
            <section className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#0B7A57]" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-[#162040]">
                    <code className="font-mono text-sm">ticket_ownership_history</code> · Order #LC-
                    {String(activeLedgerPass.order_id).padStart(4, "0")}
                  </h2>
                </div>
                <span className="font-mono text-[11px] font-bold tracking-wider text-[#0B7A57] uppercase">
                  IMMUTABLE CUSTODY LEDGER
                </span>
              </div>

              <ol className="space-y-3 border-l-2 border-[#E5E0D6] pl-5">
                <li className="relative">
                  <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0B7A57] ring-4 ring-white" />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#162040]">
                      1. Verified by Admin Eligibility Review Desk (Canonical Duplicate Check Clear)
                    </span>
                    <StatusBadge status="approved" label="Eligibility Verified" />
                  </div>
                </li>

                <li className="relative">
                  <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#162040] ring-4 ring-white" />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#162040]">
                      2. Payment Verified ({formatBDT(activeLedgerPass.quoted_amount_minor)} Frozen Quote)
                    </span>
                    <StatusBadge status="confirmed" />
                  </div>
                </li>

                {activeLedgerPass.custody_status === "sealed_fulfilled" &&
                activeLedgerPass.ownership_history.length > 0 ? (
                  activeLedgerPass.ownership_history.map((entry, idx) => (
                    <li key={entry.id} className="relative">
                      <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0B7A57] ring-4 ring-white" />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#0B7A57]">
                          <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                          {idx + 3}. Custody Transferred: {entry.from_user_name ?? "Seller"} →{" "}
                          {entry.to_user_name}
                          {entry.transfer_method ? ` (${entry.transfer_method})` : ""}
                        </span>
                        <span className="font-mono text-[#667085] tabular-nums">
                          {formatDhakaDateTime(entry.transferred_at)}
                        </span>
                      </div>
                    </li>
                  ))
                ) : (
                  <li className="relative">
                    <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#C97A10] ring-4 ring-white" />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#8A5106]">
                        <Clock className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                        3. Pending authorised handover before{" "}
                        {formatDhakaDateTime(activeLedgerPass.fulfilment_deadline_at)} · Custody
                        transfer seals ONLY upon Fulfilled handover (FR-BUS-03 / FR-TCKT-02)
                      </span>
                      <StatusBadge status={activeLedgerPass.custody_status} />
                    </div>
                  </li>
                )}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}
