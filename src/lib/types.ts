// Shared Domain Types & API Contracts for LastCall Marketplace (SRS v0.2)

export type UserRole = "buyer" | "seller" | "admin";
export type AccountStatus = "active" | "suspended" | "blocked";
export type SellerType =
  | "food_business"
  | "event_organizer"
  | "bus_operator"
  | "individual_ticket_seller";
export type VerificationStatus = "pending" | "approved" | "rejected";

export type ListingCategory =
  | "food"
  | "event_ticket"
  | "bus_ticket"
  | "train_ticket"
  | "coupon"
  | "voucher";

export type LiveListingCategory = "food" | "event_ticket" | "bus_ticket";

export type ListingStatus =
  | "draft"
  | "pending_review"
  | "rejected"
  | "published"
  | "expired"
  | "withdrawn";

export type UnitStatus = "available" | "held" | "sold" | "unavailable";

export type OrderStatus =
  | "held"
  | "confirmed"
  | "fulfilled"
  | "missed"
  | "declined"
  | "expired"
  | "voided"
  | "cancelled";

export type PaymentProvider = "sslcommerz_sandbox" | "simulator";
export type PaymentAttemptStatus = "pending" | "succeeded" | "failed" | "expired";
export type ApplicationDisposition =
  | "pending"
  | "applied"
  | "refund_review"
  | "ignored_replay"
  | "rejected";

export type SimulatorScenario =
  | "timely_success"
  | "verified_decline"
  | "hold_expiry"
  | "webhook_replay"
  | "late_success_refund_review";

export type RefundReviewStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "resolved";

export type ExceptionCaseStatus =
  | "open_blocking"
  | "resolved_allow_fulfilment"
  | "resolved_cancelled";

export type ReportStatus =
  | "open"
  | "reviewing"
  | "resolved_upheld"
  | "dismissed";

export type CommunityTopic = "food" | "events" | "bus" | "general" | "feedback";
export type FoodCategory = "meal" | "bakery" | "beverage" | "snack" | "other";
export type CoachClass =
  | "AC Business"
  | "AC Sleeper"
  | "AC Economy"
  | "Non-AC Chair";

export interface Location {
  id: number;
  city: string;
  area: string;
  address_line: string | null;
  created_at?: string;
}

export interface SellerProfile {
  id: number;
  user_id: number;
  seller_type: SellerType;
  business_name: string | null;
  verification_document_path: string | null;
  verification_status: VerificationStatus;
  verified_by: number | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  profile_picture_url: string | null;
  role: UserRole;
  can_sell_individual: boolean;
  location_id: number | null;
  location?: Location | null;
  terms_accepted: boolean;
  terms_version: string | null;
  terms_accepted_at: string | null;
  account_status: AccountStatus;
  created_at: string;
  updated_at?: string;
  seller_profile?: SellerProfile | null;
}

export interface Session {
  id: number;
  user_id: number;
  csrf_token: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  absolute_expires_at: string;
  revoked_at: string | null;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: User | null;
  csrfToken: string | null;
  unreadNotifications: number;
  serverNow: string;
}

export interface DiscountRule {
  id?: number;
  listing_id?: number;
  threshold_minutes: number;
  discount_percent: number;
}

export interface ActivePriceResult {
  effective_price_minor: number;
  discount_percent: number;
  savings_minor: number;
  active_rule: DiscountRule | null;
  tier_index: number; // 0 = base price, 1+ = active time-decay tier
}

export interface FoodOfferDetails {
  listing_id: number;
  food_category: FoodCategory;
  portions_per_unit: number;
  pickup_start_at: string;
  pickup_end_at: string;
  suitability_limit_at: string;
  pickup_address: string;
  dietary_tags: string[];
}

export interface EventTicketDetails {
  sale_unit_id: number;
  event_id: number | null;
  issuer_name: string;
  event_name: string;
  venue_name: string;
  event_start_at: string;
  seat_or_tier: string;
  transfer_deadline_at: string;
  permitted_handover_method: string;
  // ticket_code_private is strictly omitted from public responses (NFR-PRIV-01)
}

