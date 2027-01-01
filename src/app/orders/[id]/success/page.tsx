"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Receipt,
  ShieldCheck,
  Store,
  Ticket,
} from "lucide-react";
import type { Order } from "@/lib/types";
import { formatBDTExact, formatDhakaTime } from "@/lib/format";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { DetailSkeleton, ErrorBanner } from "@/components/StateViews";

export default function OrderConfirmationSuccessPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<{ order: Order }>(`/api/orders/${params.id}`);
      setOrder(data.order);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load order receipt.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, params.id]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(`/orders/${params.id}/success`)}`);
      return;
    }
    setLoading(true);
    void loadOrder();
  }, [authLoading, authenticated, loadOrder, params.id, router]);

  // Only a paid order has a receipt; anything else belongs on its own page
  const isPaid = order?.order_status === "confirmed" || order?.order_status === "fulfilled";
  useEffect(() => {
    if (order && !isPaid) {
      router.replace(order.order_status === "held" ? `/checkout/${order.id}` : `/orders/${order.id}`);
    }
  }, [order, isPaid, router]);

  if (loading || authLoading || (order && !isPaid)) {
    return (
      <div className="mx-auto max-w-[780px] px-4 py-8 sm:px-6">
        <DetailSkeleton />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-[780px] px-4 py-8 sm:px-6 space-y-4">
        <ErrorBanner
          title="Order receipt unavailable"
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

  const latestAttempt =
    order.payment_attempts?.find((a) => a.application_disposition === "applied") ?? null;
  const isTicket =
    order.listing_category === "bus_ticket" || order.listing_category === "event_ticket";
  const locationLabel =
    order.food_details?.pickup_address ||
    order.bus_details?.boarding_point ||
    order.event_details?.venue_name ||
    [order.listing?.area, order.listing?.city].filter(Boolean).join(", ") ||
    "See order details";

  return (
    <div className="mx-auto max-w-[780px] px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-[#E5E0D6] bg-white overflow-hidden shadow-xs">
        {/* Emerald Confirmation Header */}
        <div className="border-b border-[#0B7A57]/20 bg-[#E9F7F1] px-6 py-6 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0B7A57] text-white">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="font-mono text-xs font-bold tracking-wider text-[#0B7A57] uppercase">
                  Payment Received
                </p>
                <h1 className="font-display text-2xl font-bold text-[#162040]">
                  Order #LC-{String(order.id).padStart(4, "0")} Confirmed
                </h1>
              </div>
            </div>
            <StatusBadge status={order.order_status} size="md" />
          </div>
          <p className="mt-3 text-sm text-[#162040]/85">
            {isTicket
              ? "Give the seller this code when they hand over your ticket."
              : "Show this code when you collect your food."}
          </p>
          {order.handover_code && (
            <p className="mt-2 font-mono text-3xl font-bold tracking-wider text-[#162040] tabular-nums">
              {order.handover_code}
            </p>
          )}
        </div>

        {/* Structured Receipt Details */}
        <div className="p-6 sm:p-8 space-y-6">
          <dl className="grid grid-cols-1 gap-4 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 sm:grid-cols-2">
            <div>
              <dt className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#646B7A] uppercase">
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                Order Number
              </dt>
              <dd className="mt-1 font-mono text-sm font-bold text-[#162040] tabular-nums">
                #LC-{String(order.id).padStart(4, "0")}
              </dd>
            </div>

            <div>
              <dt className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#646B7A] uppercase">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Transaction Reference
              </dt>
              <dd className="mt-1 truncate font-mono text-sm font-bold text-[#162040]">
                {latestAttempt?.transaction_reference ?? "—"}
              </dd>
            </div>

            <div>
              <dt className="font-mono text-[11px] font-semibold text-[#646B7A] uppercase">
                Item &amp; Quantity
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#162040]">
                {order.listing_title ?? `Listing #${order.listing_id}`} · {order.quantity}{" "}
                {order.quantity === 1 ? "unit" : "units"}
              </dd>
            </div>

            <div>
              <dt className="font-mono text-[11px] font-semibold text-[#646B7A] uppercase">
                Total Paid
              </dt>
              <dd className="mt-1 font-mono text-lg font-bold text-[#0B7A57] tabular-nums">
                {formatBDTExact(order.quoted_amount_minor)}
              </dd>
            </div>

            <div>
              <dt className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#646B7A] uppercase">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Pickup / Handover Deadline
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-[#162040] tabular-nums">
                {formatDhakaTime(order.fulfilment_deadline_at)}
              </dd>
            </div>

            <div>
              <dt className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#646B7A] uppercase">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Location
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#162040]">
                {order.seller_display_name ? `${order.seller_display_name} · ` : ""}
                {locationLabel}
              </dd>
            </div>
          </dl>

          {/* Direct Action CTAs */}
          <div className="flex flex-col gap-3 sm:flex-row">
            {isTicket && (
              <Link
                href="/my-tickets"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#162040] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954]"
              >
                <Ticket className="h-4 w-4" aria-hidden="true" />
                <span>Open Ticket Wallet</span>
              </Link>
            )}
            <Link
              href={`/orders/${order.id}`}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#162040] bg-white px-5 py-3 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9]"
            >
              <span>Order &amp; Handover Details</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="border-t border-[#E5E0D6] pt-4 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B7A57] hover:underline"
            >
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>Browse Deals</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
