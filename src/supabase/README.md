# LastCall — Supabase PostgreSQL 17 Backend

This directory contains the additive, idempotent PostgreSQL 17 database migrations, analytical views, PL/pgSQL triggers, storage bucket definitions, and demo/acceptance seed data for **LastCall** (UIU CSE 3412 SAD Lab — Team SAD-APJ, SRS v0.2).

## Live Supabase Project Status

| Field | Verified Value |
|---|---|
| **Project Ref** | `mpzoiijcsmocyksurcer` |
| **API URL** | `https://mpzoiijcsmocyksurcer.supabase.co` |
| **Status** | `ACTIVE_HEALTHY` (PostgreSQL 17) |
| **LastCall Tables** | `33` normalized 3NF tables in `public` (all `rls_enabled = true`; 9 pre-existing unrelated empty tables untouched) |
| **Analytical Views** | `4` (`WITH (security_invoker = true)`) |
| **Trigger Functions / Triggers** | `7` PL/pgSQL functions (`SET search_path = public, pg_temp`) / `18` triggers |
| **Storage Buckets** | `2` (`public-media` public 5 MiB; `private-evidence` private 10 MiB) |
| **Security & Performance Advisors** | **0 warnings / 0 errors** on all LastCall tables, views, indexes, and functions |

> **Security Note (`NFR-SEC-10`, `NFR-PRIV-01`):** Service credentials (`SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`) are never committed to this repository. All 33 LastCall tables enable Row Level Security with explicit `deny_direct_client_access` policies for `anon` and `authenticated`; Next.js App Router server routes authenticate custom server-side sessions (`public.sessions`) and query PostgreSQL using server-only credentials.

---

## Migration & Seed Order

