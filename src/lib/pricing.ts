// Server-authoritative dynamic time-decay pricing engine (SRS FR-PRICE-01..03)

import { computeActiveFoodPrice } from "./format";
import type { ActivePriceResult, DiscountRule, ListingCategory } from "./types";

export { computeActiveFoodPrice };

export interface DiscountRuleValidation {
  valid: boolean;
  error?: string;
}

/**
 * Validates food time-decay discount rules per SRS FR-PRICE-01:
 * - Each threshold_minutes must be positive and unique.
 * - Each discount_percent must be in [0, 100].
 * - Resulting unit price must remain strictly > 0 and < original_price_minor.
 */
export function validateDiscountRules(
  originalPriceMinor: number,
  baseSaleMinor: number,
  rules: DiscountRule[]
): DiscountRuleValidation {
  if (!Number.isInteger(originalPriceMinor) || originalPriceMinor <= 0) {
    return { valid: false, error: "Original price must be a positive minor-unit integer." };
  }
  if (!Number.isInteger(baseSaleMinor) || baseSaleMinor <= 0 || baseSaleMinor >= originalPriceMinor) {
    return {
      valid: false,
      error: "Base sale price must be strictly positive and lower than original price (FR-LIST-01).",
    };
  }

  const seenThresholds = new Set<number>();
  for (const rule of rules) {
    if (!Number.isInteger(rule.threshold_minutes) || rule.threshold_minutes <= 0) {
      return { valid: false, error: "Discount threshold_minutes must be a positive integer." };
    }
    if (seenThresholds.has(rule.threshold_minutes)) {
      return {
        valid: false,
        error: `Duplicate discount threshold (${rule.threshold_minutes} minutes) is not allowed.`,
      };
    }
    seenThresholds.add(rule.threshold_minutes);

    if (
      !Number.isFinite(rule.discount_percent) ||
      rule.discount_percent < 0 ||
      rule.discount_percent >= 100
    ) {
      return {
        valid: false,
        error: "Discount percent must be between 0 and 99.99 so unit price remains positive.",
      };
    }

    const resultingMinor = Math.round(originalPriceMinor * (1 - rule.discount_percent / 100));
    if (resultingMinor <= 0 || resultingMinor >= originalPriceMinor) {
      return {
        valid: false,
        error: `Discount tier at ${rule.threshold_minutes}m produces an invalid price (${resultingMinor} minor units).`,
      };
    }
  }

  // The price may only fall as the cutoff gets closer
  const towardsCutoff = [...rules].sort((a, b) => b.threshold_minutes - a.threshold_minutes);
  for (let i = 1; i < towardsCutoff.length; i++) {
    if (towardsCutoff[i].discount_percent <= towardsCutoff[i - 1].discount_percent) {
      return {
        valid: false,
        error: `The discount at ${towardsCutoff[i].threshold_minutes} minutes before cutoff must be larger than the one at ${towardsCutoff[i - 1].threshold_minutes} minutes.`,
      };
    }
  }

  return { valid: true };
}

/**
 * Computes authoritative effective unit price for any listing category.
 * Food listings apply active time-decay rules; Event & Bus tickets use their approved fixed sale price.
 */
export function evaluateListingPrice(params: {
  category: ListingCategory;
  originalPriceMinor: number;
  baseSaleMinor: number;
  salesCutoffAt: string | Date;
  discountRules?: DiscountRule[] | null;
  nowMs?: number;
}): ActivePriceResult {
  const { category, originalPriceMinor, baseSaleMinor, salesCutoffAt, discountRules, nowMs } = params;

  if (category === "food") {
    return computeActiveFoodPrice(
      baseSaleMinor,
      originalPriceMinor,
      discountRules ?? [],
      salesCutoffAt,
      nowMs
    );
  }

  const savingsMinor = Math.max(0, originalPriceMinor - baseSaleMinor);
  const discountPercent =
    originalPriceMinor > 0 ? Math.round((savingsMinor / originalPriceMinor) * 100) : 0;

  return {
    effective_price_minor: baseSaleMinor,
    discount_percent: discountPercent,
    savings_minor: savingsMinor,
    active_rule: null,
    tier_index: 0,
  };
}
