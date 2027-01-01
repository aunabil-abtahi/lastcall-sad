# Deployment, Data Migration and Training Plan — LastCall
**Team SAD-APJ · CSE 3412 SAD Lab · Section B · Fall 2026 · Required for P6 (Jan 9) and P7 (Jan 16)**

**Team Members:** Ahanaf Abtahi (`0112420631` · Project Coordinator & Lead System Analyst) · Shawli Sharmin Prionti (`0112420327` · UI/UX Designer & Requirements Analyst) · Shahriar Alom Joy (`0112420340` · System Designer & QA Lead)  
**Baseline Reference:** [SRS.md v0.2](../05-srs/SRS.md) · [Supabase Backend README](../../src/supabase/README.md) · [Prototype Links](../04-ui/prototype-links.md)  
**Document Status:** Finalized (Wave 2 QA Verified — `typecheck=0`, `lint=0`, `test=47 passed / 6 skipped pending TEST_DATABASE_URL`, `next build=0`, `65/65` static pages, `83` App Router entries: `32` UI pages + `/_not-found` + `50` API routes).

---

## 1. Deployment Architecture

LastCall v0.2 modernizes the faculty-approved legacy XAMPP PHP/MySQL architecture (`D:\XAMPP\htdocs\lastcall`) into a serverless, HTTPS-enforced **Next.js 15 (App Router, TypeScript)** application hosted on **Vercel** (`Root Directory: src`) backed by **Supabase PostgreSQL 17** (`mpzoiijcsmocyksurcer`), **Supabase Storage**, and dual-mode sandbox checkout (**SSLCOMMERZ Sandbox V4** + built-in **Academic Payment Simulator**). All infrastructure runs on zero-cost academic tiers while maintaining production-grade ACID locking (`SELECT ... FOR UPDATE`), Row Level Security (RLS), and private evidence isolation (`NFR-PRIV-01`).

### 1.1 Component Inventory

| Component | Technology | Runs on / Hosting | Environment Variables Needed (Zero Secrets Stored Here) |
|---|---|---|---|
| **Frontend (SSR & Client UI)** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, `lucide-react`, `next/font/google` (`Bricolage Grotesque`, `Plus Jakarta Sans`, `JetBrains Mono`) | Vercel Hobby/Free (`Root Directory: src`, Global Edge CDN, TLS 1.3 HTTPS) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `APP_URL` |
| **Backend / API Layer** | Next.js Route Handlers (`/api/**`), Zod server-side validation, `bcryptjs`, custom server-side session & CSRF engine, `pg.Pool` transactional service | Vercel Serverless Functions (Node.js 20+ runtime, `Asia/Dhaka` display formatting / UTC `TIMESTAMPTZ` server logic) | `DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| **Relational Database** | Supabase PostgreSQL 17 (33 normalized 3NF tables, `BIGINT *_minor` BDT paisa, 4 `security_invoker` views, 7 PL/pgSQL functions / 18 triggers, RLS enabled on all 33 tables) | Supabase Managed Cloud (`mpzoiijcsmocyksurcer`, SSL enforced) | `DATABASE_URL` (Transaction/Session Pooler connection string with `sslmode=require`) |
| **Object / File Storage** | Supabase Storage — `public-media` (public read, 5 MiB, JPEG/PNG/WebP/AVIF) & `private-evidence` (private bucket, 10 MiB, images/PDF, short-lived server-signed URLs) | Supabase Managed Storage (`mpzoiijcsmocyksurcer`) | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| **External Payment Gateway (Primary)** | **SSLCOMMERZ Sandbox V4** (`sandbox.sslcommerz.com` — bKash, Nagad, Rocket, Visa, Mastercard sandbox + IPN + Order Validation API) | SSLCOMMERZ Developer Sandbox (HTTPS) | `SSLCOMMERZ_MODE` (`sandbox`), `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_IPN_URL` |
| **Payment Verification Harness (Secondary)** | Built-in **Academic Payment Simulator** (Timely Success, Verified Decline D2, Hold Expiry, Webhook Replay, Late Success → Refund Review D3) | Co-located in Vercel Next.js Backend (`/api/payments/simulate`) sharing the exact transactional settlement engine | `ENABLE_PAYMENT_SIMULATOR=true` opens it to buyers; admins can always use it |

**Deployed URL(s):**
- **Supabase Live Database & Storage API:** `https://mpzoiijcsmocyksurcer.supabase.co` (`ACTIVE_HEALTHY`, PostgreSQL 17, 33 tables + 4 views + 18 triggers + 2 buckets verified with 0 Security/Performance Advisor warnings)
- **Vercel Web Application URL:** _Pending final Vercel project binding (`Root Directory: src`) once Wave 2 `next build` and QA checks pass — full runbook documented below._

### 1.2 Environment Variable Specification (Zero Secrets Committed)

All secrets are stored strictly in Vercel Project Environment Variables (Production & Preview scopes) and gitignored local `src/.env.local` (`NFR-SEC-10`).

