import crypto from "crypto";
import { z } from "zod";
import { MAX_UPLOAD_BYTES } from "./upload-limits";

export const ALLOWED_PUBLIC_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export const ALLOWED_PRIVATE_EVIDENCE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export function validateUploadFile(
  mimeType: string,
  sizeBytes: number,
  bucket: "public-media" | "private-evidence"
): { valid: boolean; error?: string } {
  const normalizedMime = mimeType.toLowerCase().trim();
  if (bucket === "public-media") {
    if (!ALLOWED_PUBLIC_IMAGE_MIMES.has(normalizedMime)) {
      return {
        valid: false,
        error: "Unsupported image type. Allowed: JPEG, PNG, WebP, AVIF.",
      };
    }
    if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
      return { valid: false, error: "Image must be 4 MB or smaller and not empty." };
    }
    return { valid: true };
  }

  if (!ALLOWED_PRIVATE_EVIDENCE_MIMES.has(normalizedMime)) {
    return {
      valid: false,
      error: "Unsupported evidence file type. Allowed: JPEG, PNG, WebP, PDF (FR-SELLER-03).",
    };
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    return { valid: false, error: "Document must be 4 MB or smaller and not empty (FR-SELLER-03)." };
  }
  return { valid: true };
}

/**
 * Normalizes issuer slug and private opaque ticket/PNR reference and returns a SHA-256 hex digest.
 * Used for canonical duplicate blocking (FR-EVENT-03 / FR-BUS-02 / uq_canonical_ref_active_or_sold).
 */
export function normalizeCanonicalRef(
  issuerNameOrSlug: string,
  rawReference: string
): { issuerSlug: string; canonicalRefHash: string } {
  const issuerSlug = issuerNameOrSlug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const canonicalRef = rawReference
    .toUpperCase()
    .trim()
    .replace(/[\s\-_]+/g, "");

  if (!issuerSlug || issuerSlug.length < 2) {
    throw new Error("Issuer slug must contain at least 2 alphanumeric characters.");
  }
  if (!canonicalRef || canonicalRef.length < 3) {
    throw new Error("Canonical ticket or PNR reference must contain at least 3 alphanumeric characters.");
  }

  const canonicalRefHash = crypto
    .createHash("sha256")
    .update(`${issuerSlug}:${canonicalRef}`, "utf8")
    .digest("hex");

  return { issuerSlug, canonicalRefHash };
}

const isoDateString = z
  .string()
  .min(10, "Valid ISO timestamp required")
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date/time format");

export const safeMediaUrlSchema = z
  .string()
  .trim()
  .max(600)
  .refine(
    (v) =>
      v === "" ||
      (v.startsWith("/") && !v.startsWith("//")) ||
      /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i.test(v),
    "Image must be one uploaded to LastCall."
  )
  .optional()
  .nullable();

export const safeEvidencePathSchema = z
  .string()
  .trim()
  .min(3, "Private evidence upload or reference required")
  .max(500)
  .refine(
    (v) =>
      !v.includes("..") &&
      !v.includes("\\") &&
      !v.includes("\0") &&
      !v.startsWith("/") &&
      /^(entitlements|evidence|demo|seed)\/[a-zA-Z0-9._/-]+$/.test(v),
    "Invalid private evidence storage path."
  );

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Valid email address required")
      .max(180),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\-\s]{8,20}$/, "Phone must be a valid Bangladesh or international number")
      .optional()
      .nullable()
      .or(z.literal("")),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password too long"),
    location_id: z.coerce.number().int().positive().optional().nullable(),
    terms_accepted: z.literal(true, {
      errorMap: () => ({ message: "You must accept the LastCall Terms & Compliance Notice." }),
    }),
    // Explicitly detect and reject public privilege-escalation attempts (FR-USER-01)
    role: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role && data.role !== "buyer") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["role"],
        message: "Public registration cannot grant commercial seller or administrator privileges (FR-USER-01).",
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email address required"),
  password: z.string().min(1, "Password is required").max(128),
});

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\-\s]{8,20}$/, "Invalid phone number")
    .optional()
    .nullable()
    .or(z.literal("")),
  location_id: z.coerce.number().int().positive().optional().nullable(),
  can_sell_individual: z.boolean().optional(),
});

export const sellerApplySchema = z.object({
  seller_type: z.enum([
    "food_business",
    "event_organizer",
    "bus_operator",
    "individual_ticket_seller",
  ]),
  business_name: z.string().trim().min(2, "Business or display name required").max(140),
});

