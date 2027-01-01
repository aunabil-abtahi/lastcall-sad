"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Hourglass,
  Info,
  RefreshCw,
  TrainFront,
  X,
} from "lucide-react";

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  actionHref,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-[#E5E0D6] bg-white px-6 py-12 text-center ${className}`}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#E5E0D6] bg-[#F2EFE9] text-[#162040]">
        {icon ?? <Hourglass className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="font-display text-lg font-semibold text-[#162040]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#4B5563]">{description}</p>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="mt-5 inline-flex items-center justify-center rounded-lg border border-[#162040] bg-[#162040] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E2954]"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionHref && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center justify-center rounded-lg border border-[#E5E0D6] bg-white px-4 py-2 text-sm font-medium text-[#162040] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export interface ListingGridSkeletonProps {
  count?: number;
  columns?: 2 | 3 | 4;
  className?: string;
}

export function ListingGridSkeleton({
  count = 6,
  columns = 3,
  className = "",
}: ListingGridSkeletonProps) {
  const colClass =
    columns === 4
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      : columns === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";

  return (
    <div
      role="status"
      aria-label="Loading listings"
      className={`grid gap-6 ${colClass} ${className}`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-xl border border-[#E5E0D6] bg-white animate-pulse"
        >
          <div className="h-44 w-full bg-[#F2EFE9]" />
          <div className="space-y-3 p-4">
            <div className="h-4 w-3/4 rounded bg-[#F2EFE9]" />
            <div className="h-3 w-1/2 rounded bg-[#F2EFE9]" />
            <div className="h-2 w-full rounded-full bg-[#F2EFE9]" />
            <div className="flex items-center justify-between pt-2">
              <div className="h-6 w-20 rounded bg-[#F2EFE9]" />
              <div className="h-9 w-28 rounded-lg bg-[#F2EFE9]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailSkeleton({ className = "" }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading details"
      className={`mx-auto max-w-6xl space-y-6 animate-pulse ${className}`}
    >
      <div className="h-4 w-48 rounded bg-[#F2EFE9]" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="h-72 rounded-xl border border-[#E5E0D6] bg-[#F2EFE9]" />
          <div className="h-40 rounded-xl border border-[#E5E0D6] bg-white" />
        </div>
        <div className="space-y-4">
          <div className="h-64 rounded-xl border border-[#E5E0D6] bg-white" />
          <div className="h-44 rounded-xl border border-[#E5E0D6] bg-white" />
        </div>
      </div>
    </div>
  );
}

/** Brings a banner into view when it appears or changes while scrolled off screen. */
function useRevealOnChange(message: string | undefined) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  return ref;
}

export interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorBanner({
  title = "Unable to complete request",
  message,
  onRetry,
  retryLabel = "Retry",
  className = "",
}: ErrorBannerProps) {
  const ref = useRevealOnChange(message);
  return (
    <div
      ref={ref}
      role="alert"
      className={`scroll-my-24 flex flex-col gap-3 rounded-xl border border-[#DC2626]/50 bg-[#FDECEC] p-4 text-[#B91C1C] sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-[#B91C1C]">{title}</p>
          <p className="mt-0.5 text-sm text-[#991B1B]">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#162040] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E2954] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
}

export interface SuccessToastProps {
  title: string;
  message?: string;
  code?: string;
  onDismiss?: () => void;
  className?: string;
}

export function SuccessToast({
  title,
  message,
  code,
  onDismiss,
  className = "",
}: SuccessToastProps) {
  const ref = useRevealOnChange(message ?? title);
  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      className={`scroll-my-24 flex items-start justify-between gap-3 rounded-xl border border-[#0B7A57]/35 bg-[#E9F7F1] p-4 text-[#0B7A57] ${className}`}
    >
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B7A57]" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-[#0B7A57]">{title}</p>
          {message && <p className="mt-0.5 text-sm text-[#065F46]">{message}</p>}
          {code && (
            <p className="mt-1.5 font-mono text-xs font-semibold tracking-wide text-[#0B7A57] tabular-nums">
              {code}
            </p>
          )}
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 text-[#0B7A57] transition-colors hover:bg-[#0B7A57]/10 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function InlineFieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 text-xs font-medium text-[#B91C1C]">
      {message}
    </p>
  );
}

export function NidComplianceCallout({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-[#C97A10]/45 border-l-4 border-l-[#C97A10] bg-[#FEF6E6] ${
        compact ? "p-3.5" : "p-4 sm:p-5"
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C97A10]/15 text-[#8A5106]">
          {compact ? (
            <Info className="h-4 w-4" aria-hidden="true" />
          ) : (
            <TrainFront className="h-4 w-4" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#8A5106]">
            Bangladesh Railway Train Tickets — Draft-Only (Publication Blocked)
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#713F12] sm:text-sm">
            Intercity bus operators (Green Line, Hanif, Shyamoli, Desh Travels) permit authorised counter
            name reassignment prior to departure. By contrast, Bangladesh Railway e-tickets legally bind
            each seat to the passenger&apos;s NID or Birth Registration number with on-board identity checks,
            so Train Tickets remain strictly <strong>Draft-Only</strong> and cannot be published on LastCall.
          </p>
        </div>
      </div>
    </div>
  );
}