| Variable Name | Exposure Scope | Required | Example / Format (Non-Secret) | Purpose |
|---|---|---|---|---|
| `DATABASE_URL` | Server-only | Yes (live DB) | `postgresql://postgres.<ref>:<url-encoded-pw>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require` | Server-side `pg.Pool` ACID transactions (`SELECT ... FOR UPDATE`), and migrations. Integration tests use a separate `TEST_DATABASE_URL` |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Client | Yes | `https://mpzoiijcsmocyksurcer.supabase.co` | Supabase project endpoint for storage URL resolution |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public / Client | Yes | `sb_publishable_...` | Public anon key (strictly blocked from reading private tables via RLS `deny_direct_client_access`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Yes (for uploads) | `eyJ...` (stored only in Vercel/local env) | Server-side upload to `public-media`/`private-evidence` and short-lived admin signed URLs (`NFR-PRIV-01`) |
| `SESSION_SECRET` | Server-only | Yes | 64-char random hex (`openssl rand -hex 32`) | Server-side HMAC / token entropy supplement for session and simulator callback signing |
| `APP_URL` | Server-only | Yes | `https://<project>.vercel.app` (local: `http://localhost:3000`) | Canonical callback base URL for SSLCOMMERZ success/fail/cancel/IPN redirects |
| `SSLCOMMERZ_MODE` | Server-only | Yes | `sandbox` | Enforces SSLCOMMERZ Sandbox V4 endpoints (`sandbox.sslcommerz.com`); prevents accidental live charges |
| `SSLCOMMERZ_STORE_ID` | Server-only | Optional* | `<sandbox_store_id>` | SSLCOMMERZ Sandbox merchant identifier (*Academic Payment Simulator works independently if unset) |
| `SSLCOMMERZ_STORE_PASSWORD` | Server-only | Optional* | `<sandbox_store_password>` | SSLCOMMERZ Sandbox API password for init and server-to-server validation |
| `SSLCOMMERZ_IPN_URL` | Server-only | Optional* | `https://<project>.vercel.app/api/payments/sslcommerz/callback` | HTTPS IPN webhook callback registered with SSLCOMMERZ Sandbox |
| `ENABLE_PAYMENT_SIMULATOR` | Server-only | For the demo | `true` | Lets buyers pay with the Academic Payment Simulator |
| `CRON_SECRET` | Server-only | Yes | `<long random value>` | Lets Vercel Cron run the daily maintenance sweep (`src/vercel.json`); without it the daily run is refused |
| `DATABASE_CA_CERT` | Server-only | Optional | `<CA certificate>` | Makes the app verify the database certificate |

### 1.3 Deployment Topology Diagram

Reference visual baseline: [Figure A-15 (Deployment & Recovery Concept)](../05-srs/diagrams/a-15.png). The v0.2 production-prototype topology is defined below:

```mermaid
flowchart LR
    subgraph Client["User Devices (360px Mobile / 1280px Desktop · Chrome)"]
        Browser["HTTPS Browser (Buyer / Seller / Admin)"]
    end

    subgraph Vercel["Vercel Cloud (Root Directory: src · TLS 1.3)"]
        CDN["Edge Static Assets & Next.js App Router SSR"]
        API["Serverless Route Handlers (/api/**)\nRBAC · CSRF · Zod · Maintenance Sweep\nDual Payment Settlement Engine"]
        Sim["Academic Payment Simulator\n(5 Deterministic SRS Outcomes)"]
    end

    subgraph Supabase["Supabase Cloud (mpzoiijcsmocyksurcer)"]
        PG["PostgreSQL 17 (SSL · RLS on 33 Tables)\nSELECT ... FOR UPDATE · Views · Triggers"]
        PubBucket["Storage: public-media\n(Public · 5 MiB Images)"]
        PrivBucket["Storage: private-evidence\n(Private · 10 MiB · Admin Signed URLs)"]
    end

    subgraph Gateway["External Payment Sandbox"]
        SSL["SSLCOMMERZ Sandbox V4\n(bKash · Nagad · Rocket · Card)\nIPN + Validation API"]
    end

    Browser -->|"HTTPS (HttpOnly + SameSite=Lax + X-CSRF-Token)"| CDN
    Browser -->|"JSON REST / Form Mutations"| API
    CDN --> API
    API -->|"Parameterized SQL (pg.Pool, TLS)"| PG
    API -->|"Service-Role Upload"| PubBucket
    API -->|"Service-Role Signed URL (Admin Only)"| PrivBucket
    API -->|"HTTPS Init + Server Validation API"| SSL
    SSL -.->|"HTTPS IPN / Redirect Callback"| API
    API <-->|"Shared Settlement State Machine"| Sim
```

### 1.4 Deployment Steps (Runbook)

1. **Local Quality Gate & Build (`d:\lastcall-sad\src`):**
   ```powershell
   cd d:\lastcall-sad\src
   npm ci
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
   Require 0 TypeScript errors, 0 ESLint errors, 100% passing Vitest suites, and clean `next build`.
2. **Configure Secrets (Vercel Dashboard -> Project Settings -> Environment Variables):**
   - Connect GitHub repository `lastcall-sad` and set **Root Directory** to `src`, **Framework Preset** to `Next.js`, and **Node.js Version** to `20.x`.
   - Populate all server-only and public variables from §1.2 for `Production` and `Preview` environments. Verify `.env.local` is ignored by Git (`git status --ignored`).
3. **Migrate & Verify Database Schema (Supabase PostgreSQL 17):**
   Apply the idempotent, strictly additive migration scripts in order (zero `DROP` statements):
   1. `src/supabase/migrations/0001_lastcall_core.sql` (33 tables, constraints, partial unique indexes, RLS deny policies)
   2. `src/supabase/migrations/0002_views_and_triggers.sql` (4 `security_invoker` views, 7 trigger functions / 18 triggers)
   3. `src/supabase/migrations/0003_storage_buckets.sql` (`public-media` & `private-evidence` buckets)
   4. `src/supabase/migrations/0004_community_comment_images.sql` (optional picture on community comments)
   5. `src/supabase/seed.sql` (curated synthetic demo accounts, food/event/bus listings, pending review fixtures, Train NID draft, community hub)
   - Run Supabase Security & Performance Advisors and confirm **0 errors / 0 warnings** on all LastCall objects.
4. **Deploy to Vercel:**
   - Merge reviewed PR to `main` (triggers automatic Vercel Production deployment) or run `vercel --prod` from the repository root with Root Directory configured to `src`.
   - Update `APP_URL` and `SSLCOMMERZ_IPN_URL` to the assigned HTTPS Vercel domain and trigger a single redeploy so gateway callbacks target the live domain.
5. **Post-Deployment Smoke Test (5 Mandatory Checks):**
   - **Check 1 (Health & Public Catalogue):** `GET /api/health` returns `200 OK`; `/` renders Food, Event, and Bus cards with zero horizontal scroll at `360px` and `1280px` and zero leaked private fields (`ticket_code_private`, `booking_pnr_private`, `canonical_ref_hash`).
   - **Check 2 (Auth & Session Cookie Flags):** Sign in as `buyer@lastcall.test` via `/login`; inspect `Set-Cookie` for `HttpOnly`, `Secure`, `SameSite=Lax`; verify CSRF rejection on a mutating request without `X-CSRF-Token`.
   - **Check 3 (Atomic Hold & Dual Payment):** Reserve 1 Food unit -> confirm frozen BDT quote & `10:00` timer -> verify Academic Payment Simulator `Timely Success` transitions `Held -> Confirmed` and `Available -> Sold`; verify SSLCOMMERZ Sandbox init redirects to `sandbox.sslcommerz.com` (when credentials present).
   - **Check 4 (Regulatory & Eligibility Guardrails):** Sign in as `admin@lastcall.test` -> inspect `/admin/eligibility` (verify Private Evidence Vault signed preview and canonical duplicate warning); confirm `/seller/listings/new` Train Ticket tab enforces Draft-Only Bangladesh Railway NID lock.
   - **Check 5 (RBAC Denial):** As `buyer@lastcall.test`, request `GET /api/admin/overview` and `GET /api/admin/evidence/1`; verify strict `403 Forbidden`.
6. **Rollback Triggers & Procedure:**
   - **Roll back immediately if:** `/api/health` fails 3 consecutive probes, login/CSRF breaks, any double-allocation or payment reconciliation mismatch occurs, any `private-evidence` field leaks to public responses, or `5xx` error rate exceeds 2% over 5 minutes.
   - **Application Rollback (< 2 min):** In Vercel Dashboard -> Deployments -> select last known-good deployment -> click **Instant Rollback**.
   - **Database Rollback (< 15 min):** Because all SQL migrations are strictly additive, application rollback remains schema-compatible. If data corruption occurs, pause writes (maintenance banner), restore the pre-deployment Supabase snapshot / `pg_dump` backup into a clean staging database, verify row/constraint counts (`NFR-REC-02`), and promote or re-import verified tables.

### 1.5 Verified Build & Route Inventory

Verified via `npm run build` (`Next.js 15.5.31`, compiled cleanly in `13.5 s`, `65/65` static pages generated, **103 kB** shared First Load JS, `0` TypeScript errors, `0` ESLint warnings/errors):

- **Total App Router Entries:** **83** (`32` application pages + `/_not-found` + `50` dynamic `/api/**` Route Handlers)
- **Public & Buyer UI Routes (`18` pages):**
  - Static (`○`): `/community`, `/followed-sellers`, `/leaderboard`, `/login`, `/my-tickets`, `/notifications`, `/orders`, `/preferences`, `/profile`, `/recommendations`, `/register`, `/terms`
  - Dynamic (`ƒ`): `/`, `/listings/[id]`, `/checkout/[orderId]`, `/orders/[id]`, `/orders/[id]/success`, `/community/[id]`
- **Seller Console UI Routes (`6` pages, Static `○`, client-authenticated & role-guarded):**
  - `/seller-apply`, `/seller/dashboard`, `/seller/events/new`, `/seller/listings/new`, `/seller/reviews`, `/seller/sales`
- **Admin Operations UI Routes (`8` pages, Static `○`, strict `role === 'admin'` guarded):**
  - `/admin`, `/admin/audit-logs`, `/admin/demo-studio`, `/admin/eligibility`, `/admin/orders`, `/admin/reports`, `/admin/sellers`, `/admin/users`
- **Server API Route Handlers (`50` Dynamic `ƒ` routes under `/api/**`):**
  - Health, Auth & Profile (`7`): `/api/health`, `/api/auth/{csrf,login,logout,me,register}`, `/api/profile`
  - Catalogue, Locations & Events (`4`): `/api/locations`, `/api/events`, `/api/listings`, `/api/listings/[id]`
  - Orders & Dual-Mode Payment (`9`): `/api/orders`, `/api/orders/reserve`, `/api/orders/[id]`, `/api/orders/[id]/{cancel,fulfil,review}`, `/api/payments/{simulate,sslcommerz/init,sslcommerz/callback}`
  - Buyer Engagement, Community & Reports (`13`): `/api/wallet`, `/api/notifications`, `/api/notifications/read`, `/api/recommendations`, `/api/preferences`, `/api/follows`, `/api/follows/[sellerId]`, `/api/leaderboard`, `/api/community`, `/api/community/[id]`, `/api/community/[id]/{comments,like}`, `/api/reports`
  - Seller (`2`): `/api/seller/{apply,dashboard}`
  - Admin (`14`, 100% `requireAdmin()` verified): `/api/admin/{overview,eligibility,eligibility/[listingId]/decide,evidence/[evidenceId],sellers,sellers/[id]/document,users,orders,refund-reviews/[id]/resolve,reports,reports/[id]/decide,exceptions/[id]/resolve,audit-logs,demo-studio}`

### 1.6 Environments

| Environment | URL / Host | Purpose | Database & Data Policy |
|---|---|---|---|
| **Development** | `http://localhost:3000` (Developer workstation, Node.js 20+) | Feature development, Vitest unit/integration testing, static security checks | Connected to Supabase dev branch or isolated PostgreSQL 17 with `seed.sql` synthetic fixtures (never real PII) |
| **Staging / Preview** | Vercel Preview URL (`https://lastcall-sad-git-<branch>.vercel.app`) | PR review, responsive `360px`/`1280px` checks, formative UAT pilot (`NFR-USE-01`), SSLCOMMERZ Sandbox IPN testing | Supabase staging/test schema populated with `seed.sql` + anonymized test transactions |
| **Production (Academic Showcase)** | Vercel Production HTTPS URL (configured for P4–P7 live demos) | Live CSE 3412 evaluations (P4, P5, P6, P7 Defense), Demo Data Studio resets | Live Supabase PostgreSQL 17 (`mpzoiijcsmocyksurcer`), synthetic academic demo data only (`is_demo = true` resettable via `/admin/demo-studio`) |

---

## 2. Changeover Strategy

**Method:** **Phased Parallel-to-Cutover** (legacy XAMPP PHP/MySQL `D:\XAMPP\htdocs\lastcall` retained read-only as a functional reference baseline during P3–P4 while LastCall v0.2 Next.js + Supabase serves all live workflows from P4 onward).

**Justification:**
- **Zero Disruption & Zero Cost:** The legacy XAMPP PHP/MySQL implementation (`D:\XAMPP\htdocs\lastcall`) ran exclusively on a single local Apache/MySQL workstation and cannot support multi-user HTTPS cloud demonstrations, Supabase RLS, Intercity Bus Ticketing (`Must`), or deterministic dual-payment reconciliation. Keeping the legacy snapshot intact locally while cutting over live demos to Vercel + Supabase guarantees zero downtime, instant fallback reference for DBMS feature parity, and full academic traceability.
- **Architectural Necessity:** Moving from 23 MySQL tables (`DECIMAL` money, `DATETIME`, aggregate food counts) to 33 PostgreSQL 17 tables (`BIGINT *_minor`, `TIMESTAMPTZ`, discrete `sale_units`, partial unique indexes, `exception_cases`, `refund_reviews`) is a structural upgrade that cannot safely share dual-write tables; a clean cutover backed by a verified migration script and pre-cutover snapshot eliminates split-brain state.

**Changeover Timeline (Aligned to UIU CSE 3412 Fall 2026 Schedule):**

| Phase | Target Date | Milestone / Activity | Gate / Verification |
|---|---|---|---|
| **Phase 1 — Foundation & Schema Live** | Dec 26–27, 2026 (P3) | Apply `0001`–`0003` + `seed.sql` to Supabase PostgreSQL 17 (`mpzoiijcsmocyksurcer`); freeze Figma/Stitch design system & SRS v0.2 | 33 tables, 4 views, 18 triggers, 0 Security Advisor warnings |
| **Phase 2 — Full Application Build & QA** | Dec 27–30, 2026 (Pre-P4) | Complete Next.js backend, Buyer/Seller/Admin UI, automated Vitest suite, static OWASP audit, Vercel staging deploy | `typecheck`, `lint`, `test`, `build` green; 30+ test cases documented |
| **Phase 3 — Major Cutover & P4 Demo** | Dec 31, 2026 (P4) | Freeze legacy XAMPP system to archival read-only; run P4 live demo entirely on Next.js + Supabase | All `Must` Food, Event, Bus, and Dual Payment flows pass live |
| **Phase 4 — Minor Features, UAT & Security** | Jan 2–9, 2027 (P5–P6) | Complete P5/P6 minor features, execute 4-participant UAT pilot (`NFR-USE-01`), verify backup restore (`NFR-REC-02`), sign off OWASP Top 10:2025 checklist | All `Must` + `Should` stories Done; UAT ≥ 3/4 within 3 min; Security Checklist 10/10 Essentials Pass |
| **Phase 5 — Final Freeze & Defense (`v1.0`)** | Jan 16, 2027 (P7) | Tag `v1.0`, archive final SRS PDF, Final Report PDF, and demo backup recording; present P7 defense | All P7 deliverables submitted by 11:00 AM `Asia/Dhaka` |

**Go / No-Go Criteria (All Must Be True Before Production Cutover):**
1. **Quality Gate:** `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` all pass with zero errors.
2. **SRS Must Coverage:** 100% of `Must` functional and security test cases in [`docs/06-testing/test-cases.md`](../06-testing/test-cases.md) pass (or are cleanly verified once live `DATABASE_URL` is connected for live DB tests).
3. **Security Sign-Off:** All 10 Essential checks in [`docs/06-testing/security-checklist.md`](../06-testing/security-checklist.md) pass with verified `src/` file:line evidence and zero committed secrets.
4. **Database & Backup Readiness:** Supabase Security/Performance Advisors report 0 errors/warnings on LastCall objects, and one isolated backup-and-restore verification (`NFR-REC-02`) completes with zero orphaned foreign keys.
5. **UAT & Demo Readiness:** Demo Data Studio (`/admin/demo-studio`) successfully resets synthetic data and all 8 demo accounts authenticate cleanly.

---

## 3. Data Migration Plan (Legacy XAMPP MySQL → Supabase PostgreSQL 17)

Per SRS §6.4, the academic prototype initializes Supabase PostgreSQL 17 cleanly from versioned migrations (`0001`–`0003`) and curated synthetic fixtures (`seed.sql`) so zero unverified legacy local records or real student PII enter the cloud database. For full architectural completeness and real-world upgrade readiness (P6 rubric), the exact schema mapping, cleansing rules, and ETL verification plan from the legacy 23-table MySQL database (`D:\XAMPP\htdocs\lastcall\database\schema.sql`) to the 33-table PostgreSQL 17 schema (`src/supabase/migrations/0001_lastcall_core.sql`) are specified below.

### 3.1 Legacy-to-Target Mapping & Transformation Matrix

| Source Data (Legacy XAMPP MySQL `D:\XAMPP\htdocs\lastcall`) | Format | Expected Volume (Prototype / Pilot) | Cleansing & Normalization Rules | Target PostgreSQL 17 Table(s) | Verification Rule | Owner |
|---|---|---|---|---|---|---|
| `locations` (`location_id`, `city`, `area`, `address_line`) | MySQL InnoDB table | 8 rows (Dhaka + intercity hubs) | Trim whitespace; reject `char_length < 2`; convert `TIMESTAMP` to `TIMESTAMPTZ` (`+06:00`) | `public.locations` | Exact row count + composite `(city, area)` index match | Backend / DB Lead (`Ahanaf`) |
| `users` (`user_id`, `email`, `phone`, `password_hash`, `role`, `account_status`) | MySQL InnoDB table | 8 synthetic accounts (pilot: ~50) | Lowercase `email` (`email = LOWER(email)`); enforce unique non-empty email/phone; verify bcrypt hash length `>= 50` (PHP `$2y$` normalized to `$2b$` compatible with `bcryptjs`); derive `can_sell_individual` for existing individual ticket sellers | `public.users` (+ `public.sessions` starts empty forcing clean re-login) | Row count match; 100% accounts pass `bcrypt.compare` on test passwords; 0 plaintext passwords | Backend / DB Lead (`Ahanaf`) |
| `seller_profiles` (`seller_type`, `business_name`, `verification_document`, `verification_status`) | MySQL table + local files in `assets/uploads/verification/` | 5 profiles | Map `seller_type` (retaining `food_business`, `event_organizer`, `individual_ticket_seller`, enabling new `bus_operator`); enforce non-empty `rejection_reason` for `rejected` rows; relocate KYC files to `private-evidence` bucket | `public.seller_profiles` + Supabase `private-evidence` | 0 KYC paths in public buckets; `chk_seller_profile_rejection_reason` passes on all rows | QA Lead (`Shahriar`) |
| `events` (`event_id`, `organizer_id`, `venue_name`, `event_start_at`) | MySQL InnoDB table | 6 events | Convert naive `DATETIME` assuming `Asia/Dhaka` (`AT TIME ZONE 'Asia/Dhaka'`) to `TIMESTAMPTZ` | `public.events` | Every `organizer_id` and `location_id` resolves cleanly; timestamps match BST | Backend / DB Lead (`Ahanaf`) |
| `listings` + `food_listing_details` + `discount_rules` | MySQL tables + images in `assets/uploads/listings/` (13 `.jpg`) | 5–20 listings; 13 discount rules | Convert `DECIMAL(10,2)` prices to `BIGINT *_minor = ROUND(price * 100)`; map `listing_type='food'` -> `category='food'`, `'ticket'` -> `'event_ticket'`; map `'active'` -> `'published'`, `'removed'` -> `'withdrawn'`; enforce `0 < sale_price_minor < original_price_minor`; set `pickup_end_at <= suitability_limit_at`; **explode `quantity_total` into discrete `sale_units` rows** (`quantity_available` as `available`, remainder as `sold`/`unavailable`); copy 13 photos to `src/public/images/listings/` & `public-media` | `public.listings`, `public.food_offer_details`, `public.discount_rules`, `public.sale_units` | `SUM(available units)` equals legacy `quantity_available`; `chk_listings_discounted_price` & `chk_food_offer_pickup_window` pass; all images return HTTP 200 | Backend / DB Lead (`Ahanaf`) |
| `tickets` + `ticket_listings` | MySQL InnoDB tables | 7 event tickets (plus new v0.2 bus/draft fixtures) | Create 1 discrete `sale_units` row per ticket (`FR-LIST-09`); compute `canonical_ref_hash = SHA-256(lower(trim(issuer_slug)) \|\| ':' \|\| upper(trim(ticket_code)))` for duplicate protection; move raw `ticket_code` into `event_ticket_details.ticket_code_private` (omitted from public catalogue); record initial `eligibility_decisions` + `private_evidence` | `public.sale_units`, `public.event_ticket_details`, `public.eligibility_decisions`, `public.private_evidence` | `uq_canonical_ref_active_or_sold` has 0 collisions; `view_public_catalogue` contains 0 `ticket_code_private` values | QA Lead (`Shahriar`) |
| `reservations` + `orders` + `order_items` | MySQL InnoDB tables | 4 seeded orders (pilot: ~100) | Merge active reservations + orders into unified `orders` + `order_units`; convert `total_amount` / `unit_price` to `BIGINT *_minor`; map `'pending_payment'` -> `'held'`, `'completed'` -> `'fulfilled'`, `'failed'` -> `'declined'`; synthesize baseline `order_events` entries; link `sale_units.sold_order_id` for fulfilled orders | `public.orders`, `public.order_units`, `public.order_events` | `SUM(order_units.unit_price_minor) = orders.quoted_amount_minor` for 100% rows; 0 orphaned FKs | Backend / DB Lead (`Ahanaf`) |
| `payments` | MySQL InnoDB table | 4 seeded payments | Map `payment_method='mock'` -> `provider='simulator'`, `'sslcommerz'` -> `'sslcommerz_sandbox'`; map `payment_status='paid'` -> `attempt_status='succeeded'`, `application_disposition='applied'`; generate deterministic `idempotency_key` (`legacy-pay-<id>`); parse `gateway_response` text into `JSONB` | `public.payment_attempts` (+ empty `public.refund_reviews`) | `uq_payment_attempts_single_applied_per_order` passes; total paid minor units equals legacy `SUM(total_amount)*100` | QA Lead (`Shahriar`) |
| `ticket_ownership_history`, `reviews`, `reports`, `followed_sellers`, `user_preferences` | MySQL InnoDB tables | 10 custody, 2 reviews, 1 report, 5 follows, 2 prefs | Remap `ticket_id` -> `sale_unit_id` in `ticket_ownership_history`; enforce `buyer_id <> seller_id` & `order_status = 'fulfilled'` on `reviews`; map `report_status='resolved'` -> `'resolved_upheld'`; migrate `review_image` paths to `public-media`; consolidate `user_preferences` to 1 unique row per `user_id` | Same-named PostgreSQL tables (+ new `exception_cases`, `notifications`) | `view_seller_analytics`, `view_listing_reviews`, and `view_food_savings_leaderboard` totals reconcile exactly | UI/BA Lead (`Shawli`) |
| `community_posts`, `community_comments`, `community_likes`, `community_post_edits`, `audit_logs` | MySQL InnoDB tables | 3 posts, 4 comments, 7 likes, 1 edit | Preserve parent-child `community_comments.parent_id` order; expand topic enum to allow `'bus'`; convert MySQL `JSON` to PostgreSQL `JSONB`; set `audit_logs.actor_id = NULL` for pre-v0.2 legacy rows | Same-named PostgreSQL tables | Comment tree depths & like counts match 100%; JSONB columns valid | UI/BA Lead (`Shawli`) |
| **New v0.2-Only Tables (No Legacy Source)** | N/A — introduced by SRS v0.2 | Curated synthetic fixtures (`seed.sql`) | Populate `app_settings` (`default_hold_minutes = 10`, etc.), `bus_ticket_details` (Green Line, Hanif, Shyamoli, Desh Travels), `draft_entitlement_details` (Bangladesh Railway Suborna Express NID-blocked Train draft, Aarong Coupon, Shwapno Voucher), `login_attempts`, `notifications`, `refund_reviews`, `exception_cases` | `app_settings`, `bus_ticket_details`, `draft_entitlement_details`, `login_attempts`, `notifications`, `refund_reviews`, `exception_cases` | All `chk_listings_draft_only_categories` and `chk_bus_ticket_transfer_deadline` checks verified | Team SAD-APJ |

### 3.2 Migration Controls, Trial Run & Rollback

- **Backup Before Migration:**
  1. Legacy MySQL snapshot: `mysqldump --single-transaction --routines --triggers lastcall > backup_legacy_mysql_YYYYMMDD.sql` stored offline outside the Git repo.
  2. Target Supabase pre-seed snapshot: `pg_dump --format=custom --no-owner "$DATABASE_URL" > backup_supabase_pre_migration_YYYYMMDD.dump`.
- **Trial Run on Staging:** Executed on **27 December 2026** against Supabase project `mpzoiijcsmocyksurcer`: all 3 additive migrations (`0001`–`0003`) and idempotent `seed.sql` applied cleanly with verified row counts (`33` tables, `20` listings, `31` sale units, `11` live public catalogue items, `4` views, `18` triggers, `0` advisor warnings).
- **Zero-Downtime Cutover & Rollback Plan:**
  - Because the legacy XAMPP installation stays completely untouched on disk (`D:\XAMPP\htdocs\lastcall`), reverting to legacy local reference requires zero destructive action.
  - On Supabase, migration scripts are idempotent and non-destructive; any failed data load is reversed inside a single PostgreSQL transaction (`BEGIN ... ROLLBACK`) or via restoring the pre-migration `.dump` file into a fresh database schema before re-pointing `DATABASE_URL` in Vercel.

---

## 4. Role-Based Training Plan

Training covers all three primary user groups plus faculty demo evaluators, using concise task-oriented walkthroughs aligned with the usability scenarios in [`docs/04-ui/usability-test.md`](../04-ui/usability-test.md) (`NFR-USE-01`).

### 4.1 Training Schedule & Curriculum

| Audience | Learning Goals | Delivery Method | Duration | Training Material | Trainer |
|---|---|---|---|---|---|
| **Buyers (Dhaka Students, Commuters & Consumers)** | Browse Food/Event/Bus tabs & `<60m` Expiring Soon rail; read dynamic time-decay discount ladder & frozen price quote (`FR-PRICE-03`); complete Dual-Mode Checkout (SSLCOMMERZ Sandbox bKash/Nagad/Card vs Academic Payment Simulator); understand terminal decline policy (D2); view Event/Bus passes & custody chain in **Digital Ticket Wallet**; submit verified photo review after fulfilment; follow vendors & join Community Hub | Guided interactive walkthrough + 3-minute hands-on UAT task on desktop (`1280px`) & mobile (`360px`) | 15 min | Quick-Start Buyer Card (English + Bangla neighborhood/transit glossary) + in-app `/terms` & tooltips | Shawli Sharmin Prionti (UI/UX Lead) |
| **Sellers (Food Businesses, Event Organizers, Bus Operators & Individual Resellers)** | Complete **Seller KYC** onboarding or self-activate `can_sell_individual` (`FR-USER-02`); publish multi-unit Food Rescue lots with `pickup_end <= suitability_limit` & time-decay tier rules; create Events & submit Event/Bus tickets with **Private Evidence Vault** proof; understand why **Bangladesh Railway Train Tickets** are **Draft-Only (NID Lock)** (`FR-LIST-03`/`FR-TRANS-03`); monitor **Seller BI Analytics**; confirm lawful pickup/counter handover on the Fulfilment Desk (and handle D6 blocking exceptions) | Screen-shared Seller Studio workshop + role-play listing & handover drill | 25 min | Seller Listing Studio Playbook (category rules checklist + pickup/handover SOP) | Ahanaf Abtahi (Project Coordinator) |
| **Administrators & Lab Evaluators** | Operate the **Admin Operations Center** KPIs; vet Event & Intercity Bus submissions in the **3-Pane Eligibility Review Desk** (canonical duplicate check, signed Private Evidence preview, 6-point checklist, mandatory decision reason); process **Seller KYC** & user suspension/blocking; triage reports & open/resolve **D6 Blocking Exception Cases**; reconcile **D3 Late-Success Refund Reviews** (verifying zero automatic restock); inspect `audit_logs` JSONB diffs; operate **Demo Data Studio** (`default_hold_minutes` toggle + Maintenance Sweep) | Live admin desk walkthrough + viva runbook rehearsal | 30 min | Admin Operations Manual & Faculty Viva Runbook (demo credentials + 5-scenario simulator guide) | Shahriar Alom Joy (QA Lead) & Ahanaf Abtahi |

### 4.2 Role-Specific Key Takeaways & Guardrails

1. **Buyer Guardrails:**
   - A reservation hold locks your discounted BDT price (`quoted_amount_minor`) for up to 10 minutes (capped at `sales_cutoff_at`).
   - If a payment is **Verified Declined (D2)**, that order closes terminally and stock releases immediately — click **Reserve** again to start a fresh hold rather than retrying the declined order.
   - Ticket ownership in `ticket_ownership_history` shows **Pending Handover** while `Confirmed` and transfers permanently only when the seller/counter marks the order **Fulfilled** (`FR-BUS-03`, `FR-TCKT-02`).
2. **Seller Guardrails:**
   - Food businesses must guarantee `pickup_start < pickup_end <= suitability_limit` (`FR-FOOD-02`) and strictly discounted pricing (`0 < sale < original`, `FR-LIST-01`).
   - Never paste raw PNRs or ticket barcodes into public titles/descriptions — upload them strictly in the Private Evidence / Private PNR fields so they remain protected in `private-evidence` (`NFR-PRIV-01`).
   - Bangladesh Railway Train Tickets, Discount Coupons, and Gift Vouchers are strictly **Draft-Only** in v0.2 and cannot be published live.
3. **Administrator Guardrails:**
   - Never approve an Event or Intercity Bus listing if operator/issuer transfer policy is **Prohibited** or **Unknown**, or if the **Canonical Duplicate Warning** banner fires (`FR-EVENT-03`, `FR-BUS-02`, `FR-TRANS-03`).
   - Upholding a report on a `Confirmed` unfulfilled order opens an `open_blocking` exception case (D6) that halts fulfilment without silently erasing payment history; late verified payments (D3) stay in `refund_reviews` and never auto-restock `Sold` units.

---

## 5. Support After Go-Live, Backup & Recovery Plan

### 5.1 Issue Reporting & Support Channels

- **In-App Moderation & Handover Reporting:** Signed-in buyers and sellers report suspicious listings, community abuse, or handover issues directly via the **Report** workflow (`POST /api/reports`), which routes immediately to `/admin/reports`.
- **Technical Defect Tracking:** Software bugs and UAT findings are logged in the team's Jira board and GitHub Issues repository (`lastcall-sad`), linked to the corresponding `TC-*` or `FR-*` ID from SRS Appendix B.

### 5.2 Incident Severity & Response SLA (Team SAD-APJ)

| Severity | Definition & Examples | Target Response | Target Resolution / Mitigation | Primary Owner |
|---|---|---|---|---|
| **SEV-1 (Critical)** | Double-booking / oversell (`FR-ORDER-01`), payment reconciliation corruption, private evidence or secret leak (`NFR-PRIV-01`/`NFR-SEC-10`), total site outage | ≤ 15 min | ≤ 2 hours (immediate Vercel Instant Rollback or feature freeze) | Ahanaf Abtahi (Backend/DB) + Shahriar Alom Joy (QA/Sec) |
| **SEV-2 (High)** | Login/CSRF failure, SSLCOMMERZ Sandbox callback failure, Admin Eligibility Desk or Fulfilment Desk blocked | ≤ 1 hour | ≤ 8 hours (hotfix PR + regression test) | Ahanaf Abtahi (Backend) / Shawli Prionti (Frontend) |
| **SEV-3 (Medium)** | Filter/sort defect, Seller BI view mismatch, notification delay, mobile layout glitch | ≤ 24 hours | Next sprint / pre-milestone patch | Module owner per `TEAM.md` |
| **SEV-4 (Low)** | Copy typo, minor spacing polish, non-critical Could-feature enhancement | ≤ 72 hours | Backlog / Future Work epic | Shawli Sharmin Prionti (UI/UX) |

### 5.3 Backup Schedule & Restore Verification (`NFR-REC-01`, `NFR-REC-02`)

- **Automated Backup Schedule:**
  - **Supabase Managed Daily Backups:** Automatic daily logical snapshots of PostgreSQL 17 (`mpzoiijcsmocyksurcer`) retaining rolling 7-day history (RPO ≤ 24 hours, aligned with `NFR-REC-01`).
  - **Pre-Milestone Manual Snapshots:** Before every major milestone (P4 Dec 31, P5 Jan 2, P6 Jan 9, P7 Jan 16), the DB lead exports an encrypted local `pg_dump --format=custom` snapshot stored offline (never committed to Git).
  - **Static & Media Assets:** Application code, SQL migrations, seed scripts, and default listing photos (`src/public/images/`) are version-controlled in GitHub (`origin`).
- **Documented Isolated Restore Test Procedure (`NFR-REC-02` — Must):**
  1. Export a point-in-time snapshot from Supabase containing live `held`, `confirmed`, `fulfilled`, and `missed` orders, `payment_attempts`, `refund_reviews`, `exception_cases`, and `ticket_ownership_history`.
  2. Restore into an isolated temporary PostgreSQL 17 instance (`pg_restore --clean --if-exists --no-owner --dbname="$RESTORE_TEST_DB_URL" snapshot.dump`).
  3. Run SQL invariant verification queries confirming:
     - `0` orphaned foreign keys across all 33 tables;
     - `0` `sale_units` with `active_hold_order_id IS NOT NULL AND sold_order_id IS NOT NULL`;
     - `0` orders with more than one `payment_attempts` row where `application_disposition = 'applied'`;
     - Exact row-count parity for `orders`, `sale_units`, `order_events`, `ticket_ownership_history`, and `audit_logs`;
     - All 4 `security_invoker` views (`view_public_catalogue`, `view_seller_analytics`, `view_listing_reviews`, `view_food_savings_leaderboard`) execute without error.
  4. Log timestamp, duration (target ≤ 60 min for optional `NFR-REC-01`), and query outputs in [`docs/06-testing/test-cases.md`](../06-testing/test-cases.md) (`TC-108` / `TC-53`).