export const createEventSchema = z
  .object({
    event_name: z.string().trim().min(2).max(180),
    description: z.string().trim().max(2000).optional().nullable(),
    venue_name: z.string().trim().min(2).max(180),
    location_id: z.coerce.number().int().positive(),
    event_start_at: isoDateString,
  })
  .refine((data) => new Date(data.event_start_at).getTime() > Date.now(), {
    message: "Event start time must be in the future.",
    path: ["event_start_at"],
  });

export const discountRuleSchema = z.object({
  threshold_minutes: z.coerce.number().int().positive().max(10080),
  discount_percent: z.coerce.number().min(0).max(99.99),
});

export const createFoodListingSchema = z
  .object({
    category: z.literal("food"),
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().max(2500).optional().nullable(),
    location_id: z.coerce.number().int().positive(),
    image_url: safeMediaUrlSchema,
    original_price_minor: z.coerce.number().int().positive(),
    sale_price_minor: z.coerce.number().int().positive(),
    sales_cutoff_at: isoDateString,
    listing_status: z.enum(["draft", "published"]).default("published"),
    unit_count: z.coerce.number().int().min(1).max(20).default(1),
    food_category: z.enum(["meal", "bakery", "beverage", "snack", "other"]).default("meal"),
    portions_per_unit: z.coerce.number().int().min(1).max(50).default(1),
    pickup_start_at: isoDateString.optional(),
    pickup_end_at: isoDateString,
    suitability_limit_at: isoDateString,
    pickup_address: z.string().trim().min(3).max(300),
    dietary_tags: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
    discount_rules: z.array(discountRuleSchema).max(6).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (data.sale_price_minor >= data.original_price_minor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sale_price_minor"],
        message: "Sale price must be strictly lower than original price (FR-LIST-01).",
      });
    }
    const end = new Date(data.pickup_end_at).getTime();
    const suit = new Date(data.suitability_limit_at).getTime();
    const cutoff = new Date(data.sales_cutoff_at).getTime();

    if (end <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pickup_end_at"],
        message: "Pickup deadline must be in the future (FR-FOOD-02).",
      });
    }
    if (data.pickup_start_at) {
      const start = new Date(data.pickup_start_at).getTime();
      if (start >= end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pickup_end_at"],
          message: "Pickup deadline must be strictly after pickup start (FR-FOOD-02).",
        });
      }
    }
    if (end > suit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["suitability_limit_at"],
        message: "Pickup end cannot exceed food suitability limit (FR-FOOD-02).",
      });
    }
    if (cutoff > end) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sales_cutoff_at"],
        message: "Sales cutoff cannot exceed pickup end / fulfilment deadline (FR-LIST-06).",
      });
    }
    if (data.listing_status === "published" && cutoff <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sales_cutoff_at"],
        message: "Sales cutoff must be in the future for published listings (FR-LIST-06).",
      });
    }
  });

export const createEventTicketListingSchema = z
  .object({
    category: z.literal("event_ticket"),
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().max(2500).optional().nullable(),
    location_id: z.coerce.number().int().positive(),
    image_url: safeMediaUrlSchema,
    original_price_minor: z.coerce.number().int().positive(),
    sale_price_minor: z.coerce.number().int().positive(),
    sales_cutoff_at: isoDateString,
    event_id: z.coerce.number().int().positive().optional().nullable(),
    issuer_name: z.string().trim().min(2).max(140),
    event_name: z.string().trim().min(2).max(180),
    venue_name: z.string().trim().min(2).max(180),
    event_start_at: isoDateString,
    seat_or_tier: z.string().trim().min(1).max(100),
    transfer_deadline_at: isoDateString,
    permitted_handover_method: z.string().trim().min(2).max(160),
    canonical_reference: z.string().trim().min(3, "Ticket reference / serial code required").max(160),
    evidence_type: z.string().trim().min(2).max(80).default("ticket_purchase_receipt"),
    evidence_storage_path: safeEvidencePathSchema,
    evidence_summary_note: z.string().trim().max(600).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.sale_price_minor >= data.original_price_minor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sale_price_minor"],
        message: "Sale price must be strictly lower than original price (FR-LIST-01).",
      });
    }
    const eventStart = new Date(data.event_start_at).getTime();
    const transferDeadline = new Date(data.transfer_deadline_at).getTime();
    const cutoff = new Date(data.sales_cutoff_at).getTime();

    if (transferDeadline > eventStart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["transfer_deadline_at"],
        message: "Transfer deadline cannot exceed event start time (FR-LIST-10).",
      });
    }
    if (cutoff > transferDeadline) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sales_cutoff_at"],
        message: "Sales cutoff cannot exceed transfer deadline (FR-LIST-06).",
      });
    }
    if (cutoff <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sales_cutoff_at"],
        message: "Sales cutoff must be in the future (FR-LIST-06).",
      });
    }
  });

