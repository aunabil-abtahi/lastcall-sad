"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  Package,
  PlusCircle,
  RefreshCw,
  ShoppingBag,
  Star,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import { CategoryPill } from "@/components/CategoryPill";
import { CountdownBadge } from "@/components/CountdownBadge";
import {
  EmptyState,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { formatBDT, formatDhakaTime } from "@/lib/format";
import type { Listing, ListingStatus, Order, Review, SellerAnalytics } from "@/lib/types";
import { SellerShell } from "../_components/SellerShell";

interface SellerDashboardPayload {
  analytics: SellerAnalytics | null;
  listings: Listing[];
  recentOrders: Order[];
  reviews: Review[];
  serverNow: string;
}

const STATUS_TABS: { key: "all" | ListingStatus; label: string }[] = [
  { key: "all", label: "All Submissions" },
  { key: "published", label: "Live" },
  { key: "pending_review", label: "Pending Review" },
  { key: "draft", label: "Draft-Only" },
  { key: "rejected", label: "Rejected" },
  { key: "expired", label: "Expired" },
  { key: "withdrawn", label: "Withdrawn" },
];

export default function SellerDashboardPage() {
  const { apiFetch, user } = useAuth();
  const [data, setData] = useState<SellerDashboardPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | ListingStatus>("all");
  const [withdrawingId, setWithdrawingId] = useState<number | null>(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiFetch<SellerDashboardPayload>("/api/seller/dashboard", {
        method: "GET",
      });
      setData(payload);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load Seller BI Dashboard metrics."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleWithdraw = async (listingId: number) => {
    setWithdrawingId(listingId);
    setError(null);
    setToast(null);
    try {
      await apiFetch(`/api/listings/${listingId}`, {
        method: "DELETE",
      });
      setConfirmWithdrawId(null);
      setToast(
        `Listing #${listingId} withdrawn. Unsold stock marked Unavailable and unpaid holds voided (FR-ADMIN-02 / FR-ADMIN-03).`
      );
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not withdraw this listing."
      );
    } finally {
      setWithdrawingId(null);
    }
  };

  const analytics = data?.analytics;
  const listings = useMemo(() => data?.listings ?? [], [data?.listings]);
  const recentOrders = useMemo(() => data?.recentOrders ?? [], [data?.recentOrders]);

  const filteredListings = useMemo(() => {
    if (statusFilter === "all") return listings;
    return listings.filter((l) => l.listing_status === statusFilter);
  }, [listings, statusFilter]);

  const fulfilmentRate = useMemo(() => {
    if (!analytics || analytics.paid_orders <= 0) return "100.0%";
    return `${((analytics.fulfilled_orders / analytics.paid_orders) * 100).toFixed(1)}%`;
  }, [analytics]);

  const pendingActionOrders = useMemo(
    () => recentOrders.filter((o) => o.order_status === "confirmed"),
    [recentOrders]
  );

  return (
    <SellerShell
      title="Seller Dashboard & BI Analytics"
      subtitle="Monitor time-sensitive surplus food rescue performance, verified event & bus ticket sales, and live submissions (view_seller_analytics)."
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <Link
            href="/seller/listings/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#162040] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2954] sm:text-sm"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>New Listing</span>
          </Link>
        </div>
      }
    >
      {error && (
        <ErrorBanner
          title="Seller Analytics Error"
          message={error}
          onRetry={() => void loadDashboard()}
          className="mb-6"
        />
      )}
      {toast && (
        <SuccessToast
          title="Listing Updated"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-6"
        />
      )}

      {/* 4 KPI Cards matching Figma 06 & Stitch 07 */}
      <section
        aria-label="Seller Key Performance Indicators"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Active Listings
            </span>
            <Package className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-mono text-3xl font-bold text-[#162040] tabular-nums">
              {loading ? "—" : (analytics?.active_listings ?? 0)}
            </p>
            <span className="rounded-md bg-[#E9F7F1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B7A57] tabular-nums">
              {analytics?.total_listings ?? listings.length} total
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#667085]">
            Live reservable before BST cutoff
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Units Rescued
            </span>
            <TrendingUp className="h-4 w-4 text-[#0B7A57]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-mono text-3xl font-bold text-[#0B7A57] tabular-nums">
              {loading ? "—" : `${analytics?.total_units_sold ?? 0}`}
            </p>
            <span className="font-mono text-xs font-medium text-[#4B5563] tabular-nums">
              {analytics?.paid_orders ?? 0} paid orders
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#667085]">
            Zero food waste &amp; verified seat transfers
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Revenue Recovered
            </span>
            <Wallet className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-mono text-3xl font-bold text-[#162040] tabular-nums">
              {loading ? "—" : formatBDT(analytics?.total_revenue_minor ?? 0)}
            </p>
          </div>
          <p className="mt-1.5 font-mono text-xs text-[#0B7A57] tabular-nums">
            {formatBDT(analytics?.fulfilled_revenue_minor ?? 0)} fulfilled handover
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Fulfilment &amp; Rating
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#C97A10]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-mono text-3xl font-bold text-[#162040] tabular-nums">
              {loading ? "—" : fulfilmentRate}
            </p>
            <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[#162040] tabular-nums">
              <Star className="h-4 w-4 fill-[#C97A10] text-[#C97A10]" aria-hidden="true" />
              {Number(analytics?.average_rating ?? 0).toFixed(1)}
              <span className="text-xs font-normal text-[#667085]">
                ({analytics?.review_count ?? 0})
              </span>
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#667085]">
            {analytics?.fulfilled_orders ?? 0} / {analytics?.paid_orders ?? 0} handovers verified ·{" "}
            {analytics?.follower_count ?? 0} followers
          </p>
        </div>
      </section>

      {/* Quick Action Cards */}
      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/seller/listings/new"
          className="group flex items-center justify-between rounded-xl border border-[#E5E0D6] bg-white p-4 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#162040] text-white">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#162040]">Listing Studio</p>
              <p className="text-xs text-[#667085]">Food, Event, Bus &amp; Drafts</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#667085] transition-transform group-hover:translate-x-0.5 group-hover:text-[#162040]" aria-hidden="true" />
        </Link>

        <Link
          href="/seller/sales"
          className="group flex items-center justify-between rounded-xl border border-[#E5E0D6] bg-white p-4 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E9F7F1] text-[#0B7A57]">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#162040]">
                Order Fulfilment
                {pendingActionOrders.length > 0 && (
                  <span className="ml-2 inline-flex rounded-full bg-[#E6484D] px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                    {pendingActionOrders.length}
                  </span>
                )}
              </p>
              <p className="text-xs text-[#667085]">Confirm pickup &amp; handovers</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#667085] transition-transform group-hover:translate-x-0.5 group-hover:text-[#162040]" aria-hidden="true" />
        </Link>

        <Link
          href="/seller/events/new"
          className="group flex items-center justify-between rounded-xl border border-[#E5E0D6] bg-white p-4 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FEF6E6] text-[#8A5106]">
              <CalendarPlus className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#162040]">Create Event</p>
              <p className="text-xs text-[#667085]">
                {user?.seller_profile?.seller_type === "event_organizer" || user?.role === "admin"
                  ? "Issue Dhaka event schedule"
                  : "Event organizers only"}
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#667085] transition-transform group-hover:translate-x-0.5 group-hover:text-[#162040]" aria-hidden="true" />
        </Link>

        <Link
          href="/seller/reviews"
          className="group flex items-center justify-between rounded-xl border border-[#E5E0D6] bg-white p-4 transition-colors hover:border-[#162040]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#162040]">
              <Star className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#162040]">Verified Reviews</p>
              <p className="text-xs text-[#667085]">
                {analytics?.review_count ?? 0} post-fulfilment ratings
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#667085] transition-transform group-hover:translate-x-0.5 group-hover:text-[#162040]" aria-hidden="true" />
        </Link>
      </section>

      {/* Seller Submissions & Inventory Table */}
      <section className="mt-8 rounded-2xl border border-[#E5E0D6] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E5E0D6] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#162040]">
              My Listings &amp; Submissions
            </h2>
            <p className="text-xs text-[#667085]">
              Manage live multi-unit food lots, pending Event/Bus eligibility reviews, and Draft-Only
              records.
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {STATUS_TABS.map((tab) => {
              const count =
                tab.key === "all"
                  ? listings.length
                  : listings.filter((l) => l.listing_status === tab.key).length;
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "border-[#162040] bg-[#162040] text-white"
                      : "border-[#E5E0D6] bg-[#FAF8F5] text-[#4B5563] hover:bg-[#F2EFE9]"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5 animate-pulse">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-lg bg-[#F2EFE9]" />
            ))}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No listings match this filter"
              description="Publish a multi-unit surplus food lot, submit an Event or Intercity Bus ticket for Admin review, or save a Train NID Draft-Only demonstration record."
              actionLabel="Open Listing Studio"
              actionHref="/seller/listings/new"
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E0D6] bg-[#FAF8F5] font-mono text-[11px] uppercase tracking-wider text-[#667085]">
                  <th className="px-5 py-3 font-semibold">Listing</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Stock</th>
                  <th className="px-4 py-3 font-semibold">Price (BDT)</th>
                  <th className="px-4 py-3 font-semibold">Sales Cutoff</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D6]">
                {filteredListings.map((listing) => {
                  const canWithdraw =
                    listing.listing_status === "published" ||
                    listing.listing_status === "pending_review" ||
                    listing.listing_status === "draft";
                  return (
                    <tr key={listing.id} className="hover:bg-[#FAF8F5]/80">
                      <td className="px-5 py-3.5">
                        <div className="max-w-xs">
                          <p className="font-semibold text-[#162040] truncate">
                            {listing.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#667085] truncate">
                            <span className="font-mono">#{listing.id}</span> · {listing.area},{" "}
                            {listing.city}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <CategoryPill category={listing.category} size="sm" />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          status={
                            listing.category === "train_ticket" &&
                            listing.listing_status === "draft"
                              ? "nid_draft_only"
                              : listing.listing_status
                          }
                        />
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#162040]">
                        {listing.total_units > 0
                          ? `${listing.available_units} / ${listing.total_units} avail`
                          : "Draft only"}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                        <span className="font-bold text-[#0B7A57]">
                          {formatBDT(listing.effective_price_minor)}
                        </span>
                        <span className="ml-1.5 text-[#667085] line-through">
                          {formatBDT(listing.original_price_minor)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="space-y-0.5">
                          <p className="font-mono text-xs text-[#162040] tabular-nums">
                            {formatDhakaTime(listing.sales_cutoff_at)}
                          </p>
                          {listing.listing_status === "published" && (
                            <CountdownBadge
                              deadline={listing.sales_cutoff_at}
                              serverNow={data?.serverNow}
                              variant="inline"
                              showDot={false}
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {listing.listing_status === "published" && (
                            <Link
                              href={`/listings/${listing.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E5E0D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
                            >
                              <span>View</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          )}
                          {canWithdraw && confirmWithdrawId !== listing.id && (
                            <button
                              type="button"
                              onClick={() => setConfirmWithdrawId(listing.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E6484D]/35 bg-[#FDECEC] px-2.5 py-1 text-xs font-semibold text-[#B9282E] hover:bg-[#FAD6D6] cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              <span>Withdraw</span>
                            </button>
                          )}
                          {confirmWithdrawId === listing.id && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={withdrawingId === listing.id}
                                onClick={() => void handleWithdraw(listing.id)}
                                className="rounded-md bg-[#E6484D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#C8373C] disabled:opacity-60 cursor-pointer"
                              >
                                {withdrawingId === listing.id ? "Withdrawing..." : "Confirm"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmWithdrawId(null)}
                                className="rounded-md border border-[#E5E0D6] bg-white px-2 py-1 text-xs font-medium text-[#4B5563] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Incoming Orders Preview */}
      {recentOrders.length > 0 && (
        <section className="mt-6 rounded-2xl border border-[#E5E0D6] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#162040]">
                Recent Incoming Orders
              </h2>
              <p className="text-xs text-[#667085]">
                Fulfil payment-verified food pickups and ticket handovers before their deadlines.
              </p>
            </div>
            <Link
              href="/seller/sales"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#162040] hover:underline"
            >
              <span>Open Fulfilment Desk</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {recentOrders.slice(0, 4).map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#162040]">
                      #ORD-{order.id}
                    </span>
                    <StatusBadge status={order.order_status} />
                    {order.has_blocking_exception && (
                      <StatusBadge status="open_blocking" />
                    )}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#162040] truncate">
                    {order.listing_title || `Listing #${order.listing_id}`}
                  </p>
                  <p className="text-xs text-[#667085]">
                    Buyer: {order.buyer_name || `#${order.buyer_id}`} · Qty{" "}
                    <span className="font-mono tabular-nums">{order.quantity}</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-sm font-bold text-[#162040] tabular-nums">
                    {formatBDT(order.quoted_amount_minor)}
                  </p>
                  <Link
                    href="/seller/sales"
                    className="mt-1 inline-block text-xs font-semibold text-[#0B7A57] hover:underline"
                  >
                    Manage →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </SellerShell>
  );
}
