import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  canUserSellCategory,
  hashPassword,
  hashSessionToken,
  isApprovedSeller,
  verifyPassword,
} from "@/lib/auth";
import {
  CSRF_HEADER_NAME,
  generateCsrfToken,
  validateCsrfRequest,
  verifyCsrfToken,
} from "@/lib/csrf";
import {
  bdtToMinor,
  calcDiscountPercent,
  calcTimeRemaining,
  computeActiveFoodPrice,
  formatBDT,
  formatBDTExact,
  formatDhakaDateTime,
  formatDhakaTime,
} from "@/lib/format";
import { evaluatePaymentTransition } from "@/lib/payment-simulator";
import { evaluateListingPrice, validateDiscountRules } from "@/lib/pricing";
import type { DiscountRule, User } from "@/lib/types";
import {
  adminDemoStudioSchema,
  createBusTicketListingSchema,
  createDraftEntitlementSchema,
  createEventTicketListingSchema,
  createFoodListingSchema,
  createListingSchema,
  eligibilityDecisionSchema,
  normalizeCanonicalRef,
  registerSchema,
  reportSchema,
  reviewOrderSchema,
  simulatorPaymentSchema,
  validateUploadFile,
} from "@/lib/validators";

function futureIso(offsetMinutes: number): string {
  return new Date(Date.now() + offsetMinutes * 60_000).toISOString();
}

function makeUser(overrides: Partial<User> = {}): User {
  const now = new Date().toISOString();
  return {
    id: 1,
    full_name: "Test User",
    email: "test@lastcall.test",
    phone: "+8801711000001",
    profile_picture_url: null,
    role: "buyer",
    can_sell_individual: false,
    location_id: 1,
    location: null,
    terms_accepted: true,
    terms_version: "v0.2",
    terms_accepted_at: now,
    account_status: "active",
    created_at: now,
    updated_at: now,
    seller_profile: null,
    ...overrides,
  };
}

describe("Formatting, BDT Minor Units & Asia/Dhaka Timezone (lib/format.ts)", () => {
  it("formats whole and fractional BDT minor units accurately without float drift", () => {
    expect(formatBDT(165000)).toBe("৳1,650");
    expect(formatBDT(165050)).toBe("৳1,650.50");
    expect(formatBDT(0)).toBe("৳0");
    expect(formatBDT(null)).toBe("৳0");
    expect(formatBDTExact(165000)).toBe("৳1,650.00");
    expect(bdtToMinor(520)).toBe(52000);
    expect(bdtToMinor("520.50")).toBe(52050);
    expect(bdtToMinor(-10)).toBe(0);
    expect(calcDiscountPercent(100000, 60000)).toBe(40);
  });

  it("renders timestamps in Asia/Dhaka (+06:00 BST)", () => {
    // 2026-12-27T14:30:00Z is 20:30 (8:30 pm) in Asia/Dhaka (+06:00)
    const utcIso = "2026-12-27T14:30:00.000Z";
    const timeStr = formatDhakaTime(utcIso);
    const dtStr = formatDhakaDateTime(utcIso);
    expect(timeStr).toContain("BST");
    expect(timeStr.toLowerCase()).toContain("8:30");
    expect(dtStr).toContain("2026");
    expect(dtStr).toContain("BST");
  });

  it("computes remaining time, expiry boundary, and <=60m Expiring Soon urgency (FR-SEARCH-04)", () => {
    const baseNow = Date.parse("2026-12-27T12:00:00.000Z");

    const urgent30m = calcTimeRemaining("2026-12-27T12:30:00.000Z", baseNow);
    expect(urgent30m.expired).toBe(false);
    expect(urgent30m.urgent).toBe(true);
    expect(urgent30m.minutes).toBe(30);

    const boundary60m = calcTimeRemaining("2026-12-27T13:00:00.000Z", baseNow);
    expect(boundary60m.expired).toBe(false);
    expect(boundary60m.urgent).toBe(true);

    const nonUrgent90m = calcTimeRemaining("2026-12-27T13:30:00.000Z", baseNow);
    expect(nonUrgent90m.expired).toBe(false);
    expect(nonUrgent90m.urgent).toBe(false);

    const exactCutoff = calcTimeRemaining("2026-12-27T12:00:00.000Z", baseNow);
    expect(exactCutoff.expired).toBe(true);
    expect(exactCutoff.label).toBe("Expired");
  });
});