export const createBusTicketListingSchema = z
  .object({
    category: z.literal("bus_ticket"),
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().max(2500).optional().nullable(),
    location_id: z.coerce.number().int().positive(),
    image_url: safeMediaUrlSchema,
    original_price_minor: z.coerce.number().int().positive(),
    sale_price_minor: z.coerce.number().int().positive(),
    sales_cutoff_at: isoDateString,
    operator_name: z.string().trim().min(2).max(140),
    coach_number: z.string().trim().min(1).max(60),
    origin_city: z.string().trim().min(2).max(100),
    destination_city: z.string().trim().min(2).max(100),
    boarding_point: z.string().trim().min(2).max(180),
    departure_at: isoDateString,
    coach_class: z.enum(["AC Business", "AC Sleeper", "AC Economy", "Non-AC Chair"]),
    seat_number: z.string().trim().min(1).max(30),
    transfer_deadline_at: isoDateString,
    permitted_handover_method: z.string().trim().min(2).max(160),
    canonical_reference: z.string().trim().min(3, "Operator PNR / booking reference required").max(160),
    evidence_type: z.string().trim().min(2).max(80).default("bus_pnr_booking_proof"),
    evidence_storage_path: safeEvidencePathSchema,
    evidence_summary_note: z.string().trim().max(600).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.sale_price_minor >= data.original_price_minor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sale_price_minor"],
        message: "Sale price must be strictly lower than original price (FR-LIST-01).",
      });
    }
    if (data.origin_city.toLowerCase() === data.destination_city.toLowerCase()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destination_city"],
        message: "Origin city and destination city must be different.",
      });
    }
    const departure = new Date(data.departure_at).getTime();
    const transferDeadline = new Date(data.transfer_deadline_at).getTime();
    const cutoff = new Date(data.sales_cutoff_at).getTime();

    if (transferDeadline > departure) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["transfer_deadline_at"],
        message: "Transfer deadline cannot exceed bus departure time (FR-LIST-10).",
      });
    }
    if (cutoff > transferDeadline) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sales_cutoff_at"],
        message: "Sales cutoff cannot exceed transfer deadline (FR-LIST-06).",
      });
    }
    if (cutoff <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sales_cutoff_at"],
        message: "Sales cutoff must be in the future (FR-LIST-06).",
      });
    }
  });

export const createDraftEntitlementSchema = z
  .object({
    category: z.enum(["train_ticket", "coupon", "voucher"]),
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().max(2500).optional().nullable(),
    location_id: z.coerce.number().int().positive(),
    original_price_minor: z.coerce.number().int().positive(),
    sale_price_minor: z.coerce.number().int().positive(),
    sales_cutoff_at: isoDateString,
    listing_status: z.string().optional().default("draft"),
    payload_json: z.record(z.unknown()).default({}),
    compliance_note: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.sale_price_minor >= data.original_price_minor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sale_price_minor"],
        message: "Sale price must be strictly lower than original price (FR-LIST-01).",
      });
    }
    if (data.listing_status !== "draft") {
      const msg =
        data.category === "train_ticket"
          ? "Train tickets are strictly Draft-Only in LastCall v0.2 due to Bangladesh Railway mandatory NID passenger verification (FR-LIST-03 / FR-TRANS-03)."
          : `${data.category} listings are strictly Draft-Only and cannot be submitted for review or published live (FR-LIST-03).`;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["listing_status"],
        message: msg,
      });
    }
  });

export const createListingSchema = z.union([
  createFoodListingSchema,
  createEventTicketListingSchema,
  createBusTicketListingSchema,
  createDraftEntitlementSchema,
]);

/** Picks the schema by category first; a plain union reports only "Invalid input" on failure. */
export function parseCreateListing(raw: unknown): z.infer<typeof createListingSchema> {
  const { category } = z
    .object({
      category: z.enum(
        ["food", "event_ticket", "bus_ticket", "train_ticket", "coupon", "voucher"],
        { errorMap: () => ({ message: "Choose a listing category." }) }
      ),
    })
    .parse(raw);
  switch (category) {
    case "food":
      return createFoodListingSchema.parse(raw);
    case "event_ticket":
      return createEventTicketListingSchema.parse(raw);
    case "bus_ticket":
      return createBusTicketListingSchema.parse(raw);
    default:
      return createDraftEntitlementSchema.parse(raw);
  }
}

export const updateListingSchema = z
  .object({
    title: z.string().trim().min(3).max(180).optional(),
    description: z.string().trim().max(2500).nullable().optional(),
    listing_status: z.enum(["draft", "published", "withdrawn"]).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Nothing to update.",
  });