All migration scripts are strictly additive (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE VIEW`, `CREATE OR REPLACE TRIGGER`, `ON CONFLICT DO UPDATE`) with **zero `DROP` statements**:

1. **[migrations/0001_lastcall_core.sql](migrations/0001_lastcall_core.sql)** — 33 normalized 3NF tables:
   - **Auth, Sessions & Config:** `locations`, `users`, `sessions`, `login_attempts`, `seller_profiles`, `app_settings`
   - **Catalogue, Units & Category Contracts:** `events`, `listings`, `sale_units`, `discount_rules`, `food_offer_details`, `event_ticket_details`, `bus_ticket_details`, `draft_entitlement_details`, `eligibility_decisions`, `private_evidence`
   - **Orders, Dual Payments & Custody:** `orders`, `order_units`, `payment_attempts`, `refund_reviews`, `order_events`, `ticket_ownership_history`
   - **Community, Moderation, Notices & Discovery:** `community_posts`, `community_comments`, `community_likes`, `community_post_edits`, `reports`, `exception_cases`, `notifications`, `reviews`, `followed_sellers`, `user_preferences`, `audit_logs`
   - **Monetary & Timezone Standards:** All monetary values use `BIGINT` minor units (`*_minor` in paisa where `100 = ৳1.00`) paired with `currency CHAR(3) DEFAULT 'BDT'`; all timestamps use `TIMESTAMPTZ` (rendered in `Asia/Dhaka` `+06:00`).
   - **Database-Enforced SRS Invariants:**
     - `chk_listings_discounted_price` (`FR-LIST-01`): `sale_price_minor > 0 AND sale_price_minor < original_price_minor`.
     - `chk_listings_draft_only_categories` (`FR-LIST-03`, `FR-TRANS-03`): blocks `train_ticket` (Bangladesh Railway NID lock), `coupon`, and `voucher` from entering `pending_review` or `published`.
     - `chk_sale_units_hold_state`, `chk_sale_units_sold_state`, `chk_sale_units_hold_sold_mutex` (`FR-ORDER-01`, `FR-PAY-01`, `NFR-INT-01`): guarantees exclusive single-order hold and single-order sold allocation per `sale_unit`.
     - `uq_canonical_ref_active_or_sold` (`FR-EVENT-03`, `FR-BUS-01`): partial unique index on `(issuer_slug, canonical_ref_hash)` across `('available', 'held', 'sold')` blocking duplicate listings across sellers and unauthorized re-listing after transfer.
     - `uq_payment_attempts_single_applied_per_order` (`FR-PAY-01`, `FR-PAY-04`, `FR-PAY-08`): partial unique index guaranteeing at most one `'applied'` payment attempt per order so late/excess verified funds route to `refund_reviews`.
     - `chk_food_offer_pickup_window` (`FR-FOOD-02`), `chk_event_ticket_transfer_deadline` & `chk_bus_ticket_transfer_deadline` (`FR-LIST-10`), `chk_orders_hold_before_fulfilment`, `chk_orders_fulfilled_integrity`.
     - Covering non-partial B-tree indexes on every foreign key column plus catalogue filter indexes (`NFR-PERF-01`).

2. **[migrations/0002_views_and_triggers.sql](migrations/0002_views_and_triggers.sql)** — Views & PL/pgSQL Triggers:
   - **Views (`WITH (security_invoker = true)`):**
     - `view_seller_analytics` — Seller BI KPIs (`total_listings`, `active_listings`, `total_revenue_minor`, `fulfilled_revenue_minor`, `paid_orders`, `fulfilled_orders`, `total_units_sold`, `average_rating`, `review_count`, `follower_count`).
     - `view_listing_reviews` — Verified buyer reviews joined with order, listing, buyer, and seller profile display names.
     - `view_food_savings_leaderboard` — Ranked buyers by verified minor-unit BDT savings across fulfilled food rescues.
     - `view_public_catalogue` — Public-safe reservable listings omitting all private credentials (`ticket_code_private`, `booking_pnr_private`, `canonical_ref_hash`, `private_evidence`).
   - **Audit Triggers (`audit_logs` JSONB diffs):** `trg_audit_listings_update`, `trg_audit_sale_units_update`, `trg_audit_seller_profiles_update`.
   - **Invariant Guard Triggers:**
     - `trg_guard_sale_unit_invariants` — Enforces sold-unit immutability (`FR-LIST-08` / `NFR-INT-01`) and `listings.sales_cutoff_at <= sale_units.fulfilment_deadline_at` (`FR-LIST-06`).
     - `trg_guard_order_no_self_reservation` — Rejects seller self-reservation (`FR-ORDER-05`).
     - `trg_guard_review_fulfilled_order` — Restricts reviews to the purchasing buyer after `fulfilled` status (`FR-REVIEW-01`).
   - **Timestamp Triggers:** `trg_<table>_updated_at` across all 12 mutable tables.

3. **[migrations/0003_storage_buckets.sql](migrations/0003_storage_buckets.sql)** — Storage Buckets:
   - `public-media`: `public = true`, 5 MiB limit (`image/jpeg`, `image/png`, `image/webp`, `image/avif`) + `SELECT` policy for `anon, authenticated`.
   - `private-evidence`: `public = false`, 10 MiB limit (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), server-side signed URLs only (`NFR-PRIV-01`).

   - The app itself accepts files up to 4 MB, because Vercel refuses request bodies over 4.5 MB.

4. **[migrations/0004_community_comment_images.sql](migrations/0004_community_comment_images.sql)** — optional picture on community comments.

5. **[seed.sql](seed.sql)** — Idempotent Demo & Acceptance Seed Data (guarded by `admin@lastcall.test` existence check; uses `RETURNING id` variables with zero hardcoded primary keys).

---

## Verified Live Seed Row Counts

| Category / Table | Seeded Rows | Notes |
|---|---:|---|
| `locations` | 8 | Dhanmondi, Gulshan, Banani, Uttara, Mirpur, Chattogram GEC, Sylhet Zindabazar, Cox's Bazar Kolatoli |
| `users` | 8 | Distinct salted `$2b$10$` bcrypt hashes (`NFR-SEC-01` / `TC-42`) |
| `seller_profiles` | 5 | 2 Food Business, 1 Event Organizer, 1 Bus Operator Desk, 1 Individual Reseller |
| `app_settings` | 5 | `default_hold_minutes = 10` (`NFR-MNT-01`), throttle & session timeouts |
| `events` | 6 | 4 upcoming public events + 1 pending event + 1 non-transferable fixture event |
| `listings` | 20 | 5 Food (published) · 4 Event (3 active + 1 wallet fulfilled) · 4 Bus (3 active + 1 wallet fulfilled) · 3 Pending Review (Event, Bus, Prohibited/Unknown fixture) · 1 Rejected fixture · 3 Draft-Only (Train NID-blocked, Coupon, Voucher) |
| `sale_units` | 31 | Multi-unit Food stock + discrete Event & Bus ticket units (`11` live reservable listings in `view_public_catalogue`) |
| `discount_rules` | 13 | Time-decay tiers across all 5 Food Rescue listings |
| `food_offer_details` | 5 | All referencing `/images/listings/*.jpg`, including `<60m` urgent sourdough lot |
| `event_ticket_details` | 7 | 3 live + 1 wallet fulfilled + 1 pending + 1 prohibited/unknown fixture + 1 rejected fixture |
| `bus_ticket_details` | 5 | Green Line DHK→CXB, Hanif DHK→CTG, Desh Travels DHK→SYL, Green Line DHK→CTG (wallet fulfilled), Shyamoli DHK→CXB (pending review) |
| `draft_entitlement_details` | 3 | Suborna Express Train (Bangladesh Railway NID-blocked), Aarong Coupon, Shwapno Gift Voucher |
| `eligibility_decisions` | 9 | 8 approved + 1 rejected audit record (`FR-VERIFY-03`) |
| `private_evidence` | 9 | Stored strictly outside public listing views (`NFR-PRIV-01`) |
| `orders` / `order_units` / `payment_attempts` | 4 / 4 / 4 | 2 fulfilled Food rescues (`sslcommerz_sandbox` + `simulator`), 1 fulfilled Event pass, 1 fulfilled Bus pass |
| `order_events` | 12 | Full attributable hold → confirmed → fulfilled traces (`NFR-AUD-01`) |
| `ticket_ownership_history` | 10 | Immutable custody ledger covering Event & Bus issuances and buyer handovers |
| `reviews` | 2 | Verified 5-star post-fulfilment reviews (`view_listing_reviews = 2`, `view_food_savings_leaderboard = 2`) |
| `community_posts` / `comments` / `likes` / `edits` | 3 / 4 / 7 / 1 | Food, Bus, and Event discussions with nested reply and edit history |
| `reports` / `notifications` / `followed_sellers` / `user_preferences` | 1 / 3 / 5 / 2 | Open fixture report, buyer notices, follows, and recommendation prefs |

---

## Synthetic Demo Accounts

All accounts use unique salted `$2b$10$` bcrypt hashes verified compatible with both Node `bcryptjs`/`bcrypt` and PHP `password_verify`:

| Role / Persona | Email | Password | Capabilities |
|---|---|---|---|
| **Admin** | `admin@lastcall.test` | `Admin@1234` | Eligibility Review Desk, Seller KYC, Moderation, Operations Center |
| **Food Business #1** | `food@lastcall.test` | `Demo@1234` | Approved `food_business` (Dhaka Food House — Dhanmondi/Banani/Uttara) |
| **Food Business #2** | `bakery@lastcall.test` | `Demo@1234` | Approved `food_business` (Gulshan Artisan Bakery) |
| **Event Organizer** | `events@lastcall.test` | `Demo@1234` | Approved `event_organizer` (Dhaka Live Events) |
| **Bus Operator Desk** | `bus@lastcall.test` | `Demo@1234` | Approved `bus_operator` (Green Line / Intercity Desk) |
| **Individual Reseller** | `reseller@lastcall.test` | `Demo@1234` | `role = 'buyer'`, `can_sell_individual = true` (`FR-USER-02`), approved `individual_ticket_seller` |
| **Buyer #1** | `buyer@lastcall.test` | `Demo@1234` | Fulfilled Food + Event Wallet Pass + Bus Wallet Pass + Leaderboard #1 |
| **Buyer #2** | `buyer2@lastcall.test` | `Demo@1234` | Fulfilled Food + Leaderboard #2 |