export interface BusTicketDetails {
  sale_unit_id: number;
  operator_name: string;
  coach_number: string;
  origin_city: string;
  destination_city: string;
  boarding_point: string;
  departure_at: string;
  coach_class: CoachClass;
  seat_number: string;
  transfer_deadline_at: string;
  permitted_handover_method: string;
  // booking_pnr_private is strictly omitted from public responses (NFR-PRIV-01)
}

export interface DraftEntitlementDetails {
  listing_id: number;
  entitlement_kind: "train_ticket" | "coupon" | "voucher";
  payload_json: Record<string, unknown>;
  compliance_note: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SaleUnit {
  id: number;
  listing_id: number;
  unit_label: string;
  unit_status: UnitStatus;
  fulfilment_deadline_at: string;
  eligibility_expires_at: string | null;
  issuer_slug?: string | null;
  // canonical_ref_hash is NEVER exposed publicly (NFR-PRIV-01)
  current_owner_id: number | null;
  active_hold_order_id: number | null;
  sold_order_id: number | null;
}

export interface EventRecord {
  id: number;
  organizer_id: number;
  organizer_name?: string;
  location_id: number;
  city?: string;
  area?: string;
  event_name: string;
  description: string | null;
  venue_name: string;
  event_start_at: string;
  event_status: "upcoming" | "cancelled" | "completed";
  created_at: string;
}

export interface EligibilityDecisionSummary {
  id: number;
  decision: "approved" | "rejected";
  issuer_source: string;
  observed_status: string;
  permitted_handover_method: string | null;
  eligibility_expires_at: string | null;
  /** Seller and admins only. */
  reason?: string;
  decided_at: string;
  reviewer_name?: string;
}

export interface Listing {
  id: number;
  seller_id: number;
  seller_display_name: string;
  seller_type: SellerType;
  /** True only for a commercial seller whose KYC an admin approved. */
  seller_verified?: boolean;
  seller_rating?: number;
  seller_review_count?: number;
  seller_follower_count?: number;
  is_following_seller?: boolean;
  location_id: number;
  city: string;
  area: string;
  address_line: string | null;
  category: ListingCategory;
  title: string;
  description: string | null;
  image_url: string | null;
  original_price_minor: number;
  sale_price_minor: number;
  effective_price_minor: number;
  discount_percent: number;
  currency: string;
  sales_cutoff_at: string;
  listing_status: ListingStatus;
  is_demo: boolean;
  created_at: string;
  updated_at?: string;
  available_units: number;
  total_units: number;
  earliest_fulfilment_deadline_at: string | null;
  expiring_soon?: boolean;
  discount_rules?: DiscountRule[];
  active_rule?: DiscountRule | null;
  food_details?: FoodOfferDetails | null;
  event_details?: EventTicketDetails | null;
  bus_details?: BusTicketDetails | null;
  draft_details?: DraftEntitlementDetails | null;
  sale_units?: SaleUnit[];
  latest_eligibility?: EligibilityDecisionSummary | null;
  reviews?: Review[];
  recommendation_tier?: number;
  recommendation_reason?: string;
}

export interface OrderEvent {
  id: number;
  order_id: number;
  actor_id: number | null;
  actor_name?: string | null;
  actor_type: "buyer" | "seller" | "admin" | "system" | "payment_provider";
  from_status: string | null;
  to_status: string;
  event_type: string;
  note: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface PaymentAttempt {
  id: number;
  order_id: number;
  provider: PaymentProvider;
  idempotency_key: string;
  transaction_reference: string | null;
  amount_minor: number;
  currency: string;
  attempt_status: PaymentAttemptStatus;
  application_disposition: ApplicationDisposition;
  card_type: string | null;
  gateway_payload?: Record<string, unknown> | null;
  verified_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface RefundReview {
  id: number;
  order_id: number;
  payment_attempt_id: number;
  amount_minor: number;
  currency: string;
  reason: string;
  review_status: RefundReviewStatus;
  reviewer_id: number | null;
  reviewer_name?: string | null;
  resolution_note: string | null;
  created_at: string;
  updated_at?: string;
  buyer_name?: string;
  listing_title?: string;
  order_status?: OrderStatus;
}

export interface ExceptionCase {
  id: number;
  order_id: number;
  report_id: number | null;
  opened_by: number;
  opened_by_name?: string;
  case_status: ExceptionCaseStatus;
  reason: string;
  resolution_note: string | null;
  resolved_by: number | null;
  resolved_by_name?: string | null;
  created_at: string;
  resolved_at: string | null;
  order_status?: OrderStatus;
  listing_title?: string;
  buyer_name?: string;
}

export interface OwnershipHistoryEntry {
  id: number;
  sale_unit_id: number;
  from_user_id: number | null;
  from_user_name: string | null;
  to_user_id: number;
  to_user_name: string;
  order_id: number | null;
  transfer_method: string | null;
  transferred_at: string;
}

export interface Order {
  id: number;
  buyer_id: number;
  buyer_name?: string;
  buyer_email?: string;
  listing_id: number;
  listing_title?: string;
  listing_category?: ListingCategory;
  listing_image_url?: string | null;
  seller_id?: number;
  seller_display_name?: string;
  quantity: number;
  quoted_amount_minor: number;
  original_total_minor?: number;
  currency: string;
  order_status: OrderStatus;
  hold_expires_at: string;
  fulfilment_deadline_at: string;
  fulfilled_at: string | null;
  fulfilled_by: number | null;
  fulfilment_method: string | null;
  fulfilment_note: string | null;
  created_at: string;
  updated_at?: string;
  has_blocking_exception?: boolean;
  has_review?: boolean;
  unit_labels?: string[];
  listing?: Partial<Listing>;
  food_details?: FoodOfferDetails | null;
  event_details?: EventTicketDetails | null;
  bus_details?: BusTicketDetails | null;
  order_events?: OrderEvent[];
  payment_attempts?: PaymentAttempt[];
  refund_reviews?: RefundReview[];
  exception_cases?: ExceptionCase[];
  ownership_history?: OwnershipHistoryEntry[];
  review?: Review | null;
  /** Sent to the buyer only, while the order is confirmed and awaiting pickup or handover. */
  handover_code?: string | null;
}

export interface WalletPass {
  order_id: number;
  order_status: OrderStatus;
  sale_unit_id: number;
  unit_label: string;
  listing_id: number;
  listing_title: string;
  category: "event_ticket" | "bus_ticket";
  quoted_amount_minor: number;
  currency: string;
  fulfilment_deadline_at: string;
  fulfilled_at: string | null;
  fulfilment_method: string | null;
  seller_display_name: string;
  has_blocking_exception: boolean;
  /** Present only while the order is confirmed and awaiting handover. */
  handover_code: string | null;
  custody_status: "pending_handover" | "sealed_fulfilled" | "missed";
  event_details?: EventTicketDetails | null;
  bus_details?: BusTicketDetails | null;
  ownership_history: OwnershipHistoryEntry[];
}

export interface Review {
  id: number;
  order_id: number;
  listing_id?: number;
  listing_title?: string;
  listing_category?: ListingCategory;
  buyer_id: number;
  buyer_name: string;
  buyer_avatar_url?: string | null;
  seller_id: number;
  seller_display_name?: string;
  rating: number;
  review_text: string | null;
  review_image_url: string | null;
  created_at: string;
}

export interface CommunityComment {
  id: number;
  post_id: number;
  parent_id: number | null;
  author_id: number;
  author_name: string;
  author_role: UserRole;
  content: string;
  image_url?: string | null;
  created_at: string;
  replies?: CommunityComment[];
}

export interface CommunityPostEdit {
  id: number;
  post_id: number;
  old_title: string;
  old_content: string;
  old_topic: CommunityTopic;
  edited_at: string;
}

export interface CommunityPost {
  id: number;
  author_id: number;
  author_name: string;
  author_role: UserRole;
  topic: CommunityTopic;
  title: string;
  content: string;
  image_url: string | null;
  is_edited: boolean;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  created_at: string;
  updated_at: string;
  comments?: CommunityComment[];
  edits?: CommunityPostEdit[];
}

export interface Report {
  id: number;
  reporter_id: number;
  reporter_name?: string;
  reported_user_id: number | null;
  reported_user_name?: string | null;
  listing_id: number | null;
  listing_title?: string | null;
  post_id: number | null;
  post_title?: string | null;
  report_reason: string;
  report_status: ReportStatus;
  reviewed_by: number | null;
  reviewed_by_name?: string | null;
  resolution_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  affected_paid_orders?: number;
}

export interface Notification {
  id: number;
  user_id: number;
  order_id: number | null;
  title: string;
  body: string;
  kind: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: number;
  table_name: string;
  record_id: number;
  action: "INSERT" | "UPDATE" | "DELETE";
  actor_id: number | null;
  actor_name?: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  changed_at: string;
}

/** What the public leaderboard shows about a seller; revenue stays private. */
export type VendorSummary = Pick<
  SellerAnalytics,
  | "seller_id"
  | "seller_type"
  | "business_name"
  | "active_listings"
  | "fulfilled_orders"
  | "total_units_sold"
  | "average_rating"
  | "review_count"
>;

export interface SellerAnalytics {
  seller_id: number;
  seller_name: string;
  seller_type: SellerType;
  business_name: string;
  verification_status: VerificationStatus;
  total_listings: number;
  active_listings: number;
  total_revenue_minor: number;
  fulfilled_revenue_minor: number;
  paid_orders: number;
  fulfilled_orders: number;
  total_units_sold: number;
  average_rating: number;
  review_count: number;
  follower_count: number;
}

export interface LeaderboardRow {
  rank: number;
  buyer_id: number;
  buyer_name: string;
  buyer_avatar_url: string | null;
  fulfilled_orders: number;
  rescued_units: number;
  total_spent_minor: number;
  total_saved_minor: number;
  currency: string;
}

export interface UserPreference {
  user_id: number;
  preferred_category: string | null;
  preferred_city: string | null;
  preferred_area: string | null;
  updated_at?: string;
}

export interface FollowedSellerSummary {
  seller_id: number;
  seller_display_name: string;
  seller_type: SellerType;
  city: string | null;
  area: string | null;
  active_listings: number;
  average_rating: number;
  review_count: number;
  followed_at: string;
}

export interface PrivateEvidenceItem {
  id: number;
  sale_unit_id: number | null;
  listing_id: number;
  uploaded_by: number;
  evidence_type: string;
  storage_path: string;
  summary_note: string | null;
  created_at: string;
}

export interface AdminEligibilityQueueItem {
  listing: Listing;
  sale_unit: SaleUnit;
  evidence: PrivateEvidenceItem[];
  duplicate_warning: {
    has_duplicate: boolean;
    matching_unit_ids: number[];
    issuer_slug: string | null;
    reason: string | null;
  };
  policy_flags: string[];
  previous_decisions: EligibilityDecisionSummary[];
}

export interface AdminOverviewStats {
  gross_rescued_volume_minor: number;
  active_exclusive_holds: number;
  pending_eligibility_count: number;
  pending_seller_kyc_count: number;
  open_reports_count: number;
  open_blocking_exceptions_count: number;
  pending_refund_reviews_count: number;
  published_live_listings: number;
  total_users: number;
  recent_blocking_exceptions: ExceptionCase[];
  serverNow: string;
}

export interface ApiErrorResponse {
  error: string;
  code?: string;
  details?: Record<string, unknown>;
}
