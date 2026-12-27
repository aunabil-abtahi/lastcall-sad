// Pure Client & Server Formatting & Dynamic Time-Decay Price Helpers
// Timezone standard: Asia/Dhaka (UTC+06:00), Monetary standard: BIGINT BDT minor units (100 = ৳1.00)

import type { ActivePriceResult, DiscountRule } from "./types";

const DHAKA_TZ = "Asia/Dhaka";

/**
 * Format BDT minor units (paisa) into crisp Bangladesh Taka display.
 * Drops `.00` for whole Taka (e.g., 165000 -> "৳1,650"), keeps decimals when non-zero (e.g., 165050 -> "৳1,650.50").
 */
export function formatBDT(minor: number | string | null | undefined): string {
  const num = typeof minor === "string" ? Number(minor) : (minor ?? 0);
  if (!Number.isFinite(num)) return "৳0";
  const taka = num / 100;
  const hasFraction = Math.abs(num % 100) !== 0;
  const formatted = new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(taka);
  return `৳${formatted}`;
}

/**
 * Always render 2 decimal places for accounting/receipt views (e.g., 165000 -> "৳1,650.00").
 */
export function formatBDTExact(minor: number | string | null | undefined): string {
  const num = typeof minor === "string" ? Number(minor) : (minor ?? 0);
  if (!Number.isFinite(num)) return "৳0.00";
  const formatted = new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num / 100);
  return `৳${formatted}`;
}

/**
 * Convert major BDT Taka (e.g. 520 or "520.50") to exact integer minor units (paisa).
 */
export function bdtToMinor(major: number | string): number {
  const parsed = typeof major === "string" ? Number(major) : major;
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

/**
 * Format an ISO timestamp in Asia/Dhaka (+06:00), e.g., "27 Dec, 7:30 PM BST".
 */
export function formatDhakaTime(
  iso: string | Date | null | undefined,
  options?: { includeDate?: boolean; includeSeconds?: boolean; includeZone?: boolean }
): string {
  if (!iso) return "—";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  const includeDate = options?.includeDate ?? true;
  const includeSeconds = options?.includeSeconds ?? false;
  const includeZone = options?.includeZone ?? true;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TZ,
    ...(includeDate ? { day: "2-digit", month: "short" } : {}),
    hour: "numeric",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" } : {}),
    hour12: true,
  }).format(date);

  return includeZone ? `${parts} BST` : parts;
}

/**
 * Format a full date + time in Asia/Dhaka, e.g., "27 Dec 2026, 09:45 PM BST".
 */
export function formatDhakaDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);

  return `${formatted} BST`;
}

/**
 * Format live Dhaka BST clock chip (e.g., "09:42:15 PM BST").
 */
export function formatDhakaClock(now: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(now);
  return `${formatted.toUpperCase()} BST`;
}

export interface TimeRemaining {
  totalMs: number;
  totalSeconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
  urgent: boolean; // <= 60 minutes remaining
  label: string;
  compact: string;
}

/**
 * Compute remaining time until an exclusive ISO deadline using an optional serverNow reference.
 */
export function calcTimeRemaining(
  deadlineIso: string | Date | null | undefined,
  serverNow?: string | Date | number
): TimeRemaining {
  if (!deadlineIso) {
    return {
      totalMs: 0,
      totalSeconds: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      expired: true,
      urgent: false,
      label: "Expired",
      compact: "00:00",
    };
  }

  const targetMs =
    deadlineIso instanceof Date ? deadlineIso.getTime() : new Date(deadlineIso).getTime();
  const nowMs =
    serverNow === undefined
      ? Date.now()
      : typeof serverNow === "number"
        ? serverNow
        : serverNow instanceof Date
          ? serverNow.getTime()
          : new Date(serverNow).getTime();

  const diffMs = targetMs - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      totalMs: 0,
      totalSeconds: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      expired: true,
      urgent: false,
      label: "Expired",
      compact: "00:00",
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const urgent = diffMs <= 60 * 60 * 1000;

  const pad = (v: number) => String(v).padStart(2, "0");

  let label: string;
  let compact: string;
  if (days > 0) {
    label = `${days}d ${hours}h left`;
    compact = `${days}d ${hours}h`;
  } else if (hours > 0) {
    label = `${hours}h ${minutes}m left`;
    compact = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  } else {
    label = `${minutes}m ${pad(seconds)}s left`;
    compact = `${pad(minutes)}:${pad(seconds)}`;
  }

  return {
    totalMs: diffMs,
    totalSeconds,
    days,
    hours,
    minutes,
    seconds,
    expired: false,
    urgent,
    label,
    compact,
  };
}

