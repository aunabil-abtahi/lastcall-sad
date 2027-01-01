"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  FlaskConical,
  Lock,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Ticket,
  XCircle,
} from "lucide-react";
import type { Order, PaymentAttempt, RefundReview, SimulatorScenario } from "@/lib/types";
import { calcTimeRemaining, formatBDT, formatBDTExact, formatDhakaTime, stripRequirementCodes } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { useConfirm } from "@/components/useConfirm";
import { DetailSkeleton, ErrorBanner, SuccessToast } from "@/components/StateViews";

interface SimulateResponse {
  order: Order;
  attempt: PaymentAttempt;
  disposition: string;
  replayed: boolean;
  refundReview?: RefundReview | null;
  serverNow: string;
}

interface SslInitResponse {
  gatewayUrl?: string | null;
}

const SIMULATOR_SCENARIOS: {
  id: SimulatorScenario;
  title: string;
  subtitle: string;
  accent: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "timely_success",
    title: "Payment succeeds",
    subtitle: "The order is confirmed and the units are sold",
    accent: "border-[#0B7A57]/40 hover:bg-[#E9F7F1]/70 text-[#0B7A57]",
    Icon: CheckCircle2,
  },
  {
    id: "verified_decline",
    title: "Payment declined",
    subtitle: "The order closes and the units go back on sale",
    accent: "border-[#DC2626]/45 hover:bg-[#FDECEC]/70 text-[#B91C1C]",
    Icon: XCircle,
  },
  {
    id: "hold_expiry",
    title: "Time runs out",
    subtitle: "The reservation expires and the units go back on sale",
    accent: "border-[#C97A10]/45 hover:bg-[#FEF6E6]/70 text-[#8A5106]",
    Icon: Clock,
  },
  {
    id: "webhook_replay",
    title: "Same payment sent twice",
    subtitle: "The second message is ignored, so nobody is charged twice",
    accent: "border-[#162040]/35 hover:bg-[#F2EFE9] text-[#162040]",
    Icon: RefreshCw,
  },
  {
    id: "late_success_refund_review",
    title: "Payment arrives too late",
    subtitle: "The money goes to refund review and the units are not taken back",
    accent: "border-[#C97A10]/55 hover:bg-[#FEF6E6]/85 text-[#8A5106]",
    Icon: AlertTriangle,
  },
];

