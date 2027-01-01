import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dhakaInputToIso,
  formatHandoverMethod,
  formatOrderRef,
  formatSellerRating,
  stripRequirementCodes,
  toDhakaInput,
} from "@/lib/format";
import { getHandoverCode, isHandoverCodeValid } from "@/lib/handover-code";
import { isSettlementReplay } from "@/lib/payment-simulator";
import { validateDiscountRules } from "@/lib/pricing";
import { safeNextPath } from "@/lib/safe-redirect";
import { parseCreateListing, safeMediaUrlSchema } from "@/lib/validators";

describe("Payment callbacks (FR-PAY-04 / FR-PAY-08)", () => {
  it("treats a processed attempt as a replay", () => {
    const paid = { application_disposition: "applied", attempt_status: "succeeded" } as const;
    expect(isSettlementReplay(paid, "succeeded")).toBe(true);
    expect(isSettlementReplay(paid, "failed")).toBe(true);
  });

  it("processes an attempt that is still pending", () => {
    const pending = { application_disposition: "pending", attempt_status: "pending" } as const;
    expect(isSettlementReplay(pending, "succeeded")).toBe(false);
  });

  it("does not swallow money that arrives after the attempt expired", () => {
    const expired = { application_disposition: "applied", attempt_status: "expired" } as const;
    expect(isSettlementReplay(expired, "succeeded")).toBe(false);
    expect(isSettlementReplay(expired, "expired")).toBe(true);
  });
});

describe("Handover codes", () => {
  beforeEach(() => vi.stubEnv("SESSION_SECRET", "unit-test-secret"));
  afterEach(() => vi.unstubAllEnvs());

  it("accepts only the code of that order, however it is typed", () => {
    const code = getHandoverCode(41);
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
    expect(getHandoverCode(41)).toBe(code);
    expect(isHandoverCodeValid(41, code)).toBe(true);
    expect(isHandoverCodeValid(41, ` lc-${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`)).toBe(true);
    expect(isHandoverCodeValid(42, code)).toBe(false);
    expect(isHandoverCodeValid(41, "")).toBe(false);
    expect(isHandoverCodeValid(41, "41")).toBe(false);
  });

  it("changes with the secret", () => {
    const code = getHandoverCode(41);
    vi.stubEnv("SESSION_SECRET", "another-secret");
    expect(getHandoverCode(41)).not.toBe(code);
  });
});

describe("Bangladesh time inputs", () => {
  it("shows and reads Dhaka time whatever the machine's timezone", () => {
    expect(toDhakaInput(new Date("2026-12-31T20:30:00.000Z"))).toBe("2027-01-01T02:30");
    expect(dhakaInputToIso("2027-01-01T02:30")).toBe("2026-12-31T20:30:00.000Z");
  });

  it("returns null for an empty or broken value", () => {
    expect(dhakaInputToIso("")).toBeNull();
    expect(dhakaInputToIso("2027-13-45T99:99")).toBeNull();
  });
});

describe("Display helpers", () => {
  it("removes requirement codes but keeps other brackets", () => {
    expect(stripRequirementCodes("Cutoff has passed (FR-LIST-06).")).toBe("Cutoff has passed.");
    expect(stripRequirementCodes("Under review (SRS D3 / FR-LIST-08).")).toBe("Under review.");
    expect(stripRequirementCodes("Limit (5 items) reached.")).toBe("Limit (5 items) reached.");
  });

  it("shows no rating until there is a review", () => {
    expect(formatSellerRating(0, 0)).toBeNull();
    expect(formatSellerRating("4.25", 4)).toMatch(/^4\.[23]$/);
  });

  it("writes handover codes as words and leaves typed text alone", () => {
    expect(formatHandoverMethod("issuer_portal_reissue")).toBe("Issuer portal reissue");
    expect(formatHandoverMethod("In-person at Counter 3")).toBe("In-person at Counter 3");
  });

  it("writes order references one way", () => {
    expect(formatOrderRef(7)).toBe("#LC-0007");
    expect(formatOrderRef(12345)).toBe("#LC-12345");
  });
});

describe("Redirects after sign-in", () => {
  it("keeps paths on this site and drops everything else", () => {
    expect(safeNextPath("/orders/5?x=1")).toBe("/orders/5?x=1");
    for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil.test", "/\t/evil.test"]) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
});

describe("Listing rules", () => {
  const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
  const food = {
    category: "food",
    title: "Evening biryani box",
    location_id: 1,
    original_price_minor: 50000,
    sale_price_minor: 30000,
    sales_cutoff_at: inHours(2),
    pickup_end_at: inHours(3),
    suitability_limit_at: inHours(4),
    pickup_address: "Road 27, Dhanmondi",
  };

  it("picks the rules by category and explains the problem", () => {
    expect(parseCreateListing(food).category).toBe("food");
    expect(() => parseCreateListing({ ...food, sale_price_minor: 60000 })).toThrow(/lower than original/);
    expect(() => parseCreateListing({ ...food, category: "boat" })).toThrow(/Choose a listing category/);
  });

  it("makes the price fall as the cutoff gets closer (FR-PRICE-01)", () => {
    const rules = (near: number, far: number) => [
      { threshold_minutes: 30, discount_percent: near },
      { threshold_minutes: 120, discount_percent: far },
    ];
    expect(validateDiscountRules(50000, 30000, rules(70, 50)).valid).toBe(true);
    expect(validateDiscountRules(50000, 30000, rules(50, 70)).valid).toBe(false);
  });

  it("accepts only pictures stored by LastCall", () => {
    const ok = (url: string) => safeMediaUrlSchema.safeParse(url).success;
    expect(ok("/images/listings/biryani_box.jpg")).toBe(true);
    expect(ok("https://abc.supabase.co/storage/v1/object/public/public-media/a.jpg")).toBe(true);
    expect(ok("//evil.test/a.jpg")).toBe(false);
    expect(ok("https://evil.test/a.jpg")).toBe(false);
    expect(ok("javascript:alert(1)")).toBe(false);
  });
});