/**
 * Pure dynamic time-decay pricing evaluator (SRS FR-PRICE-01..03).
 * Matches the lowest threshold_minutes rule where remainingMinutes <= threshold_minutes.
 * Guarantees effective_price_minor stays strictly > 0 and < originalPriceMinor.
 */
export function computeActiveFoodPrice(
  baseSaleMinor: number,
  originalPriceMinor: number,
  rules: DiscountRule[] | null | undefined,
  salesCutoffIso: string | Date,
  nowMs: number = Date.now()
): ActivePriceResult {
  const cutoffMs =
    salesCutoffIso instanceof Date
      ? salesCutoffIso.getTime()
      : new Date(salesCutoffIso).getTime();
  const remainingMinutes = Math.max(0, (cutoffMs - nowMs) / 60000);

  const safeBase = Math.max(100, Math.min(baseSaleMinor, originalPriceMinor - 1));
  const sortedRules = [...(rules ?? [])].sort(
    (a, b) => a.threshold_minutes - b.threshold_minutes
  );

  // Rules ordered ascending by threshold_minutes: the first rule with remainingMinutes <= threshold_minutes
  // is the tightest (closest-to-cutoff) active discount tier.
  let matchedRule: DiscountRule | null = null;
  let matchedIndex = 0;

  for (let i = 0; i < sortedRules.length; i++) {
    const rule = sortedRules[i];
    if (remainingMinutes <= rule.threshold_minutes) {
      matchedRule = rule;
      // Tier index 1 = widest threshold, highest index = tightest urgency tier
      matchedIndex = sortedRules.length - i;
      break;
    }
  }

  let effectiveMinor = safeBase;
  if (matchedRule) {
    const ruleDiscounted = Math.round(
      originalPriceMinor * (1 - Number(matchedRule.discount_percent) / 100)
    );
    // Clamp strictly to [100, originalPriceMinor - 1] and never increase above baseSaleMinor
    const clamped = Math.max(100, Math.min(ruleDiscounted, originalPriceMinor - 1));
    effectiveMinor = Math.min(safeBase, clamped);
  }

  const savingsMinor = Math.max(0, originalPriceMinor - effectiveMinor);
  const discountPercent =
    originalPriceMinor > 0
      ? Math.round((savingsMinor / originalPriceMinor) * 100)
      : 0;

  return {
    effective_price_minor: effectiveMinor,
    discount_percent: discountPercent,
    savings_minor: savingsMinor,
    active_rule: matchedRule,
    tier_index: matchedIndex,
  };
}

/**
 * Compute discount percentage from original and effective minor prices.
 */
export function calcDiscountPercent(originalMinor: number, effectiveMinor: number): number {
  if (!originalMinor || originalMinor <= 0) return 0;
  return Math.max(0, Math.round(((originalMinor - effectiveMinor) / originalMinor) * 100));
}

/**
 * Short relative timestamp string (e.g., "Just now", "12m ago", "3h ago", "2d ago").
 */
export function formatRelativeTime(iso: string | Date, nowMs: number = Date.now()): string {
  const ts = iso instanceof Date ? iso.getTime() : new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}