export const reserveOrderSchema = z.object({
  listing_id: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});

export const fulfilOrderSchema = z.object({
  handover_code: z.string().trim().max(20).optional(),
  fulfilment_method: z.string().trim().min(2).max(160).optional(),
  fulfilment_note: z.string().trim().max(600).optional().nullable(),
});

export const reviewOrderSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  review_text: z.string().trim().max(1500).optional().nullable(),
  review_image_url: safeMediaUrlSchema,
});

export const simulatorPaymentSchema = z.object({
  order_id: z.coerce.number().int().positive(),
  scenario: z.enum([
    "timely_success",
    "verified_decline",
    "hold_expiry",
    "webhook_replay",
    "late_success_refund_review",
  ]),
  idempotency_key: z.string().trim().min(6).max(120).optional(),
});

export const sslcommerzInitSchema = z.object({
  order_id: z.coerce.number().int().positive(),
  idempotency_key: z.string().trim().min(6).max(120).optional(),
  channel: z
    .enum(["bkash", "nagad", "rocket", "visa_mastercard", "any"])
    .optional()
    .default("any"),
});

export const reportSchema = z
  .object({
    reported_user_id: z.coerce.number().int().positive().optional().nullable(),
    listing_id: z.coerce.number().int().positive().optional().nullable(),
    post_id: z.coerce.number().int().positive().optional().nullable(),
    report_reason: z.string().trim().min(3, "Please provide a clear report reason").max(1500),
  })
  .refine(
    (d) => Boolean(d.reported_user_id || d.listing_id || d.post_id),
    "At least one report target (listing, post, or user) is required."
  );

export const eligibilityDecisionSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    issuer_source: z.string().trim().min(2).max(180),
    observed_status: z.string().trim().min(2).max(180),
    permitted_handover_method: z.string().trim().max(180).optional().nullable(),
    eligibility_expires_at: isoDateString.optional().nullable(),
    reason: z.string().trim().min(3, "Mandatory decision reason required (FR-VERIFY-03)").max(1500),
    checklist_passed: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "approved" && (!data.permitted_handover_method || data.permitted_handover_method.trim().length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["permitted_handover_method"],
        message: "Approved entitlements must specify the permitted handover method (FR-VERIFY-03).",
      });
    }
    if (data.decision === "approved" && data.checklist_passed === false) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checklist_passed"],
        message: "Cannot approve entitlement when eligibility checklist checks fail (FR-VERIFY-01).",
      });
    }
  });

export const communityPostSchema = z.object({
  topic: z.enum(["food", "events", "bus", "general", "feedback"]).default("general"),
  title: z.string().trim().min(3).max(180),
  content: z.string().trim().min(3).max(5000),
  image_url: safeMediaUrlSchema,
});

export const communityCommentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  parent_id: z.coerce.number().int().positive().optional().nullable(),
  image_url: safeMediaUrlSchema,
});

export const preferencesSchema = z.object({
  preferred_category: z
    .enum(["food", "event_ticket", "bus_ticket", "meal", "bakery", "beverage", "snack", "other"])
    .optional()
    .nullable(),
  preferred_city: z.string().trim().max(100).optional().nullable(),
  preferred_area: z.string().trim().max(100).optional().nullable(),
});

export const adminReportDecisionSchema = z.object({
  action: z.enum(["dismiss", "uphold_withdraw", "remove_post", "suspend_user"]),
  resolution_note: z.string().trim().min(3).max(1500),
});

export const adminRefundResolveSchema = z.object({
  review_status: z.enum(["approved", "rejected", "resolved"]),
  resolution_note: z.string().trim().min(3).max(1500),
});

export const adminExceptionResolveSchema = z.object({
  case_status: z.enum(["resolved_allow_fulfilment", "resolved_cancelled"]),
  resolution_note: z.string().trim().min(3).max(1500),
});

export const adminUserUpdateSchema = z.object({
  user_id: z.coerce.number().int().positive(),
  account_status: z.enum(["active", "suspended", "blocked"]),
  reason: z.string().trim().max(500).optional(),
});

export const adminSellerDecisionSchema = z.object({
  profile_id: z.coerce.number().int().positive(),
  action: z.enum(["approve", "reject", "suspend"]),
  rejection_reason: z.string().trim().max(1000).optional().nullable(),
});

export const adminDemoStudioSchema = z.object({
  action: z.enum([
    "update_config",
    "run_sweep",
    "seed_demo",
    "create_demo_data",
    "clear_demo_data",
  ]),
  default_hold_minutes: z.coerce.number().int().min(1).max(60).optional(),
});