describe("Dynamic Time-Decay Pricing Engine (SRS FR-PRICE-01..03 / TC-113..115)", () => {
  const cutoffIso = "2026-12-27T18:00:00.000Z";
  const cutoffMs = Date.parse(cutoffIso);
  const rules: DiscountRule[] = [
    { threshold_minutes: 120, discount_percent: 30 },
    { threshold_minutes: 60, discount_percent: 45 },
    { threshold_minutes: 30, discount_percent: 60 },
  ];

  it("selects the tightest matching threshold rule as cutoff approaches (TC-114)", () => {
    // 180 min remaining -> outside all rules -> uses base sale price (80000 minor = ৳800)
    const at180 = computeActiveFoodPrice(80000, 100000, rules, cutoffIso, cutoffMs - 180 * 60_000);
    expect(at180.effective_price_minor).toBe(80000);
    expect(at180.active_rule).toBeNull();
    expect(at180.discount_percent).toBe(20);

    // 90 min remaining -> matches 120m tier (30% off ৳1,000 = ৳700)
    const at90 = computeActiveFoodPrice(80000, 100000, rules, cutoffIso, cutoffMs - 90 * 60_000);
    expect(at90.effective_price_minor).toBe(70000);
    expect(at90.active_rule?.threshold_minutes).toBe(120);
    expect(at90.discount_percent).toBe(30);

    // 45 min remaining -> matches 60m tier (45% off ৳1,000 = ৳550)
    const at45 = computeActiveFoodPrice(80000, 100000, rules, cutoffIso, cutoffMs - 45 * 60_000);
    expect(at45.effective_price_minor).toBe(55000);
    expect(at45.active_rule?.threshold_minutes).toBe(60);
    expect(at45.discount_percent).toBe(45);

    // 15 min remaining -> matches 30m tier (60% off ৳1,000 = ৳400)
    const at15 = computeActiveFoodPrice(80000, 100000, rules, cutoffIso, cutoffMs - 15 * 60_000);
    expect(at15.effective_price_minor).toBe(40000);
    expect(at15.active_rule?.threshold_minutes).toBe(30);
    expect(at15.discount_percent).toBe(60);
  });

  it("never raises price above base sale price or drops below positive floor", () => {
    // Base sale is already 50% off (50000); 120m tier is only 30% off (70000) -> stays at 50000
    const res = computeActiveFoodPrice(50000, 100000, rules, cutoffIso, cutoffMs - 90 * 60_000);
    expect(res.effective_price_minor).toBe(50000);
    expect(res.effective_price_minor).toBeGreaterThan(0);
    expect(res.effective_price_minor).toBeLessThan(100000);
  });

  it("applies time-decay only to food listings and preserves fixed approved prices for Event/Bus tickets", () => {
    const busEval = evaluateListingPrice({
      category: "bus_ticket",
      originalPriceMinor: 220000,
      baseSaleMinor: 165000,
      salesCutoffAt: cutoffIso,
      discountRules: rules,
      nowMs: cutoffMs - 10 * 60_000,
    });
    expect(busEval.effective_price_minor).toBe(165000);
    expect(busEval.active_rule).toBeNull();
    expect(busEval.discount_percent).toBe(25);
  });

  it("validates discount rule invariants and rejects duplicates or out-of-range discounts (TC-113)", () => {
    expect(validateDiscountRules(100000, 80000, rules).valid).toBe(true);
    expect(validateDiscountRules(100000, 100000, rules).valid).toBe(false);
    expect(
      validateDiscountRules(100000, 80000, [
        { threshold_minutes: 60, discount_percent: 30 },
        { threshold_minutes: 60, discount_percent: 50 },
      ]).valid
    ).toBe(false);
    expect(
      validateDiscountRules(100000, 80000, [{ threshold_minutes: 30, discount_percent: 100 }]).valid
    ).toBe(false);
    expect(
      validateDiscountRules(100000, 80000, [{ threshold_minutes: 0, discount_percent: 25 }]).valid
    ).toBe(false);
    expect(
      validateDiscountRules(100000, 80000, [{ threshold_minutes: 30, discount_percent: -5 }]).valid
    ).toBe(false);
  });
});