function CheckoutDualModeContent() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [serverNow, setServerNow] = useState<string | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ title: string; message: string } | null>(null);

  const [sslLoading, setSslLoading] = useState(false);
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);
  const [simLoading, setSimLoading] = useState<SimulatorScenario | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const lastIdempotencyKeyRef = useRef<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  // The server decides, so the panel never shows when the simulator endpoint would refuse
  const [showSimulator, setShowSimulator] = useState(false);

  const returnedFromGateway = searchParams.get("payment");
  const returnNoticeShownRef = useRef(false);
  const expiryCheckedRef = useRef(false);

  const loadOrder = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{
        order: Order;
        serverNow: string;
        simulatorEnabled?: boolean;
      }>(`/api/orders/${params.orderId}`);
      setOrder(data.order);
      setShowSimulator(Boolean(data.simulatorEnabled));
      setServerNow(data.serverNow);
      const parsedServer = Date.parse(data.serverNow);
      if (!Number.isNaN(parsedServer)) {
        setServerOffsetMs(parsedServer - Date.now());
        setNowMs(parsedServer);
      }
      const latestAttempt = data.order.payment_attempts?.[0];
      if (latestAttempt?.idempotency_key) {
        lastIdempotencyKeyRef.current = latestAttempt.idempotency_key;
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load this order.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, params.orderId]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(`/checkout/${params.orderId}`)}`);
      return;
    }
    setLoading(true);
    void loadOrder();
  }, [authLoading, authenticated, loadOrder, params.orderId, router]);

  // The ?payment= value only says the buyer came back from the gateway. Anyone can type it, so
  // the message always follows the order itself.
  useEffect(() => {
    if (!returnedFromGateway || !order || returnNoticeShownRef.current) return;
    returnNoticeShownRef.current = true;
    if (order.order_status === "confirmed" || order.order_status === "fulfilled") {
      setActionNotice({
        title: "Payment received",
        message: "Your order is confirmed. Open it to see your handover code.",
      });
    } else if (order.refund_reviews && order.refund_reviews.length > 0) {
      setActionNotice({
        title: "Your payment arrived too late",
        message:
          "The reservation had already closed, so an administrator will review your payment for a refund.",
      });
    } else if (order.order_status === "held") {
      setActionError(
        "We have not received a confirmed payment for this order yet. If you just paid, refresh in a moment."
      );
    } else {
      setActionError("The payment did not go through and the reservation has closed.");
    }
  }, [returnedFromGateway, order]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [serverOffsetMs]);

  const holdRemaining = useMemo(
    () => calcTimeRemaining(order?.hold_expires_at, nowMs),
    [order?.hold_expires_at, nowMs]
  );

  // At zero, ask the server once for the real status instead of leaving a dead payment page
  useEffect(() => {
    if (order?.order_status !== "held" || !holdRemaining.expired || expiryCheckedRef.current) return;
    expiryCheckedRef.current = true;
    void loadOrder();
  }, [order?.order_status, holdRemaining.expired, loadOrder]);

  const progressPct = useMemo(() => {
    if (!order) return 0;
    const createdMs = Date.parse(order.created_at);
    const expiresMs = Date.parse(order.hold_expires_at);
    const total = Math.max(1000, expiresMs - createdMs);
    return Math.max(0, Math.min(100, Math.round((holdRemaining.totalMs / total) * 100)));
  }, [order, holdRemaining.totalMs]);

  const handleSslCommerz = async () => {
    if (!order) return;
    setActionError(null);
    setActionNotice(null);
    setSslLoading(true);
    try {
      const idempotencyKey = `ssl-${order.id}-${Date.now()}`;
      lastIdempotencyKeyRef.current = idempotencyKey;
      const res = await apiFetch<SslInitResponse>("/api/payments/sslcommerz/init", {
        method: "POST",
        json: {
          order_id: order.id,
          idempotency_key: idempotencyKey,
        },
      });
      if (res.gatewayUrl) {
        window.location.href = res.gatewayUrl;
        return;
      }
      setActionError("The payment page could not be opened. Please try again.");
      await loadOrder();
    } catch (err) {
      if (err instanceof ApiError && err.code === "GATEWAY_NOT_CONFIGURED" && showSimulator) {
        setSimDrawerOpen(true);
        setActionError(`${err.message} You can use the test payments below instead.`);
      } else {
        setActionError(
          err instanceof ApiError ? err.message : "The payment page could not be opened."
        );
      }
      await loadOrder();
    } finally {
      setSslLoading(false);
    }
  };

  const handleSimulate = async (scenario: SimulatorScenario) => {
    if (!order) return;
    setActionError(null);
    setActionNotice(null);
    setSimLoading(scenario);
    try {
      const idempotencyKey =
        scenario === "webhook_replay" && lastIdempotencyKeyRef.current
          ? lastIdempotencyKeyRef.current
          : `sim-${order.id}-${scenario}-${Date.now()}`;

      const res = await apiFetch<SimulateResponse>("/api/payments/simulate", {
        method: "POST",
        json: {
          order_id: order.id,
          scenario,
          idempotency_key: idempotencyKey,
        },
      });

      if (res.attempt?.idempotency_key) {
        lastIdempotencyKeyRef.current = res.attempt.idempotency_key;
      }

      if (res.replayed) {
        setActionNotice({
          title: "Duplicate payment ignored",
          message: "The same payment was sent twice. Nothing was charged again and the order did not change.",
        });
      } else if (res.refundReview) {
        setActionNotice({
          title: `Refund review #${res.refundReview.id} opened`,
          message:
            "The payment arrived after the order closed. An administrator will review it for a refund.",
        });
      } else if (scenario === "timely_success") {
        setActionNotice({
          title: "Payment received, order confirmed",
          message: "Open your order to see the code you show at pickup or handover.",
        });
      } else if (scenario === "verified_decline") {
        setActionError(
          "The payment was declined and the reservation has closed. Reserve again to retry."
        );
      } else if (scenario === "hold_expiry") {
        setActionError(
          "The reservation expired before payment. Reserve again if the offer is still live."
        );
      }

      await loadOrder();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "The test payment could not be run."
      );
      await loadOrder();
    } finally {
      setSimLoading(null);
    }
  };

  const handleCancelHold = async () => {
    if (!order) return;
    const accepted = await confirm({
      title: "Cancel this reservation?",
      message: "The offer goes back on sale and someone else may take it.",
      confirmLabel: "Cancel reservation",
      danger: true,
    });
    if (!accepted) return;
    setActionError(null);
    setCancelLoading(true);
    try {
      await apiFetch(`/api/orders/${order.id}/cancel`, { method: "POST" });
      setActionNotice({
        title: "Reservation cancelled",
        message: "You have not been charged.",
      });
      await loadOrder();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not cancel hold.");
    } finally {
      setCancelLoading(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <DetailSkeleton />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8 space-y-4">
        <ErrorBanner
          title="Checkout unavailable"
          message={error ?? "Order not found."}
          onRetry={() => {
            setLoading(true);
            void loadOrder();
          }}
        />
        <Link href="/orders" className="inline-block text-sm font-semibold text-[#162040] underline">
          Go to My Orders
        </Link>
      </div>
    );
  }

  // A hold whose time is up is over, even if the server has not recorded it yet
  const isHeld = order.order_status === "held" && !holdRemaining.expired;
  const statusKey =
    order.order_status === "held" && holdRemaining.expired ? "expired" : order.order_status;
  const isConfirmedOrFulfilled =
    order.order_status === "confirmed" || order.order_status === "fulfilled";
  const savingsMinor = Math.max(
    0,
    (order.original_total_minor ?? order.quoted_amount_minor) - order.quoted_amount_minor
  );

  return (
    <div className="pb-10">
      {confirmDialog}
      {/* Top Deep Harbor Navy Hold Banner + Coral Progress Bar */}
      <div className="bg-[#162040] text-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 font-mono text-xs tracking-wide uppercase">
            <Lock className="h-4 w-4 text-[#F5B942]" aria-hidden="true" />
            <span>
              {isHeld ? "RESERVED FOR YOU" : `ORDER ${statusKey.toUpperCase()}`}
              {" · "}ORDER #LC-{String(order.id).padStart(4, "0")}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-full bg-[#1E2954] px-4 py-1.5 font-mono text-sm font-bold tabular-nums">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                isHeld
                  ? "bg-[#DC2626] animate-pulse"
                  : isConfirmedOrFulfilled
                    ? "bg-[#34D399]"
                    : "bg-[#9CA3AF]"
              }`}
            />
            <span>
              {isHeld
                ? `${holdRemaining.compact} LEFT TO PAY`
                : isConfirmedOrFulfilled
                  ? "PAID"
                  : statusKey.toUpperCase()}
            </span>
          </div>

          <span className="font-mono text-xs text-white/75 tabular-nums">
            Pay before {formatDhakaTime(order.hold_expires_at)}
          </span>
        </div>

        {/* Coral Countdown Progress Bar */}
        <div className="h-1 w-full bg-[#1E2954]">
          <div
            className={`h-full transition-all duration-1000 ${
              isConfirmedOrFulfilled ? "bg-[#0B7A57]" : "bg-[#DC2626]"
            }`}
            style={{ width: isConfirmedOrFulfilled ? "100%" : isHeld ? `${progressPct}%` : "0%" }}
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-[1200px] px-4 pt-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold tracking-wider text-[#667085] uppercase">
              Checkout
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#162040] sm:text-3xl">
              {isHeld
                ? "Complete Your Payment"
                : isConfirmedOrFulfilled
                  ? "Paid and Ready for Handover"
                  : statusKey === "expired"
                    ? "Your Reservation Expired"
                    : "This Order Is Closed"}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge status={statusKey} size="md" />
            {isHeld && (
              <span className="hidden items-center gap-1 text-xs font-medium text-[#0B7A57] sm:inline-flex">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Nobody else can buy these while the timer runs
              </span>
            )}
          </div>
        </div>

        {actionNotice && (
          <SuccessToast
            title={actionNotice.title}
            message={actionNotice.message}
            onDismiss={() => setActionNotice(null)}
            className="mb-5"
          />
        )}
        {actionError && <ErrorBanner message={actionError} className="mb-5" />}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left 2 Columns: Mode 1 SSLCOMMERZ + Mode 2 Simulator + OrderEvent Trace */}
          <div className="space-y-6 lg:col-span-2">
            {/* MODE 1: SSLCOMMERZ Sandbox V4 */}
            <section className="rounded-2xl border-2 border-[#162040] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-[#162040]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#162040]">
                    Pay with SSLCOMMERZ
                  </h2>
                </div>
                <span className="rounded-md bg-[#162040] px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-white uppercase">
                  SANDBOX
                </span>
              </div>
              <p className="mt-1.5 text-sm text-[#4B5563]">
                Pay on SSLCOMMERZ&apos;s own page with bKash, Nagad, Rocket, Visa or Mastercard. This is a test gateway, so no real money is taken.
              </p>

              <button
                type="button"
                disabled={!isHeld || sslLoading}
                onClick={handleSslCommerz}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#162040] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:cursor-not-allowed disabled:bg-[#E5E0D6] disabled:text-[#667085] cursor-pointer"
              >
                <span>
                  {sslLoading
                    ? "Opening payment page..."
                    : isHeld
                      ? `Pay ${formatBDT(order.quoted_amount_minor)}`
                      : isConfirmedOrFulfilled
                        ? "Already Paid"
                        : "Payment Closed"}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </section>

            {/* MODE 2: Collapsed-by-default Test Payment Sandbox & Activity Log */}
            {showSimulator && (
              <section className="rounded-2xl border border-[#C97A10]/60 bg-white overflow-hidden">
                <button
                  type="button"
                  aria-expanded={simDrawerOpen}
                  onClick={() => setSimDrawerOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#FAF8F5] sm:px-6 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <FlaskConical className="h-5 w-5 text-[#C97A10]" aria-hidden="true" />
                    <span className="font-display text-base font-bold text-[#162040]">
                      Test Payments &amp; Activity Log
                    </span>
                    <span className="rounded-md border border-[#C97A10]/40 bg-[#FEF6E6] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#8A5106] uppercase">
                      DEMO
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-[#4B5568] transition-transform ${
                      simDrawerOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {simDrawerOpen && (
                  <div className="space-y-6 border-t border-[#E5E0D6] p-5 sm:p-6">
                    <div>
                      <p className="text-sm text-[#4B5563]">
                        Try each payment outcome without leaving the site. The server handles these
                        the same way as real gateway messages.
                      </p>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {SIMULATOR_SCENARIOS.map((sc, idx) => {
                          const isRunning = simLoading === sc.id;
                          const disabled =
                            simLoading !== null ||
                            (!isHeld &&
                              sc.id !== "webhook_replay" &&
                              sc.id !== "late_success_refund_review");
                          const Icon = sc.Icon;
                          return (
                            <button
                              key={sc.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleSimulate(sc.id)}
                              className={`flex items-start justify-between gap-3 rounded-xl border bg-white p-3.5 text-left transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
                                idx === SIMULATOR_SCENARIOS.length - 1 ? "sm:col-span-2" : ""
                              } ${sc.accent}`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold">
                                  {isRunning ? `Running ${sc.title}...` : sc.title}
                                </p>
                                <p className="mt-0.5 text-xs text-[#4B5563]">{sc.subtitle}</p>
                              </div>
                              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Live OrderEvent Audit Trace (NFR-AUD-01) */}
                    <div className="border-t border-[#E5E0D6] pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Terminal className="h-4 w-4 text-[#162040]" aria-hidden="true" />
                          <h3 className="font-display text-sm font-bold text-[#162040]">
                            Order Activity Log
                          </h3>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-[#0B7A57] tabular-nums">
                          UPDATED{" "}
                          {serverNow
                            ? formatDhakaTime(serverNow, { includeDate: false, includeSeconds: true })
                            : "+06:00"}
                        </span>
                      </div>

                      <div className="mt-3 space-y-2">
                        {(order.order_events ?? []).length === 0 ? (
                          <p className="font-mono text-xs text-[#667085]">No events recorded yet.</p>
                        ) : (
                          (order.order_events ?? []).map((ev) => (
                            <div
                              key={ev.id}
                              className="flex flex-col gap-1.5 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                                <span className="text-[#667085] tabular-nums">
                                  {formatDhakaTime(ev.created_at, {
                                    includeDate: false,
                                    includeSeconds: true,
                                    includeZone: false,
                                  })}
                                </span>
                                <span className="font-bold text-[#162040] uppercase">
                                  {ev.from_status
                                    ? `${ev.from_status} → ${ev.to_status}`
                                    : ev.to_status}
                                </span>
                                <span className="text-[#4B5563]">({ev.event_type})</span>
                              </div>
                              <span className="w-fit rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#162040] uppercase">
                                {ev.actor_type}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Refund Reviews recorded on this order (D3) */}
                      {order.refund_reviews && order.refund_reviews.length > 0 && (
                        <div className="mt-5 rounded-xl border border-[#C97A10]/45 bg-[#FEF6E6] p-4 space-y-2">
                          <p className="text-xs font-bold text-[#8A5106] uppercase">
                            Refund Reviews
                          </p>
                          {order.refund_reviews.map((rr) => (
                            <div
                              key={rr.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#713F12]"
                            >
                              <span>
                                <strong className="font-mono">RR-{rr.id}</strong> ·{" "}
                                {formatBDTExact(rr.amount_minor)} — {stripRequirementCodes(rr.reason)}
                              </span>
                              <StatusBadge status={rr.review_status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right Sticky Sidebar: Frozen BDT Receipt */}
          <aside className="space-y-4">
            <div className="sticky top-20 rounded-2xl border border-[#E5E0D6] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-[#667085] uppercase">
                  Order Summary
                </span>
                <span className="font-mono text-xs font-bold text-[#162040] tabular-nums">
                  #LC-{String(order.id).padStart(4, "0")}
                </span>
              </div>

              <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3.5">
                <p className="font-display text-sm font-bold text-[#162040]">
                  {order.listing_title ?? `Listing #${order.listing_id}`}
                </p>
                <p className="mt-1 text-xs text-[#4B5563]">
                  Seller: {order.seller_display_name ?? "—"}
                </p>
                <p className="mt-1 font-mono text-xs text-[#667085] tabular-nums">
                  Qty: {order.quantity} {order.quantity === 1 ? "unit" : "units"} · Deadline:{" "}
                  {formatDhakaTime(order.fulfilment_deadline_at)}
                </p>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-[#0B7A57]/25 bg-[#E9F7F1] px-3 py-2 text-xs font-semibold text-[#0B7A57]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>This price will not change</span>
              </div>

              <div className="space-y-2 border-t border-[#E5E0D6] pt-3 text-sm">
                {order.original_total_minor && order.original_total_minor > order.quoted_amount_minor && (
                  <>
                    <div className="flex justify-between text-[#4B5563]">
                      <span>Original Price</span>
                      <span className="font-mono tabular-nums">
                        {formatBDTExact(order.original_total_minor)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#0B7A57]">
                      <span>LastCall Rescue Savings</span>
                      <span className="font-mono font-semibold tabular-nums">
                        -{formatBDTExact(savingsMinor)}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-[#4B5563]">
                  <span>Platform Service Fee</span>
                  <span className="font-mono tabular-nums">৳0.00</span>
                </div>
                <div className="flex items-baseline justify-between border-t border-[#E5E0D6] pt-3">
                  <span className="font-display text-base font-bold text-[#162040]">
                    {isConfirmedOrFulfilled ? "Total Paid" : "Total"}
                  </span>
                  <span className="font-mono text-xl font-bold text-[#162040] tabular-nums">
                    {formatBDTExact(order.quoted_amount_minor)}
                  </span>
                </div>
              </div>

              <p className="rounded-lg bg-[#FAF8F5] p-3 text-xs leading-relaxed text-[#667085]">
                If the payment is declined, the reservation closes and you can reserve again. If a
                payment arrives after the timer ends, an administrator reviews it for a refund.
              </p>

              {isHeld ? (
                <button
                  type="button"
                  disabled={cancelLoading}
                  onClick={handleCancelHold}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5E0D6] bg-white px-4 py-2.5 text-xs font-semibold text-[#4B5563] transition-colors hover:border-[#DC2626] hover:bg-[#FDECEC] hover:text-[#B91C1C] cursor-pointer"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{cancelLoading ? "Cancelling..." : "Cancel Reservation"}</span>
                </button>
              ) : isConfirmedOrFulfilled ? (
                <div className="space-y-2">
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B7A57] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#096446]"
                  >
                    <span>View Order &amp; Code</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  {(order.listing_category === "bus_ticket" ||
                    order.listing_category === "event_ticket") && (
                    <Link
                      href="/my-tickets"
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#162040] bg-white px-4 py-2.5 text-sm font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                    >
                      <Ticket className="h-4 w-4" aria-hidden="true" />
                      <span>Open Digital Ticket Wallet</span>
                    </Link>
                  )}
                </div>
              ) : (
                <Link
                  href={`/listings/${order.listing_id}`}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#162040] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954]"
                >
                  <span>View Offer to Reserve Again</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutDualModePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
          <DetailSkeleton />
        </div>
      }
    >
      <CheckoutDualModeContent />
    </Suspense>
  );
}