describe("Zod Validators, Regulatory Draft-Only Locks & Canonical Hash (lib/validators.ts)", () => {
  it("blocks public privilege self-escalation during registration (FR-USER-01 / TC-04)", () => {
    const validBuyer = registerSchema.safeParse({
      full_name: "Tanvir Hasan",
      email: "Tanvir@Example.COM",
      phone: "+8801712345678",
      password: "Password@123",
      terms_accepted: true,
    });
    expect(validBuyer.success).toBe(true);
    if (validBuyer.success) {
      expect(validBuyer.data.email).toBe("tanvir@example.com");
    }

    const adminEscalation = registerSchema.safeParse({
      full_name: "Mallory",
      email: "mallory@test.com",
      password: "Password@123",
      terms_accepted: true,
      role: "admin",
    });
    expect(adminEscalation.success).toBe(false);

    const sellerEscalation = registerSchema.safeParse({
      full_name: "Mallory",
      email: "mallory2@test.com",
      password: "Password@123",
      terms_accepted: true,
      role: "seller",
    });
    expect(sellerEscalation.success).toBe(false);
  });

  it("enforces Food Rescue price, pickup <= suitability, cutoff, and unit count invariants (FR-FOOD-02 / FR-LIST-01/06/09)", () => {
    const baseFood = {
      category: "food" as const,
      title: "Evening Sourdough Rescue Box",
      location_id: 1,
      original_price_minor: 60000,
      sale_price_minor: 36000,
      sales_cutoff_at: futureIso(90),
      listing_status: "published" as const,
      unit_count: 4,
      food_category: "bakery" as const,
      portions_per_unit: 2,
      pickup_start_at: futureIso(30),
      pickup_end_at: futureIso(120),
      suitability_limit_at: futureIso(180),
      pickup_address: "Road 27, Dhanmondi, Dhaka",
    };

    expect(createFoodListingSchema.safeParse(baseFood).success).toBe(true);

    // FR-LIST-01: sale price equal or higher than original price rejected
    expect(
      createFoodListingSchema.safeParse({ ...baseFood, sale_price_minor: 60000 }).success
    ).toBe(false);
    expect(
      createFoodListingSchema.safeParse({ ...baseFood, sale_price_minor: 65000 }).success
    ).toBe(false);

    // FR-FOOD-02: pickup_end_at > suitability_limit_at rejected
    expect(
      createFoodListingSchema.safeParse({
        ...baseFood,
        pickup_end_at: futureIso(200),
        suitability_limit_at: futureIso(180),
      }).success
    ).toBe(false);

    // FR-FOOD-02: pickup_start_at >= pickup_end_at rejected
    expect(
      createFoodListingSchema.safeParse({
        ...baseFood,
        pickup_start_at: futureIso(130),
        pickup_end_at: futureIso(120),
      }).success
    ).toBe(false);

    // FR-LIST-06: sales_cutoff_at > pickup_end_at or in past rejected
    expect(
      createFoodListingSchema.safeParse({ ...baseFood, sales_cutoff_at: futureIso(150) }).success
    ).toBe(false);
    expect(
      createFoodListingSchema.safeParse({ ...baseFood, sales_cutoff_at: futureIso(-10) }).success
    ).toBe(false);

    // FR-LIST-09: 0 units rejected
    expect(createFoodListingSchema.safeParse({ ...baseFood, unit_count: 0 }).success).toBe(false);
  });

  it("enforces Event and Intercity Bus transfer deadlines and distinct routes (FR-BUS-01 / FR-LIST-10 / TC-64 / TC-99)", () => {
    const validBus = {
      category: "bus_ticket" as const,
      title: "Green Line AC Business Dhaka to Cox's Bazar",
      location_id: 1,
      original_price_minor: 220000,
      sale_price_minor: 165000,
      sales_cutoff_at: futureIso(180),
      operator_name: "Green Line Paribahan",
      coach_number: "GL-804",
      origin_city: "Dhaka",
      destination_city: "Cox's Bazar",
      boarding_point: "Arambagh Counter 3",
      departure_at: futureIso(360),
      coach_class: "AC Business" as const,
      seat_number: "B-4",
      transfer_deadline_at: futureIso(240),
      permitted_handover_method: "Arambagh Operator Counter Reassignment",
      canonical_reference: "GL-PNR-99281",
      evidence_storage_path: "entitlements/gl-pnr-99281.pdf",
    };

    expect(createBusTicketListingSchema.safeParse(validBus).success).toBe(true);

    // Transfer deadline after departure rejected
    expect(
      createBusTicketListingSchema.safeParse({
        ...validBus,
        transfer_deadline_at: futureIso(420),
      }).success
    ).toBe(false);

    // Same origin & destination rejected
    expect(
      createBusTicketListingSchema.safeParse({
        ...validBus,
        destination_city: "dhaka",
      }).success
    ).toBe(false);

    // Event ticket transfer_deadline_at > event_start_at rejected
    const invalidEvent = createEventTicketListingSchema.safeParse({
      category: "event_ticket",
      title: "Dhaka Indie Rock Night VIP",
      location_id: 1,
      original_price_minor: 150000,
      sale_price_minor: 110000,
      sales_cutoff_at: futureIso(120),
      issuer_name: "Dhaka Live Events",
      event_name: "Dhaka Indie Rock Night",
      venue_name: "ICCB Hall 4",
      event_start_at: futureIso(180),
      seat_or_tier: "VIP-12",
      transfer_deadline_at: futureIso(240),
      permitted_handover_method: "Organizer Portal Transfer",
      canonical_reference: "DLE-VIP-0012",
      evidence_storage_path: "entitlements/dle-vip-0012.png",
    });
    expect(invalidEvent.success).toBe(false);
  });

  it("strictly enforces Draft-Only for Train Tickets (BD Railway NID Lock), Coupons, and Vouchers (FR-LIST-03 / FR-TRANS-02/03 / TC-36..39)", () => {
    const trainDraft = {
      category: "train_ticket" as const,
      title: "Suborna Express Dhaka to Chattogram Snigdha",
      location_id: 1,
      original_price_minor: 95000,
      sale_price_minor: 75000,
      sales_cutoff_at: futureIso(300),
      listing_status: "draft",
      payload_json: { train_name: "Suborna Express", coach_class: "Snigdha" },
    };

    expect(createDraftEntitlementSchema.safeParse(trainDraft).success).toBe(true);
    expect(createListingSchema.safeParse(trainDraft).success).toBe(true);

    const trainPublished = createDraftEntitlementSchema.safeParse({
      ...trainDraft,
      listing_status: "published",
    });
    expect(trainPublished.success).toBe(false);
    if (!trainPublished.success) {
      expect(trainPublished.error.issues[0]?.message).toContain("Bangladesh Railway");
      expect(trainPublished.error.issues[0]?.message).toContain("NID");
    }

    const trainPending = createDraftEntitlementSchema.safeParse({
      ...trainDraft,
      listing_status: "pending_review",
    });
    expect(trainPending.success).toBe(false);

    for (const cat of ["coupon", "voucher"] as const) {
      expect(
        createDraftEntitlementSchema.safeParse({
          ...trainDraft,
          category: cat,
          listing_status: "draft",
        }).success
      ).toBe(true);
      expect(
        createDraftEntitlementSchema.safeParse({
          ...trainDraft,
          category: cat,
          listing_status: "published",
        }).success
      ).toBe(false);
    }
  });

  it("normalizes canonical issuer + ticket/PNR references deterministically into SHA-256 hashes (FR-EVENT-03 / FR-BUS-02)", () => {
    const a = normalizeCanonicalRef("Green Line Paribahan", "GL-884-21");
    const b = normalizeCanonicalRef("  green   line paribahan ", "gl 884_21");
    const c = normalizeCanonicalRef("Hanif Enterprise", "GL-884-21");

    expect(a.issuerSlug).toBe("green-line-paribahan");
    expect(a.canonicalRefHash).toMatch(/^[a-f0-9]{64}$/);
    expect(a.canonicalRefHash).toBe(b.canonicalRefHash);
    expect(a.canonicalRefHash).not.toBe(c.canonicalRefHash);
    expect(() => normalizeCanonicalRef("X", "AB")).toThrow();
  });

  it("enforces file upload MIME and size limits per bucket (FR-SELLER-03 / TC-112)", () => {
    expect(validateUploadFile("image/jpeg", 2 * 1024 * 1024, "public-media").valid).toBe(true);
    expect(validateUploadFile("application/pdf", 1024, "public-media").valid).toBe(false);
    expect(validateUploadFile("image/png", 6 * 1024 * 1024, "public-media").valid).toBe(false);

    expect(validateUploadFile("application/pdf", 8 * 1024 * 1024, "private-evidence").valid).toBe(
      true
    );
    expect(validateUploadFile("text/html", 512, "private-evidence").valid).toBe(false);
    expect(
      validateUploadFile("application/x-msdownload", 1024, "private-evidence").valid
    ).toBe(false);
    expect(
      validateUploadFile("application/pdf", 11 * 1024 * 1024, "private-evidence").valid
    ).toBe(false);
  });

  it("validates eligibility decisions, reviews, reports, simulator, and config schemas (NFR-SEC-04)", () => {
    expect(
      eligibilityDecisionSchema.safeParse({
        decision: "approved",
        issuer_source: "Green Line Counter Policy",
        observed_status: "Transferable before departure",
        permitted_handover_method: "",
        reason: "Verified",
      }).success
    ).toBe(false);

    expect(
      eligibilityDecisionSchema.safeParse({
        decision: "approved",
        issuer_source: "Green Line Counter Policy",
        observed_status: "Transferable",
        permitted_handover_method: "Arambagh Counter",
        reason: "Verified",
        checklist_passed: false,
      }).success
    ).toBe(false);

    expect(
      eligibilityDecisionSchema.safeParse({
        decision: "rejected",
        issuer_source: "Issuer Policy",
        observed_status: "Prohibited transfer",
        reason: "Ticket is marked non-transferable by issuer.",
      }).success
    ).toBe(true);

    expect(reviewOrderSchema.safeParse({ rating: 0 }).success).toBe(false);
    expect(reviewOrderSchema.safeParse({ rating: 6 }).success).toBe(false);
    expect(reviewOrderSchema.safeParse({ rating: 5, review_text: "Fresh meal!" }).success).toBe(
      true
    );

    expect(reportSchema.safeParse({ report_reason: "Suspicious" }).success).toBe(false);
    expect(reportSchema.safeParse({ listing_id: 4, report_reason: "Suspicious ticket" }).success).toBe(
      true
    );

    expect(
      simulatorPaymentSchema.safeParse({ order_id: 1, scenario: "late_success_refund_review" })
        .success
    ).toBe(true);
    expect(
      simulatorPaymentSchema.safeParse({ order_id: 1, scenario: "unknown_mode" }).success
    ).toBe(false);

    expect(
      adminDemoStudioSchema.safeParse({ action: "update_config", default_hold_minutes: 0 }).success
    ).toBe(false);
    expect(
      adminDemoStudioSchema.safeParse({ action: "update_config", default_hold_minutes: 5 }).success
    ).toBe(true);
  });
});

describe("CSRF Protection, Password Hashing & Role Guards (lib/csrf.ts & lib/auth.ts)", () => {
  it("generates high-entropy CSRF tokens and validates requests strictly (NFR-SEC-07 / TC-103)", () => {
    const tokenA = generateCsrfToken();
    const tokenB = generateCsrfToken();
    expect(tokenA).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenA).not.toBe(tokenB);

    expect(verifyCsrfToken(tokenA, tokenA)).toBe(true);
    expect(verifyCsrfToken(tokenA, tokenB)).toBe(false);
    expect(verifyCsrfToken(tokenA, null)).toBe(false);
    expect(verifyCsrfToken(tokenA, "")).toBe(false);
    expect(verifyCsrfToken("short", "short")).toBe(false);

    const validReq = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { [CSRF_HEADER_NAME]: tokenA },
    });
    expect(validateCsrfRequest(validReq, tokenA)).toBeNull();

    const missingReq = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
    });
    const missingRes = validateCsrfRequest(missingReq, tokenA);
    expect(missingRes?.status).toBe(403);

    const wrongReq = new NextRequest("http://localhost:3000/api/orders/reserve", {
      method: "POST",
      headers: { [CSRF_HEADER_NAME]: tokenB },
    });
    const wrongRes = validateCsrfRequest(wrongReq, tokenA);
    expect(wrongRes?.status).toBe(403);
  });

  it("hashes identical passwords with unique salted bcrypt hashes and hashes session tokens with SHA-256 (NFR-SEC-01 / TC-42)", async () => {
    const hash1 = await hashPassword("Demo@1234");
    const hash2 = await hashPassword("Demo@1234");
    expect(hash1).not.toBe(hash2);
    expect(hash1).toMatch(/^\$2[aby]\$10\$/);
    expect(await verifyPassword("Demo@1234", hash1)).toBe(true);
    expect(await verifyPassword("Wrong@1234", hash1)).toBe(false);

    const raw = "a".repeat(64);
    const digest = hashSessionToken(raw);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toBe(raw);
  });

  it("enforces category-specific seller permissions (FR-FOOD-01 / FR-USER-02 / TC-06)", () => {
    const plainBuyer = makeUser();
    expect(isApprovedSeller(plainBuyer)).toBe(false);
    expect(canUserSellCategory(plainBuyer, "food")).toBe(false);
    expect(canUserSellCategory(plainBuyer, "event_ticket")).toBe(false);

    const individualReseller = makeUser({ can_sell_individual: true });
    expect(isApprovedSeller(individualReseller)).toBe(true);
    expect(canUserSellCategory(individualReseller, "food")).toBe(false);
    expect(canUserSellCategory(individualReseller, "event_ticket")).toBe(true);
    expect(canUserSellCategory(individualReseller, "bus_ticket")).toBe(true);

    const foodBusiness = makeUser({
      role: "seller",
      seller_profile: {
        id: 1,
        user_id: 1,
        seller_type: "food_business",
        business_name: "Dhaka Bakery",
        verification_document_path: "kyc/bakery.pdf",
        verification_status: "approved",
        verified_by: 99,
        verified_at: new Date().toISOString(),
        rejection_reason: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    });
    expect(canUserSellCategory(foodBusiness, "food")).toBe(true);

    const pendingFood = makeUser({
      seller_profile: {
        ...foodBusiness.seller_profile!,
        verification_status: "pending",
      },
    });
    expect(canUserSellCategory(pendingFood, "food")).toBe(false);
  });
});

describe("Payment Settlement State Machine (SRS FR-PAY-01..08, D2, D3 / TC-23..26, TC-58..60, TC-120)", () => {
  const holdExp = Date.parse("2026-12-27T15:10:00.000Z");

  it("applies Timely Verified Success atomically strictly before hold_expires_at (FR-PAY-01)", () => {
    const res = evaluatePaymentTransition({
      orderStatus: "held",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp - 1000,
      outcome: "succeeded",
      allUnitsHeldAndEligible: true,
      isReplay: false,
    });
    expect(res.nextOrderStatus).toBe("confirmed");
    expect(res.disposition).toBe("applied");
    expect(res.shouldConfirmUnitsSold).toBe(true);
    expect(res.shouldReleaseUnits).toBe(false);
    expect(res.shouldCreateRefundReview).toBe(false);
  });

  it("terminally closes Held order and releases units on Verified Decline (D2 / FR-PAY-02 / FR-ORDER-09)", () => {
    const res = evaluatePaymentTransition({
      orderStatus: "held",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp - 60_000,
      outcome: "failed",
      allUnitsHeldAndEligible: true,
      isReplay: false,
    });
    expect(res.nextOrderStatus).toBe("declined");
    expect(res.attemptStatus).toBe("failed");
    expect(res.disposition).toBe("rejected");
    expect(res.shouldConfirmUnitsSold).toBe(false);
    expect(res.shouldReleaseUnits).toBe(true);
    expect(res.shouldCreateRefundReview).toBe(false);

    // Late decline cannot overwrite an already Confirmed order (TC-24)
    const lateDecline = evaluatePaymentTransition({
      orderStatus: "confirmed",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp + 30_000,
      outcome: "failed",
      allUnitsHeldAndEligible: false,
      isReplay: false,
    });
    expect(lateDecline.nextOrderStatus).toBe("confirmed");
    expect(lateDecline.shouldReleaseUnits).toBe(false);
  });

  it("closes Held order as Expired and releases units on Hold Expiry (FR-ORDER-03 / FR-ORDER-13)", () => {
    const res = evaluatePaymentTransition({
      orderStatus: "held",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp + 1000,
      outcome: "expired",
      allUnitsHeldAndEligible: true,
      isReplay: false,
    });
    expect(res.nextOrderStatus).toBe("expired");
    expect(res.attemptStatus).toBe("expired");
    expect(res.shouldReleaseUnits).toBe(true);
    expect(res.shouldCreateRefundReview).toBe(false);
  });

  it("handles Webhook Replay idempotently without mutating order or stock (FR-PAY-04 / TC-26)", () => {
    const res = evaluatePaymentTransition({
      orderStatus: "confirmed",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp + 5000,
      outcome: "succeeded",
      allUnitsHeldAndEligible: false,
      isReplay: true,
      previousDisposition: "applied",
    });
    expect(res.nextOrderStatus).toBe("confirmed");
    expect(res.disposition).toBe("ignored_replay");
    expect(res.shouldConfirmUnitsSold).toBe(false);
    expect(res.shouldReleaseUnits).toBe(false);
    expect(res.shouldCreateRefundReview).toBe(false);
  });

  it("routes Late (at/after expiry) and Excess verified successes to Refund Review with ZERO restock (D3 / FR-PAY-08 / TC-59)", () => {
    // Exact expiry boundary (now === holdExpiresAt) is NOT strictly before expiry
    const exactBoundary = evaluatePaymentTransition({
      orderStatus: "held",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp,
      outcome: "succeeded",
      allUnitsHeldAndEligible: true,
      isReplay: false,
    });
    expect(exactBoundary.nextOrderStatus).toBe("expired");
    expect(exactBoundary.disposition).toBe("refund_review");
    expect(exactBoundary.shouldConfirmUnitsSold).toBe(false);
    expect(exactBoundary.shouldCreateRefundReview).toBe(true);
    expect(exactBoundary.shouldReleaseUnits).toBe(true);

    // Late verified success on already Declined order
    const afterDecline = evaluatePaymentTransition({
      orderStatus: "declined",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp + 10_000,
      outcome: "succeeded",
      allUnitsHeldAndEligible: false,
      isReplay: false,
    });
    expect(afterDecline.nextOrderStatus).toBe("declined");
    expect(afterDecline.disposition).toBe("refund_review");
    expect(afterDecline.shouldCreateRefundReview).toBe(true);
    expect(afterDecline.shouldReleaseUnits).toBe(false);

    // Distinct excess verified success on already Confirmed order -> zero restock, status stays confirmed
    const excessPaid = evaluatePaymentTransition({
      orderStatus: "confirmed",
      holdExpiresAtMs: holdExp,
      nowMs: holdExp - 10_000,
      outcome: "succeeded",
      allUnitsHeldAndEligible: false,
      isReplay: false,
    });
    expect(excessPaid.nextOrderStatus).toBe("confirmed");
    expect(excessPaid.disposition).toBe("refund_review");
    expect(excessPaid.shouldConfirmUnitsSold).toBe(false);
    expect(excessPaid.shouldReleaseUnits).toBe(false);
    expect(excessPaid.shouldCreateRefundReview).toBe(true);
  });
});
