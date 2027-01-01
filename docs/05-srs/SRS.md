# Software Requirements Specification
## LastCall

**Version:** 0.2 · **Date:** 26 December 2026 · **Status:** Approved architectural baseline (P3/P4 alignment)

**Course:** CSE 3412 — System Analysis and Design Lab · Section B · Fall 2026

**University:** United International University (UIU) · **Course teacher:** Rejwan Ahmed

**Team size:** 3 students

**Team name:** SAD-APJ

**Confirmed project coordinator:** Ahanaf Abtahi. Other roles below remain proposals pending member confirmation in `TEAM.md`.

| Student ID | Student name | Responsibility / proposed role |
|---|---|---|
| 0112420631 | Ahanaf Abtahi | Confirmed coordinator; proposed Project Manager & Lead System Analyst |
| 0112420327 | Shawli Sharmin Prionti | UI/UX Designer & Requirements Analyst |
| 0112420340 | Shahriar Alom Joy | System Designer & Quality Assurance Lead |

### Revision history

| Version | Date | Author | Changes |
|---|---|---|---|
| 0.1 | 2026-11-20 | Ahanaf Abtahi | Initial draft: revised full-system scope, category workflows, payment lifecycle, quality targets, Lucidchart models, and traceability matrix. |
| 0.2 | 2026-12-26 | Ahanaf Abtahi (Team SAD-APJ) | Approved architectural baseline (course teacher approved reusing & extending prior DBMS *LastCall* project): adopted Next.js (App Router, TypeScript) on Vercel + Supabase PostgreSQL 17 + Supabase Storage; upgraded Food Rescue to real-world multi-unit `sale_units` with dynamic time-decay pricing; promoted Intercity Bus Tickets to `Must`; confirmed Train Tickets as `Could` (Draft-Only / publication blocked due to Bangladesh Railway NID restrictions); added Dual Payment (SSLCOMMERZ Sandbox V4 + Academic Payment Simulator); reconciled all prior DBMS capabilities (Seller KYC, organizer event issuance, custody chain, Digital Ticket Wallet, Seller BI, Admin Operations Center / Demo Data Studio, verified photo reviews, search/expiring-soon, recommendations, follows, leaderboard, Community Hub); resolved Decisions D1–D6; linked live Figma prototype and editable Mermaid `.mmd` sources in `docs/03-design/diagrams/`. |

---

## 1. Introduction

### 1.1 Purpose

This Software Requirements Specification (SRS) defines the functional behaviour, external interfaces, quality targets, data invariants, and acceptance criteria for **LastCall** (Version 0.2). It serves as the authoritative technical baseline for Team SAD-APJ, the course evaluator (CSE 3412 SAD Lab), and prototype testers from Milestone P3 through final P7 defense (16 January 2027).

With explicit approval from the course teacher (Rejwan Ahmed), LastCall Version 0.2 builds upon and extends Ahanaf Abtahi's prior DBMS *LastCall* project (*LastCall: Dynamic Surplus Food Rescue & Verified Ticket Marketplace*), modernising its architecture from Vanilla PHP/MySQL to Next.js + Supabase PostgreSQL 17 while integrating Team SAD-APJ's formal eligibility verification, intercity bus ticketing, and dual-mode payment reconciliation invariants. Appendix A specifies the analysis and design models (including editable Mermaid `.mmd` sources alongside baseline Lucidchart exports), and Appendix B links all 135 requirements to proposed acceptance checks.

### 1.2 Scope

**A. Complete proposed system.** LastCall is a unified online marketplace for unused, time-sensitive products and transferable entitlements in Bangladesh. Across the full product vision, it spans surplus commercial food, event tickets, intercity bus tickets, eligible rail tickets (subject to lawful issuer API availability), discount coupons, gift vouchers, and digital passes under category-specific transfer rules. Buyers discover reservable offers, acquire exclusive time-bounded holds, pay via authenticated payment channels, and complete in-person pickup or issuer-permitted handover. Sellers manage listings, dynamic discounts, and fulfilment. Administrators govern seller KYC, eligibility vetting, fraud reports, blocking exception cases, and payment/refund reconciliation.

**B. Academic prototype (Version 0.2 baseline).** The academic prototype runs on **Next.js (App Router, TypeScript)** deployed on **Vercel** with **Supabase PostgreSQL 17** and **Supabase Storage**, populated with curated synthetic accounts, Dhaka/intercity listings, and issuer policy fixtures. It delivers **three live major workflows**:

1. **Surplus Food Rescue (`Must`)** — commercial food businesses publish real-world **multi-unit** meal lots (`sale_units`, e.g., 4 independent meal boxes/portions) with **dynamic time-decay discount rules** (`discount_rules`) and declared Dhaka neighbourhood pickup windows (`Asia/Dhaka`). Buyers may reserve one or more independent available units atomically at the frozen dynamic price.
2. **Event Tickets (`Must`)** — verified event organizers issue structured events and serialized tickets, and individual resellers submit owned tickets with private evidence for **Admin Eligibility Review Desk** verification, canonical duplicate blocking, authorised handover, and immutable `ticket_ownership_history` chain of custody.
3. **Intercity Bus Tickets (`Must`)** — promoted from draft-only into a live major workflow covering Bangladesh intercity coach routes (e.g., Dhaka ↔ Chattogram / Cox's Bazar / Sylhet on operators such as Green Line, Hanif Enterprise, Shyamoli, and Desh Travels). Each ticket is a single discrete `sale_unit` verified by the Admin Eligibility Review Desk for operator transfer permission, canonical PNR uniqueness, and boarding-pass/counter handover prior to departure.

**Regulatory exclusion of live Train Tickets (`Could` — Draft-Only / Publication Blocked):** Bangladesh Railway e-tickets legally bind each ticket to the passenger's National Identification (NID) or Birth Registration number and require identity verification on board, with no public railway reassignment API. Accordingly, LastCall explicitly keeps **Train Tickets** as **Draft-Only** with publication blocked (`FR-LIST-03`, `FR-TRANS-03`) and presents a transparent compliance notice in the Seller Listing Studio.

**Dual-mode sandbox checkout (`Must`):** To combine realistic Bangladesh gateway settlement with deterministic verification of every financial edge case, checkout integrates **SSLCOMMERZ Sandbox V4** (bKash, Nagad, Rocket, Visa, Mastercard sandbox with IPN webhook + server-to-server validation API) alongside a clearly labelled built-in **Academic Payment Simulator** exercising Timely Success, Verified Decline, Hold Expiry, Webhook Replay, and Late/Excess Verified Success → Refund Review through the identical server-side state machine.

The following table is the authoritative **Version 0.2 MoSCoW release-scope baseline** (approved under D1 in Section 2.6):

| MoSCoW | Academic prototype release scope (SRS v0.2) |
|---|---|
| **Must** | Account registration, sign-in, session security & RBAC; **Surplus Food Rescue** with multi-unit `sale_units` & **Dynamic Time-Decay Pricing** (`FR-PRICE-01..03`); **Event Tickets** with organizer event issuance, Eligibility Review Desk, canonical duplicate blocking & immutable chain of custody (`FR-TCKT-01..02`); **Intercity Bus Tickets** (`FR-BUS-01..03`, `FR-TRANS-01`, `FR-TRANS-03`, `UC-08`) with operator transfer review & boarding-pass handover; **Dual-Mode Checkout** (SSLCOMMERZ Sandbox V4 + Academic Payment Simulator covering decline, expiry, replay & late-success refund review); atomic `SELECT ... FOR UPDATE` holds; automated expiry/missed sweep (`FR-MAINT-01`); pickup/handover & deadline enforcement; Train/Coupon/Voucher publication blocking (`FR-LIST-03`); PostgreSQL integrity constraints, audit triggers & security controls. |
| **Should** | **Seller KYC Verification** (`FR-SELLER-01..03`); multi-faceted catalogue search, category/location filters & `<60m` **Expiring Soon** shelf (`FR-SEARCH-02..04`); **Digital Ticket Wallet** for Event + Bus passes (`FR-WALLET-01`); in-app buyer confirmation notices (`FR-NOTIFY-01`); **Verified Post-Fulfilment Reviews** with optional photo (`FR-REVIEW-01`); listing reports, admin withdrawal & blocking exception cases (`FR-ADMIN-01..03`, `FR-ADMIN-05..06`, `FR-ORDER-14`); **Seller BI Analytics** via `view_seller_analytics` (`FR-BI-01`); **Admin Operations Center & Demo Data Studio** (`FR-ADM-01..02`). Planned through P5/P6. |
| **Could** | **Draft-Only Train Ticket** form with Bangladesh Railway NID non-transferability notice (`FR-TRANS-02`); **Draft-Only Discount Coupon & Gift Voucher** forms (`FR-COUPON-01`, `FR-VOUCHER-01`); personalized 4-tier **For You Recommendations** (`FR-RECOM-01`); **Vendor Following** (`FR-FOLLOW-01`); **Food Savings Leaderboard** (`FR-GAME-01`); **Community Hub** with topics, idempotent likes, nested comments & edit history (`FR-COMM-01..04`); 5,000-listing scale test (`NFR-SCALE-01`); Firefox matrix (`NFR-COMP-02`); timed 60-min recovery drill (`NFR-REC-01`). |
| **Won't** | Live trading of **Train Tickets** (blocked by Bangladesh Railway NID verification), **Coupons, Gift Vouchers, or Digital Passes** (`FR-TRAIN-01`, `FR-COUPON-02..05`, `FR-VOUCHER-02..03`, `FR-PASS-01`, `FR-LIST-05`); live external issuer/operator APIs or external redemption balance webhooks (`UC-10`); real fiat settlement, real-money P2P wallet withdrawals, or automated real-money refunds (`FR-PAY-09..11`, `FR-ORDER-10`); real passenger NID/PNR documents; third-party courier/delivery dispatch; cold-chain IoT sensors; interactive stadium seat maps. |

**C. Future enhancements.** Live Bangladesh Railway integration (only if an official NID-reassignment API is ever authorised), live operator/merchant entitlement APIs, real-money settlement via Stripe or bKash Tokenized Checkout, automated refund execution, native mobile apps, and delivery logistics remain complete-system extensions outside the academic prototype.

Proposed evaluation objectives for P4–P7 are: completed end-to-end journeys for (1) multi-unit surplus food pickup with time-decay pricing, (2) verified event-ticket handover with custody log, and (3) verified intercity bus-ticket handover; deterministic verification of all five payment edge cases plus SSLCOMMERZ Sandbox handshake; rejection of every prohibited, duplicate, unknown-policy, and Train-NID fixture; and the formative usability pilot (`NFR-USE-01`). Real-world food-waste diversion rates and commercial adoption are not claimed as measured outcomes in this specification.

### 1.3 Definitions, acronyms and abbreviations

| Term | Meaning |
|---|---|
| 3NF | Third Normal Form — relational database design eliminating transitive dependencies. |
| ACID | Atomicity, Consistency, Isolation, Durability — PostgreSQL transactional guarantees. |
| BDT (৳) | Bangladesh Taka, the marketplace currency stored as `BIGINT` minor units (`*_minor`, paisa where `100 = ৳1.00`). |
| Chain of Custody | Immutable chronological log (`ticket_ownership_history`) recording seller-to-buyer transfer of an event or bus ticket. |
| CSRF / XSS | Cross-Site Request Forgery / Cross-Site Scripting. |
| Cutoff | Exclusive server-time boundary (`sales_cutoff_at`) at which new reservations cease; caps the payment hold window. |
| DFD / ERD | Data Flow Diagram / Entity Relationship Diagram. |
| Hold | Temporary exclusive claim by one buyer on one or more `sale_units` acquired via `SELECT ... FOR UPDATE`. |
| IPN | Instant Payment Notification — authenticated server-to-server webhook posted by SSLCOMMERZ. |
| KYC | Know Your Customer — commercial seller identity verification (`seller_profiles`) vetted by an administrator. |
| MoSCoW | Must have, Should have, Could have, Won't have — release prioritization scheme. |
| NID | Bangladesh National Identification (or Birth Registration) required for Bangladesh Railway e-ticket passengers. |
| PNR | Passenger Name Record / operator booking reference for intercity bus or rail tickets (stored privately). |
| RBAC | Role-Based Access Control enforced server-side on every protected API route and action. |
| SRS / FR / NFR | Software Requirements Specification / Functional Requirement / Non-Functional Requirement. |
| SSLCOMMERZ | Primary Bangladesh online payment gateway aggregator (Sandbox V4 used for academic checkout). |
| STRIDE | Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege. |
| Time-Decay Pricing | Algorithmic price reduction governed by `discount_rules` as remaining minutes before pickup cutoff decrease. |
| UC / RTM | Use Case / Requirements Traceability Matrix. |

### 1.4 References

- **Prior DBMS Project (Approved Reuse Baseline):** Ahanaf Abtahi, *LastCall: Dynamic Surplus Food Rescue & Verified Ticket Marketplace — SRS v1.0 & Relational Schema* (23 MySQL tables, analytical views, triggers, SSLCOMMERZ V4 integration, community & analytics modules), explicitly approved by the CSE 3412 course teacher for reuse and extension.
- **Prior SAD Draft:** Team SAD-APJ, *LastCall SRS v0.1* (20 November 2026) and baseline Lucidchart diagrams (`docs/05-srs/diagrams/a-01.png`–`a-15.png`).
- **Faculty Course Materials:** Official UIU CSE 3412 Section B Fall 2026 resources (`templates/SRS-template.md`, `sad-lab-project-template/README.md`, `course/rubrics.md`, `templates/security-checklist.md`, `Week-03/assignment.md`, `Week-11/assignment.md`).
- **Standards & External Specs:** IEEE Std 830-1998; ISO/IEC/IEEE 29148:2018; OWASP Top 10 (2021); SSLCOMMERZ Payment Gateway V4 Developer API Specification (`sandbox.sslcommerz.com`); PostgreSQL 17 Documentation (Row-Level Locking & Partial Unique Indexes).
- **UI/UX Prototypes:** Live Figma Prototype ([LastCall — SAD-APJ UI Prototype](https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24)), Stitch UI Workspace ([LastCall Stitch Project](https://stitch.withgoogle.com/projects/2780855204678703474)), and `docs/04-ui/` artefacts. Jira sprint keys will be linked once published in Lab 6.

### 1.5 Overview

Sections 2–3 describe product architecture, resolved decisions (D1–D6), user classes, and external interfaces (including Next.js, Supabase, SSLCOMMERZ Sandbox V4, and the Academic Payment Simulator). Section 4 specifies all 109 uniquely numbered functional requirements across 13 feature groups. Section 5 specifies all 26 measurable non-functional requirements and the STRIDE-lite security analysis. Section 6 covers data retention, backups, legal/Bangladesh Railway restrictions, migration, and training. Appendices A–C present all editable Mermaid models & Lucidchart exports, the 135-row Requirements Traceability Matrix (RTM), glossary, and honest AI-use disclosure.

---

## 2. Overall description

### 2.1 Product perspective

LastCall replaces fragmented, unverified social-media channels (Facebook groups, WhatsApp broadcasts, informal ticket resellers) with an audited, concurrency-safe marketplace tailored to Dhaka and Bangladesh intercity transit. Food moves through in-person vendor pickup within a declared freshness window, while event tickets and intercity bus tickets move through an issuer-permitted handover vetted before publication. Issuers and operators remain the ultimate authority over transfer rules, passenger identity, and ticket redemption; SSLCOMMERZ Sandbox V4 (or the Academic Payment Simulator) provides authenticated payment outcomes.

Architecturally, LastCall is a monolithic **Next.js (App Router, TypeScript)** web application deployed on **Vercel**, communicating via server-side route handlers and server actions with **Supabase PostgreSQL 17** (transactional storage, views, triggers) and **Supabase Storage** (`public-media` and `private-evidence` buckets). Appendix A.1 (`context-dfd.mmd` and `level1-dfd.mmd`) details all external boundaries.

### 2.2 Product functions

- **Major Prototype Workflows (Must — P3/P4):**
  - **Account Access & RBAC (`UC-01`):** Salted password authentication, session timeouts, CSRF protection, public-privilege denial, and self-activated individual reseller permission.
  - **Multi-Unit Surplus Food & Dynamic Time-Decay Pricing (`UC-02`):** Commercial food listings comprising 1 or more independent `sale_units` with threshold-based `discount_rules` evaluated dynamically against `Asia/Dhaka` server time.
  - **Event Issuance & Eligibility Review (`UC-03`):** Organizer event creation, ticket submission with private evidence, Admin Eligibility Review Desk approval/rejection with mandatory reasons, canonical duplicate blocking, and `ticket_ownership_history`.
  - **Intercity Bus Tickets (`UC-08`):** Operator route/coach/seat/PNR submission, Admin Eligibility Review Desk verification of operator transfer permission, canonical duplicate blocking, and boarding-pass/counter handover; Train Tickets strictly Draft-Only due to Bangladesh Railway NID verification.
  - **Atomic Reservation & Dual-Mode Payment (`UC-05`, `UC-11`):** `SELECT ... FOR UPDATE` exclusive holds on 1..N food units or 1 event/bus ticket, frozen dynamic BDT price snapshot, SSLCOMMERZ Sandbox V4 + Academic Payment Simulator (Timely Success, Verified Decline, Hold Expiry, Webhook Replay, Late/Excess Success → Refund Review), and automated expiry/missed sweep.
  - **Fulfilment & Deadline Enforcement (`UC-06`):** Authorised food pickup and ticket/bus handover within valid windows; automatic `Missed` transition without automatic restock or refund.
- **Minor Prototype Workflows (Should — P5/P6):**
  - **Seller KYC Verification (`UC-01`):** Commercial seller verification queue (`food_business`, `event_organizer`, `bus_operator`, `individual_ticket_seller`) with private ID document uploads and admin approve/reject feedback.
  - **Multi-Faceted Discovery & `<60m` Expiring Soon (`UC-04`):** Keyword, category (`food`, `event_ticket`, `bus_ticket`), Dhaka/intercity location, price, and urgency filtering.
  - **Digital Ticket Wallet (`UC-06`):** Buyer pass view for confirmed/fulfilled Event & Bus tickets with custody chain.
  - **Notices, Verified Photo Reviews & Moderation (`UC-07`):** Confirmation notices, post-fulfilment 1–5 star photo reviews (`view_listing_reviews`), listing/post reports, admin withdrawal, and blocking `exception_cases`.
  - **Seller BI Analytics & Admin Operations Center / Demo Data Studio (`UC-07`):** Live KPIs via `view_seller_analytics`, account status governance (`active`/`suspended`/`blocked`), and curated demo data seeding/reset.
- **Optional Extensions (Could — Post-P6 / Bonus):**
  - Draft-Only Train Ticket (with Bangladesh Railway NID compliance notice), Discount Coupon, and Gift Voucher forms (`UC-08`, `UC-09`); 4-tier Personalized "For You" Recommendations, Vendor Following, Food Savings Leaderboard (`view_food_savings_leaderboard`), and Community Discussion Hub (`UC-12`).

### 2.3 User classes and characteristics

| User class | Description | Technical skill | Frequency of use |
|---|---|---|---|
| **Unauthenticated Visitor** | Explores public catalogue, `<60m` Expiring Soon rail, leaderboard, and public community threads without reserving. | Basic browser skills. | Ad-hoc / browsing. |
| **Registered Buyer** | Searches/filters offers, reserves multi-unit food or tickets, pays via dual checkout, accesses Digital Ticket Wallet, submits verified reviews, follows sellers, and posts in Community Hub. | Basic browser skills. | Daily to weekly. |
| **Individual Seller (Reseller)** | Buyer who self-activates `can_sell_individual` (`FR-USER-02`) to submit owned event or intercity bus tickets with private evidence for Eligibility Review Desk vetting and performs authorised handover. | Basic form & file upload skills. | Occasional / per unused ticket. |
| **Business Seller** | Verified commercial entity (`food_business`, `event_organizer`, or `bus_operator` via Seller KYC or designated demo account) listing multi-unit food lots with time-decay pricing, organizing events, managing bus inventory, and monitoring Seller BI analytics. | Moderate web dashboard proficiency. | Daily (closing hours) or per event/route. |
| **System Administrator** | Designated privileged account operating the Eligibility Review Desk, Seller KYC queue, Admin Operations Center (user governance, reports, blocking exceptions, refund reviews), and Demo Data Studio. | Trained in category, legal & payment policies. | Continuous / per submission or case. |

A buyer may hold `can_sell_individual = true` or an approved `seller_profiles` record without losing buyer privileges. Public registration never grants commercial business-seller or administrator privileges (`FR-USER-01`). External actors are **SSLCOMMERZ Sandbox V4**, the **Academic Payment Simulator**, and **Event/Bus Issuers**.

### 2.4 Operating environment

| Tier | Approved v0.2 Specification |
|---|---|
| **Client Devices & Viewports** | Responsive desktop (1280px+) and mobile (360px / 390px) web UI with zero horizontal page scroll (`NFR-COMP-01`). |
| **Supported Browsers** | Baseline: installed stable Google Chrome (recorded version & OS). Optional extension: stable Mozilla Firefox (`NFR-COMP-02`). |
| **Application Runtime & Hosting** | **Next.js (App Router, React, TypeScript)** deployed on **Vercel** with HTTPS (TLS 1.3) enforced; local Node.js 20+ development server. |
| **Database Engine** | **Supabase PostgreSQL 17** (ACID transactions, `SELECT ... FOR UPDATE`, CHECK constraints, partial unique indexes, relational views, PL/pgSQL audit triggers). |
| **Object Storage** | **Supabase Storage** — `public-media` bucket (public read, images) and `private-evidence` bucket (private access-controlled, images/PDF); the application accepts at most 4 MB per file because Vercel limits request bodies to 4.5 MB. |
| **Payment Gateways** | **SSLCOMMERZ Sandbox V4** (`sandbox.sslcommerz.com`) + built-in deterministic **Academic Payment Simulator**. |
| **Time Zone & Locale** | Server transaction time governs all cutoffs and hold expiries; all pickup, event, and departure schedules are stored as `TIMESTAMPTZ` and rendered in **`Asia/Dhaka` (UTC+6)** alongside Unicode support for Bangla names/locations. |

### 2.5 Design and implementation constraints

1. **Zero-Cost Academic Stack:** Hosting (Vercel Hobby/Free), database/storage (Supabase Free tier), and payment testing (SSLCOMMERZ Developer Sandbox V4 + Academic Payment Simulator) impose zero paid infrastructure cost on the 3-student team.
2. **Exact Minor-Unit Monetary Storage:** All monetary prices and amounts are stored as `BIGINT` minor units (`*_minor`, representing paisa where `100 = ৳1.00`) paired with ISO currency `CHAR(3) DEFAULT 'BDT'` to eliminate floating-point rounding drift.
3. **Real-World Multi-Unit Food vs Discrete Tickets:** A listing groups one or more independent `sale_units`. Surplus food listings support multiple independent sellable units (e.g., 4 meal boxes/lots, each lockable via `order_units`), whereas Event Ticket and Intercity Bus Ticket listings enforce exactly one discrete `sale_unit` (`FR-LIST-09`). Once `Sold`, a unit never automatically restocks (`FR-LIST-08`).
4. **Bangladesh Regulatory Constraint (Train Tickets):** Bangladesh Railway mandates passenger NID / Birth Registration verification on e-tickets and prohibits unauthorized ticket transfer. Publication of Train Tickets is strictly blocked (`FR-LIST-03`, `FR-TRANS-03`); only a Draft-Only form with a clear compliance notice is permitted (`FR-TRANS-02`).
5. **Relational & Security Discipline:** Schema maintains 3NF with parameterized SQL / safe ORM bindings (`NFR-SEC-05`), bcrypt/Argon2 password hashing (`NFR-SEC-01`), session-bound CSRF protection (`NFR-SEC-07`), and zero secrets in versioned source or client bundles (`NFR-SEC-10`).
6. **Faculty Milestone Schedule:** P3 Major 50% (26 Dec 2026), P4 Major 100% + Test Cases (31 Dec 2026), P5 Minor 50% (2 Jan 2027), P6 Complete Must & Should + Security/Go-Live (9 Jan 2027), P7 Final SRS/PDF + Defense (16 Jan 2027, 11:00 AM `Asia/Dhaka`). Numeric quality targets in Section 5 remain acceptance criteria to be measured during P4–P6 testing, not pre-claimed results.

### 2.6 Assumptions and dependencies

Full production activation beyond the academic prototype depends on commercial merchant onboarding, formal operator/issuer API agreements, legal review of consumer food-safety liability, and live payment gateway merchant credentials. In the academic prototype, synthetic fixtures, Supabase managed infrastructure, SSLCOMMERZ Sandbox V4, and the built-in Academic Payment Simulator remove external blockers while preserving production-grade invariants.

**Resolved architectural and policy decisions (D1–D6)**

All six decisions left open in SRS v0.1 have been formally resolved for the Version 0.2 architectural baseline:

| ID | Decision topic | Status | Resolved v0.2 decision |
|---|---|---|---|
| **D1** | Release boundary, multi-unit food model & category scope | **Resolved (v0.2)** | Deliver **three live major journeys**: (1) **Surplus Food Rescue** with real-world multi-unit `sale_units` & dynamic time-decay pricing, (2) **Event Tickets** with organizer issuance & custody chain, and (3) **Intercity Bus Tickets** (`Must`, `UC-08`). Keep **Train Tickets** strictly **Draft-Only** (blocked due to Bangladesh Railway NID verification) and **Coupons/Vouchers** Draft-Only. Deliver Must & Should by P6; add Could extensions cleanly without weakening core invariants. |
| **D2** | Verified decline policy & dual checkout architecture | **Resolved (v0.2)** | Preserve the **terminal-decline policy**: a verified decline closes the order as `Declined`, releases eligible `sale_units` back to `Available`, and requires acquiring a new reservation before retrying (`FR-PAY-02`, `FR-PAY-12`). Network replays return the previously recorded disposition (`FR-PAY-04`). Checkout supports **SSLCOMMERZ Sandbox V4** alongside a deterministic **Academic Payment Simulator** (`FR-PAY-14`). |
| **D3** | Refund review, missed collection & late-payment reconciliation | **Resolved (v0.2)** | Distinct verified payments arriving at/after hold expiry or after order closure/confirmation create a `refund_reviews` record (`application_disposition = 'refund_review'`) without changing order state or stealing unit allocation (`FR-PAY-08`). Missed collection, cancellation, invalidation, and refunds never automatically restock a `Sold` unit (`FR-LIST-08`, `FR-PAY-13`). Real fiat refunds remain outside the academic prototype. |
| **D4** | Handover cutoffs & eligibility verification routes | **Resolved (v0.2)** | Sales cutoff must be `<=` every unit's fulfilment deadline (`FR-LIST-06`); Event & Bus transfer deadlines must be `<=` event start or bus departure (`FR-LIST-10`). Unknown or prohibited issuer transfer permission blocks publication (`FR-VERIFY-01`, `FR-TRANS-03`), including all Bangladesh Railway train tickets. Event & Bus vetting runs through the **Admin Eligibility Review Desk** backed by `private-evidence` storage. |
| **D5** | Technology stack, hosting, quality targets & backup operation | **Resolved (v0.2)** | Adopted **Next.js (App Router, TypeScript)** on **Vercel** (HTTPS) + **Supabase PostgreSQL 17** (ACID, `SELECT ... FOR UPDATE`, views, triggers) + **Supabase Storage** (`public-media` + `private-evidence`). Baseline browser coverage: stable Chrome at 360px/390px & 1280px+ (Firefox optional). Section 5 quality metrics serve as testable P4–P6 acceptance targets; snapshot-restore consistency (`NFR-REC-02`) is Must and timed 60-min DR drill (`NFR-REC-01`) is Could. |
| **D6** | Handling upheld reports against paid sales | **Resolved (v0.2)** | Submitting a report leaves paid orders intact (`FR-ADMIN-05`). Upholding a report withdraws unsold stock (`FR-ADMIN-02`), voids unpaid holds (`FR-ADMIN-03`), and opens a blocking `exception_cases` record (`open_blocking`) for confirmed unfulfilled orders (`FR-ADMIN-06`) that prevents fulfilment (`FR-ORDER-14`) without reversing payment or erasing completed fulfilment history. Unresolved Confirmed orders still transition to `Missed` at deadline (`FR-ORDER-08`); any refund requires separate review (`UC-11`). |

---

## 3. External interface requirements

### 3.1 User interfaces

The responsive interface follows the **LastCall** visual design system (*Dhaka Night-Market Editorial × Boarding-Pass Utility* — Warm Alabaster canvas, Deep Harbor Navy primary ink, Signal Coral urgency timers, Warm Ochre transit accents, Forest Emerald verified badges; Bricolage Grotesque, Plus Jakarta Sans, and tabular JetBrains Mono) documented in the live Figma prototype ([LastCall — SAD-APJ UI Prototype](https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24)), Stitch workspace ([Project 2780855204678703474](https://stitch.withgoogle.com/projects/2780855204678703474)), and `docs/04-ui/`.

| Screen / Module | Information displayed and user actions |
|---|---|
| **Account, Sign-In & Seller KYC** | Register, sign in/out, self-activate individual reseller access (`FR-USER-02`), or apply for commercial Seller KYC (`food_business`, `event_organizer`, `bus_operator`) with private ID upload and rejection feedback. |
| **Marketplace Home & Discovery** | Live All / Food / Event / Bus filter pills, `<60m` **Expiring Soon** rail, keyword/city/area/price/sort bar, dynamic discounted BDT prices, multi-unit availability badges, perforated Event & Bus ticket-stub cards, and personalized "For You" / Leaderboard links. |
| **Listing Detail (Food / Event / Bus)** | Food: dynamic time-decay discount ladder, pickup window bar (`Asia/Dhaka`), quantity selector (1..N units), seller reputation, follow button, and verified photo reviews. Event/Bus: perforated pass header (venue or route `DHK → CXB`, coach class, seat, boarding counter), verified transfer badge, countdown to cutoff, and Reserve CTA. Expired/unavailable links show a clear unavailable state. |
| **Dual-Mode Reservation & Checkout** | Live countdown to `hold_expires_at`, frozen BDT minor-unit receipt, **Primary: SSLCOMMERZ Sandbox V4** trigger (bKash / Nagad / Rocket / Card sandbox) alongside clearly labelled **Secondary: Academic Payment Simulator** controls (Timely Success, Verified Decline, Hold Expiry, Webhook Replay, Late Success → Refund Review) plus real-time `order_events` audit trace. |
| **Buyer Orders & Digital Ticket Wallet** | Order status timeline (`Held` → `Confirmed` → `Fulfilled` / `Missed` / `Declined` / `Expired` / `Voided`), Event & Bus pass cards with immutable `ticket_ownership_history`, confirmation notices, post-fulfilment photo review form, and report action. |
| **Seller Dashboard & Listing Studio** | Real-time Seller BI KPIs (`view_seller_analytics`), multi-unit Food Lot & discount-rule editor, Event & Ticket issuance form, Intercity Bus Ticket submission with private PNR evidence, and **Draft-Only** forms for Train Tickets (displaying the Bangladesh Railway NID compliance callout), Coupons, and Gift Vouchers. |
| **Admin Eligibility Review Desk & Operations Center** | Split-pane Event/Bus eligibility queue with private evidence signed-URL preview, canonical duplicate warning, 6-point checklist, approve/reject with required reason; Seller KYC queue; user status controls (`active`/`suspended`/`blocked`); report & blocking exception triage; refund-review queue; and **Demo Data Studio** reset/seed toolbar. |
| **Community Hub & Food Savings Leaderboard** | Topic-filtered discussion feed (`food`, `events`, `bus`, `general`, `feedback`), post editor with edit-history log, asynchronous idempotent likes, nested comments, and Top-10 buyer BDT savings leaderboard. |

Primary buyer, seller, and admin journeys enforce keyboard operability, visible focus rings (`NFR-ACC-01`), semantic labels, explicit Empty/Loading/Error/Success states, and Unicode Bangla text rendering.

### 3.2 Hardware interfaces

Clients require only a standard desktop, tablet, or smartphone display (360px–4K) with keyboard or touch input. Server execution and persistent storage run on managed cloud infrastructure (Vercel serverless/edge compute and Supabase PostgreSQL/Storage); no custom barcode scanner, thermal printer, POS terminal, or GPS/IoT sensor hardware is required.

### 3.3 Software interfaces

| Interface | Technology / Version | Required exchange and contract |
|---|---|---|
| **Browser ↔ Web App** | Next.js (App Router, TypeScript) on Vercel | SSR pages and JSON REST/Server Action endpoints enforcing server-side validation (`NFR-SEC-04`), RBAC (`NFR-SEC-02`), and session-bound CSRF tokens (`NFR-SEC-07`). |
| **App ↔ Relational Store** | Supabase PostgreSQL 17 | Parameterised queries inside ACID transactions (`SELECT ... FOR UPDATE`), 33 normalized tables, partial unique indexes, RLS defense-in-depth, 4 `security_invoker` views (`view_seller_analytics`, `view_listing_reviews`, `view_food_savings_leaderboard`, `view_public_catalogue`), and PL/pgSQL audit & invariant guard triggers. |
| **App ↔ Object Storage** | Supabase Storage | Public asset uploads to `public-media` (≤ 4 MB images); access-controlled KYC IDs and ticket/PNR proofs to `private-evidence` (≤ 4 MB images/PDF) accessed solely via short-lived admin-authorized signed URLs. |
| **App ↔ Primary Payment Gateway** | **SSLCOMMERZ Sandbox V4** (`sandbox.sslcommerz.com`) | HTTPS POST transaction initialization (`/gwprocess/v4/api.php`) with frozen BDT amount and unique `tran_id`; IPN webhook receipt; mandatory server-to-server validation (`/validator/api/validationserverAPI.php`) authenticating status `VALID`, attempt reference, amount, and currency `BDT`. |
| **App ↔ Payment Test Harness** | **Academic Payment Simulator** (built-in) | Deterministic signed callback adapter sharing the exact server-side reconciliation pipeline as SSLCOMMERZ to reliably test Timely Success, Verified Decline, Hold Expiry, Webhook Replay, and Late/Excess Success → Refund Review. |
| **Future Payment Alternatives (Documented)** | **Stripe Test Mode** & **bKash Tokenized Checkout Sandbox** | Documented zero-cost production-path alternatives for international card settlement (Stripe PaymentIntents + signed webhooks) and direct Bangladesh MFS tokenization (bKash Sandbox V1.2), deferred beyond the academic prototype. |
| **App ↔ Event/Bus Issuers** | Sanctioned Manual Review Desk (Prototype) / Approved API (Future) | Prototype verifies issuer/operator transfer rules and PNR/ticket ownership evidence via the Admin Eligibility Review Desk; live operator/railway APIs remain out of scope (`Won't`). |

### 3.4 Communication interfaces

All deployed browser-to-Vercel, Vercel-to-Supabase, and Vercel-to-SSLCOMMERZ traffic runs over **HTTPS (TLS 1.3)**. Session cookies carry `Secure`, `HttpOnly`, and `SameSite=Lax` (or stricter) attributes (`NFR-SEC-11`). Browser mutations require a validated session-bound CSRF token (`NFR-SEC-07`), whereas payment gateway IPN callbacks authenticate via SSLCOMMERZ server-to-server validation API and idempotent replay handling (`FR-PAY-04`, `FR-PAY-06`). Authoritative order and notification state is persisted in-app so users recover safely after network timeouts.

---

## 4. Functional requirements

**Applicability & ID continuity.** All 84 functional requirement IDs from SRS v0.1 are preserved verbatim to maintain unbroken traceability, updated where Decisions D1–D6 resolved scope (notably multi-unit food in `FR-LIST-09`, live Intercity Bus in `FR-LIST-03`/`FR-TRANS-01`/`FR-BUS-01`/`FR-TRANS-03`, and photo-enabled verified reviews in `FR-REVIEW-01`), and extended with 25 clearly numbered v0.2 IDs (`FR-PRICE-01..03`, `FR-SELLER-01..03`, `FR-TCKT-01..02`, `FR-BUS-02..03`, `FR-PAY-14`, `FR-MAINT-01`, `FR-WALLET-01`, `FR-SEARCH-03..04`, `FR-BI-01`, `FR-ADM-01..02`, `FR-RECOM-01`, `FR-FOLLOW-01`, `FR-GAME-01`, `FR-COMM-01..04`) for a total of **109 functional requirements**. Priority indicates the academic prototype MoSCoW scope (`Must` and `Should` form P6 scope; `Could` is optional; `Won't` documents complete-system behaviour outside the prototype).

**Listing, multi-unit stock & time-decay pricing.** Every listing records seller, category, title, description, `original_price_minor`, base `sale_price_minor` (in `BDT` minor units), and a future `sales_cutoff_at` (`TIMESTAMPTZ`, displayed in `Asia/Dhaka`). Pickup start is inclusive; pickup end, transfer deadline, sales cutoff, and hold deadline are exclusive. A listing contains one or more independent `sale_units`: surplus food listings support multiple independent meal boxes/lots (`>= 1` unit, each containing `portions_per_unit`), while event-ticket and intercity-bus-ticket listings contain exactly `1` discrete `sale_unit` (`FR-LIST-09`). Food listings may attach `discount_rules` evaluated dynamically against remaining minutes before cutoff (`FR-PRICE-01..02`) and frozen at reservation time (`FR-ORDER-04`, `FR-PRICE-03`). Payment success permanently consumes each reserved unit as `Sold`; missed collection, cancellation, invalidation, and refunds never automatically restock a `Sold` unit (`FR-LIST-08`).

**Entitlement contracts & Bangladesh Railway rule.** Every entitlement enforces `transfer_deadline_at <= event_start_at` (events), `<= departure_at` (bus/train), or `<= validity_end` (merchant entitlements) (`FR-LIST-10`). Event and Intercity Bus submissions enter `Pending review` with private PNR/ticket evidence stored in `private-evidence` (`NFR-PRIV-01`) and canonical duplicate checking (`uq_canonical_ref_active_or_sold`). Unknown, prohibited, expired, duplicate, or unsupported transfer rules refuse publication (`FR-VERIFY-01`, `FR-TRANS-03`). **Train Tickets** are explicitly blocked from publication (`FR-LIST-03`) due to Bangladesh Railway NID passenger verification and saved strictly as Draft-Only (`FR-TRANS-02`).

**Dual payment, fulfilment & exceptions.** Reservations acquire pessimistic row locks (`SELECT ... FOR UPDATE`) and compute `hold_expires_at = MIN(server_now + config_hold, sales_cutoff_at)`. Checkout supports **SSLCOMMERZ Sandbox V4** and the **Academic Payment Simulator** (`FR-PAY-14`) through one idempotent server handler (`FR-PAY-04..06`). Allocation decisions use server transaction time: timely verified success strictly before `hold_expires_at` atomically marks the order `Confirmed` and its units `Sold` (`FR-PAY-01`); verified decline terminals the order as `Declined`, releases eligible stock, and requires a new reservation (`FR-PAY-02`, `FR-PAY-12`); hold expiry closes unpaid orders as `Expired` even if a provider outcome is still unknown (`FR-ORDER-13`); late or excess verified success enters `refund_reviews` without altering order state or unit allocation (`FR-PAY-08`). Upheld reports against confirmed unfulfilled sales open a blocking `exception_cases` row (`FR-ADMIN-06`, `FR-ORDER-14`) without reversing payment or altering completed fulfilment history.

### 4.1 Account access, roles & seller KYC — Major / Minor

**Description.** Protects buyer, reseller, commercial seller, and administrator actions, while providing Seller KYC vetting for commercial accounts without removing self-activated individual reseller access (`FR-USER-02`).

**Stimulus/response sequence.** A visitor registers or signs in and receives a server-validated session; buyers may self-activate individual selling or submit commercial KYC documents to `private-evidence` for administrator approval or reasoned rejection.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-AUTH-01 | The system shall create a buyer account for a previously unused email address (and unique phone number when supplied). | Must | Design, UC-01 |
| FR-AUTH-02 | The system shall reject a sign-in attempt with an incorrect password or suspended/blocked account status. | Must | Design, UC-01 |
| FR-AUTH-03 | The system shall issue an authenticated server-side session for a registered active account with valid credentials when sign-in is not throttled. | Must | Design, UC-01 |
| FR-USER-01 | The system shall deny public requests to self-grant business-seller or administrator privileges. | Must | Design, UC-01 |
| FR-USER-02 | The system shall permit a registered buyer to self-activate individual-seller access (`can_sell_individual`) on their own account for ticket/bus resale submissions. | Must | Design, UC-01 |
| FR-SELLER-01 | The system shall permit an authenticated buyer to submit a Seller KYC application specifying commercial category (`food_business`, `event_organizer`, `bus_operator`, or verified `individual_ticket_seller`), business name, and identity document stored in `private-evidence`. | Should | DBMS Reuse, UC-01 |
| FR-SELLER-02 | The system shall hold each submitted Seller KYC application in `pending` state until an administrator approves it (atomically enabling the commercial seller profile) or rejects it with a mandatory textual reason allowing revised resubmission. | Should | DBMS Reuse, UC-01, UC-07 |
| FR-SELLER-03 | The system shall restrict Seller KYC document uploads to whitelisted MIME types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, maximum 4 MB) under access-controlled private storage paths omitted from public APIs (`NFR-PRIV-01`). | Should | DBMS Reuse / Security, UC-01 |

### 4.2 Surplus food & dynamic time-decay pricing — Major

**Description.** Verified food business sellers publish multi-unit surplus food lots before a declared pickup deadline and optionally attach dynamic time-decay discount tiers that automatically lower the unit price as cutoff approaches.

**Stimulus/response sequence.** The food business enters lot metadata, unit count (`>= 1`), pickup window, suitability limit, and time-decay rules. Valid submissions publish available `sale_units`; buyers view dynamically calculated BDT prices that freeze upon reservation.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-FOOD-01 | The system shall restrict surplus food publication to verified `food_business` seller accounts. | Must | Brief / Design, UC-02 |
| FR-FOOD-02 | The system shall reject food publication when required food fields are absent or invalid, including `pickup_end_at <= NOW()` or `pickup_end_at > suitability_limit_at`, or non-positive unit/portion counts (`pickup_start_at` is auto-set at publish time when omitted). | Must | Brief / Design, UC-02 |
| FR-FOOD-03 | The system shall publish a valid multi-unit surplus food lot submitted by a verified food business seller with each independent unit initialised as `Available`. | Must | Brief / Design, UC-02 |
| FR-PRICE-01 | The system shall allow a food business seller to configure one or more time-decay `discount_rules` on a food listing, each defining a unique positive `threshold_minutes` before cutoff and a `discount_percent` within `0.00`–`100.00` whose resulting unit price stays strictly above zero and below `original_price_minor`. A rule closer to the cutoff shall carry a larger discount than a rule further from it, so the price never rises as the cutoff approaches. | Must | DBMS Reuse, UC-02 |
| FR-PRICE-02 | The system shall compute the effective per-unit food price dynamically on the server from `original_price_minor` and the active matching lowest-threshold discount rule using server time (`Asia/Dhaka`), displaying only the current live discounted price to buyers (future decay tiers hidden) without mutating historical orders. | Must | DBMS Reuse, UC-04 |
| FR-PRICE-03 | The system shall freeze the dynamically computed per-unit price and total order quote (`quoted_amount_minor`, `currency`) at reservation acquisition time (`FR-ORDER-04`) so subsequent time-decay transitions do not alter an active hold or in-flight payment. | Must | DBMS Reuse / Design, UC-05 |

### 4.3 Event tickets, organizer issuance & eligibility review — Major

**Description.** Event organizers issue structured events and serialized tickets; individual resellers and organizers submit ticket evidence to the Admin Eligibility Review Desk before catalogue publication, maintaining an immutable ownership provenance trail.

**Stimulus/response sequence.** An organizer creates an event or a seller submits ticket evidence to `private-evidence`; an administrator verifies uniqueness, validity, and issuer transfer permission before approving publication, and confirmed transfers append to `ticket_ownership_history`.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-EVENT-01 | The system shall place a complete event-ticket submission (including private ticket evidence and valid `transfer_deadline_at <= event_start_at`) in `Pending review`, hidden from public discovery. | Must | Brief / Design, UC-03 |
| FR-VERIFY-01 | The system shall refuse entitlement approval when decision evidence fails the applicable category checklist (prohibited transfer, unknown issuer policy, expired validity, missing ownership proof, or mismatched metadata). | Must | Brief / Design, UC-03 |
| FR-VERIFY-02 | The system shall publish a pending entitlement and transition its `sale_unit` to `Available` only after a current authorised administrator approval for an enabled live category (Event Ticket or Intercity Bus Ticket). | Must | Brief / Design, UC-03, UC-08 |
| FR-VERIFY-03 | The system shall record each eligibility decision (`eligibility_decisions`) with reviewer identity, server timestamp, outcome (`approved`/`rejected`), issuer source, observed status, approved handover method, and mandatory reason. | Must | Brief / Design, UC-03, UC-08 |
| FR-EVENT-03 | The system shall reject an entitlement publication when its normalised private canonical issuer-item reference (`issuer_slug`, `canonical_ref_hash`) already exists on an active (`Available`/`Held`) or previously transferred (`Sold`) unit without fresh issuer authorisation. | Must | Brief / Design, UC-03 |
| FR-TCKT-01 | The system shall allow verified `event_organizer` accounts to create structured `events` records (event name, description, venue, city/area, future `event_start_at` in `Asia/Dhaka`, status) and associate issued event tickets with them. | Must | DBMS Reuse, UC-03 |
| FR-TCKT-02 | The system shall record every verified event-ticket and intercity-bus-ticket ownership transfer atomically in an immutable provenance table (`ticket_ownership_history`: `sale_unit_id`, `from_user_id`, `to_user_id`, `order_id`, `transfer_method`, `transferred_at`). | Must | DBMS Reuse, UC-03, UC-06 |

### 4.4 Listing controls, multi-unit stock & discovery — Major / Minor

**Description.** Enforces pricing, cutoff, category-activation, and multi-unit stock invariants while providing buyers with filtered, location-aware, and `<60m` urgency discovery.

**Stimulus/response sequence.** Publication rules validate pricing, cutoffs, unit counts, and category eligibility; catalogue queries return only currently reservable stock based on server transaction time (`Asia/Dhaka`).

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-LIST-01 | The system shall reject publication unless `sale_price_minor` is strictly greater than zero and strictly below `original_price_minor` in the same currency (`BDT`). | Must | Brief / Design, UC-04 |
| FR-LIST-02 | The system shall refuse reservations at or after `sales_cutoff_at` based on server time. | Must | Brief / Design, UC-04 |
| FR-LIST-03 | The system shall permit publication in the academic prototype only for surplus food, verified event tickets, and verified intercity bus tickets, and shall block publication for train tickets (due to Bangladesh Railway NID/Birth Registration non-transferability restrictions), discount coupons, gift vouchers, and unapproved categories. | Must | Design / D1, UC-04, UC-08 |
| FR-SEARCH-01 | The system shall return only currently reservable `Published` listings possessing at least one eligible `Available` unit before `sales_cutoff_at` in the public catalogue. | Must | Brief / Design, UC-04 |
| FR-SEARCH-02 | The system shall restrict catalogue results to the category (`food`, `event_ticket`, `bus_ticket`) selected by the buyer. | Should | Brief / Design, UC-04 |
| FR-SEARCH-03 | The system shall support multi-faceted catalogue search and sorting by keyword (title/description), city/area (e.g., Dhaka neighbourhoods & intercity routes), food sub-category, price range, and sort order (nearest deadline, lowest price, highest discount). | Should | DBMS Reuse, UC-04 |
| FR-SEARCH-04 | The system shall display a dedicated "Expiring Soon / Last Chance" urgency rail highlighting currently reservable listings with 60 minutes or less remaining before `sales_cutoff_at`. | Should | DBMS Reuse, UC-04 |
| FR-COUPON-04 | The system shall display the verified restrictions and remaining rights on the detail page of a reservable merchant entitlement. | Won't | Brief / Design, UC-04 |
| FR-LIST-04 | The system shall exclude a `sale_unit` from reservable stock at or after its recorded `eligibility_expires_at`. | Must | Brief / Design, UC-04 |
| FR-LIST-05 | The system shall deny publication of other opportunities until an approved category contract is enabled. | Won't | Brief / Design, UC-09 |
| FR-LIST-06 | The system shall reject publication unless server time is strictly before `sales_cutoff_at` and `sales_cutoff_at` is no later than every included unit's `fulfilment_deadline_at`. | Must | Design, UC-04 |
| FR-LIST-07 | The system shall calculate available stock dynamically as the count of eligible `Available` `sale_units` in a `Published` listing strictly before its `sales_cutoff_at`. | Must | Design, UC-04 |
| FR-LIST-08 | The system shall permanently retain the `Sold` allocation state of a purchased `sale_unit` after missed collection, cancellation, invalidation, or any refund (never automatically restocking it). | Must | Design / D3, UC-06 |
| FR-LIST-09 | The system shall allow a surplus food listing to contain one or more independent `sale_units` (multi-unit real-world stock), while enforcing exactly one discrete `sale_unit` per event-ticket or intercity-bus-ticket listing. | Must | Design / D1, UC-02, UC-03, UC-08 |
| FR-LIST-10 | The system shall reject entitlement publication when `transfer_deadline_at` exceeds `event_start_at` (events), `departure_at` (bus/train), or validity end (merchant entitlements). | Must | Design / D4, UC-03, UC-08 |

### 4.5 Atomic reservation, dual payment & automated expiry — Major

**Description.** Guarantees concurrency-safe exclusive unit allocation via PostgreSQL `SELECT ... FOR UPDATE`, freezes dynamic BDT quotes, processes dual-mode sandbox payments idempotently, and reclaims abandoned holds automatically.

**Stimulus/response sequence.** Buyer reserves 1..N available food units or 1 ticket unit and initiates checkout via SSLCOMMERZ Sandbox V4 or the Academic Payment Simulator; server validates callbacks against stored attempts and server transaction time before confirming, declining, expiring, or routing unapplied funds to refund review.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-ORDER-01 | The system shall grant at most one active hold (`active_hold_order_id`) on any individual `sale_unit` at any instant using database-level pessimistic locking (`SELECT ... FOR UPDATE`) and constraints, while permitting independent concurrent holds on separate available units of a multi-unit food listing. | Must | Brief / Design, UC-05 |
| FR-ORDER-02 | The system shall set `hold_expires_at` to the earlier of acquisition server time plus the configurable hold duration (proposed default: 10 minutes, adjustable via `NFR-MNT-01`) and `sales_cutoff_at`. | Must | Brief / Design, UC-05 |
| FR-ORDER-03 | The system shall release every `sale_unit` locked by an expired unpaid hold back to `Available` when that unit remains otherwise eligible and before cutoff. | Must | Brief / Design, UC-05 |
| FR-ORDER-04 | The system shall bind `orders.quoted_amount_minor` and `order_units.unit_price_minor` to the effective listing price (including any active time-decay discount) and currency (`BDT`) at reservation time. | Must | Brief / Design, UC-05 |
| FR-ORDER-05 | The system shall reject any attempt by a seller to reserve their own listing. | Must | Brief / Design, UC-05 |
| FR-PAY-01 | The system shall atomically confirm an order (`Confirmed`) and mark all its reserved `sale_units` as `Sold` on verified payment success only while the order is `Held`, every unit remains eligible and allocated to that hold, and server transaction time is strictly before `hold_expires_at`. | Must | Brief / Design, UC-05 |
| FR-PAY-02 | The system shall terminally close an active unpaid `Held` order as `Declined` when its payment attempt returns a verified decline. | Must | Brief / Design / D2, UC-05 |
| FR-PAY-03 | The system shall refuse initiation of a payment attempt unless the order is `Held` and server time is strictly before `hold_expires_at`. | Must | Brief / Design, UC-05 |
| FR-PAY-04 | The system shall return the previously recorded `application_disposition` (`ignored_replay`) on any replay of an already verified provider outcome without duplicating confirmation or stock updates. | Must | Brief / Design, UC-05 |
| FR-PAY-05 | The system shall initiate at most one provider payment attempt for the same checkout `idempotency_key`. | Must | Brief / Design, UC-05 |
| FR-PAY-06 | The system shall reject any incoming payment outcome that fails source authentication (SSLCOMMERZ server-to-server validation API; for the simulator, the signed-in buyer's or an admin's session with a CSRF token) or does not match the stored attempt reference, `amount_minor`, and currency (`BDT`). | Must | Brief / Design, UC-05 |
| FR-PAY-07 | The system shall record each payment attempt (`payment_attempts`) with provider, idempotency key, transaction reference, status (`pending`/`succeeded`/`failed`/`expired`), and disposition against its order. | Must | Brief / Design, UC-05 |
| FR-PAY-08 | The system shall record any distinct unapplied verified successful payment (late at/after expiry, after decline/voiding, or excess after confirmation) in `refund_reviews` (`application_disposition = 'refund_review'`) without changing the order state or unit allocation. | Must | Brief / Design / D3, UC-11 |
| FR-PAY-12 | The system shall require acquiring a new reservation before initiating another payment attempt following a verified decline (prohibiting reuse of a declined order or expired hold deadline). | Must | Design / D2, UC-05 |
| FR-PAY-14 | The system shall provide dual-mode sandbox checkout supporting **SSLCOMMERZ Sandbox V4** as a single primary hosted-gateway CTA (gateway init, `POST`-only fail/cancel mutation, IPN JSON callback, server-to-server validation API redirecting confirmed browser returns to `/orders/[id]/success`) alongside a clearly labelled, collapsed-by-default deterministic **Academic Payment Simulator** (gated to `ENABLE_PAYMENT_SIMULATOR=true` or Admin role; HTTP `403 SIMULATOR_DISABLED` otherwise) exercising Timely Success, Verified Decline, Hold Expiry, Webhook Replay, and Late/Excess Success → Refund Review through the identical server-side state machine. | Must | DBMS Reuse / D2, UC-05 |
| FR-ORDER-09 | The system shall release every `sale_unit` of a `Declined` unpaid order back to `Available` when the unit remains otherwise eligible before cutoff. | Must | Brief / Design, UC-05 |
| FR-ORDER-11 | The system shall grant a reservation (`Held`) to an eligible signed-in buyer when the requested quantity of units (`1..N` for food, `1` for event/bus) is `Available` strictly before cutoff. | Must | Brief / Design, UC-05 |
| FR-ORDER-13 | The system shall mark an unpaid `Held` order `Expired` at `hold_expires_at` even if an associated payment attempt still has an unresolved (`pending`) provider outcome, marking that attempt locally `expired`. | Must | Design, UC-05 |
| FR-MAINT-01 | The system shall execute an idempotent transactional expiry sweep (`runMaintenanceSweep`) via `/api/cron/maintenance` (daily `GET` from Vercel Cron with the `CRON_SECRET` bearer token, or `POST` with that token or an Admin session) and cooldown-guarded opportunistic runs (`runOpportunisticMaintenanceSweep`) started by normal page and API requests, so holds lapse on time between daily runs, that marks unpaid holds past `hold_expires_at` as `Expired` (releasing eligible units), marks past-cutoff published listings as `Expired`, and marks unfulfilled `Confirmed` orders past `fulfilment_deadline_at` as `Missed`. | Must | DBMS Reuse / Design, UC-04, UC-05, UC-06 |

### 4.6 Collection, handover & Digital Ticket Wallet — Major / Minor

**Description.** Confirms lawful food pickup or authorised Event/Bus ticket handover within valid windows, blocks fulfilment when an exception case is open, and surfaces confirmed/fulfilled passes in the Buyer Digital Ticket Wallet.

**Stimulus/response sequence.** An authorised actor records pickup or handover before deadline; the order transitions to `Fulfilled` (and ticket custody appends to `ticket_ownership_history`). Passing the deadline transitions unfulfilled orders to `Missed` without restocking or automatic refunds.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-ORDER-06 | The system shall accept collection confirmation of a `Confirmed` food order anytime strictly before `pickup_end_at` (deadline-only pickup, with no blocking start-time gate). | Must | Brief / Design, UC-06 |
| FR-EVENT-02 | The system shall accept fulfilment of a `Confirmed` event-ticket order only via the approved handover method while issuer eligibility remains current and server time is strictly before `transfer_deadline_at`. | Must | Brief / Design, UC-06 |
| FR-ORDER-07 | The system shall restrict fulfilment confirmation strictly to the authorised actor for the approved channel (listing seller for food pickup; authorised seller/transfer party or admin verifier for ticket/bus handover). The seller shall enter the handover code shown only to the buyer on the order, which proves that the buyer is present; an admin verifier is exempt. | Must | Brief / Design, UC-06 |
| FR-ORDER-08 | The system shall mark any `Confirmed` unfulfilled order `Missed` at `fulfilment_deadline_at`, including when a blocking exception case is open. | Must | Brief / Design / D6, UC-06 |
| FR-ORDER-12 | The system shall record a `Confirmed` order as `Fulfilled` (capturing `fulfilled_at`, `fulfilled_by`, and `fulfilment_method`) upon accepted collection or authorised handover. | Must | Brief / Design, UC-06 |
| FR-ORDER-14 | The system shall reject fulfilment confirmation while an `open_blocking` exception case linked to that order remains unresolved. | Should | Design / D6, UC-06 |
| FR-PAY-13 | The system shall retain the recorded verified payment outcome when an order transitions to `Missed` without initiating an automatic refund or restocking the unit (`FR-LIST-08`). | Must | Design / D3, UC-06 |
| FR-WALLET-01 | The system shall provide signed-in buyers with a **Digital Ticket Wallet** displaying their `Confirmed` and `Fulfilled` Event Ticket and Intercity Bus Ticket passes (event/route, venue/boarding counter, seat/class, approved handover status, and chronological `ticket_ownership_history`). | Should | DBMS Reuse / Design, UC-06 |

### 4.7 Notices, fraud reports & verified reviews — Minor

**Description.** Notifies buyers of confirmations, governs abuse/fraud reporting with non-destructive paid-order exception handling, and collects post-fulfilment verified buyer reviews with optional photos.

**Stimulus/response sequence.** Confirmation inserts a buyer notification; signed-in users may file reports (never on their own items); administrators uphold or dismiss reports; purchasing buyers may submit one verified photo review after fulfilment.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-NOTIFY-01 | The system shall create and display an in-app notification (`notifications`) to the purchasing buyer when an order transitions to `Confirmed` (and upon major handover/exception updates). | Should | Brief / Design, UC-07 |
| FR-ADMIN-01 | The system shall record a signed-in user's listing (or community post) report (`reports`) with target reference, reporter, reason, and server submission time, blocking self-reporting. | Should | Brief / Design, UC-07 |
| FR-ADMIN-02 | The system shall withdraw affected unsold `sale_units` (`Unavailable`) and mark the listing `Withdrawn` when an administrator upholds a listing fraud report. | Should | Brief / Design, UC-07 |
| FR-ADMIN-03 | The system shall void (`Voided`) any unpaid `Held` order attached to a withdrawn or invalidated unit. | Should | Brief / Design, UC-07 |
| FR-ADMIN-05 | The system shall preserve the order and payment states of a `Confirmed` or `Fulfilled` sale when a listing report is merely submitted. | Should | Design / D6, UC-07 |
| FR-ADMIN-06 | The system shall open an `exception_cases` record (`open_blocking` for `Confirmed` unfulfilled orders; audit-linked for `Fulfilled` orders without erasing fulfilment history) for each paid sale affected by an upheld listing report. | Should | Design / D6, UC-07 |
| FR-REVIEW-01 | The system shall accept at most one verified buyer review (`reviews`: 1–5 star rating, optional text, and optional photo stored in `public-media`) per `Fulfilled` order exclusively from its purchasing account, exposed on listing and seller views via `view_listing_reviews`. | Should | Brief / DBMS Reuse, UC-07 |

### 4.8 Intercity bus tickets (Major — Live) & train tickets (Draft-Only — NID Blocked)

**Description.** Promotes **Intercity Bus Tickets** into the third live major prototype workflow under strict operator transfer verification, while keeping **Train Tickets** explicitly Draft-Only due to Bangladesh Railway's statutory NID passenger verification rule.

**Stimulus/response sequence.** For Intercity Bus Tickets, a verified bus operator or individual reseller submits complete coach/route/seat details and private PNR evidence; the Admin Eligibility Review Desk checks operator transfer permission and canonical uniqueness before publishing; buyers reserve, pay, and complete boarding-pass/counter handover. For Train Tickets, sellers may save a draft record with an explicit compliance banner explaining why live publication is blocked.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-TRANS-01 | The system shall create and save an intercity bus-ticket record (`bus_ticket_details`) capturing operator name, coach number, origin city, destination city, boarding point, departure timestamp (`Asia/Dhaka`), coach class (`AC Business`, `AC Sleeper`, `AC Economy`, `Non-AC Chair`), seat number, transfer deadline, and private PNR/booking reference. | Must | Brief / D1, UC-08 |
| FR-BUS-01 | The system shall accept an intercity bus-ticket listing into `Pending review` only when all required bus fields, valid pricing (`FR-LIST-01`), private PNR/ownership evidence (`private-evidence`), and `transfer_deadline_at <= departure_at` (`FR-LIST-10`) are present and valid. | Must | Brief / D1, UC-08 |
| FR-BUS-02 | The system shall enforce canonical duplicate blocking (`issuer_slug`, `canonical_ref_hash` via `uq_canonical_ref_active_or_sold`) across active, held, and sold bus tickets and require Admin Eligibility Review Desk verification of operator transfer permission before publishing the bus ticket. | Must | Design / D1, UC-08 |
| FR-BUS-03 | The system shall accept fulfilment of a `Confirmed` intercity bus-ticket order only via the approved boarding-pass handover or operator-counter transfer channel while eligibility remains current and server time is strictly before `transfer_deadline_at`, recording transfer custody in `ticket_ownership_history`. | Must | Design / D1, UC-06, UC-08 |
| FR-TRANS-03 | The system shall reject travel eligibility approval whenever the operator or issuing authority does not permit passenger transfer for the supplied booking—enforced both for prohibited/unknown-policy bus fixtures and for all Bangladesh Railway train tickets where mandatory passenger NID verification prohibits transfer without an official railway reassignment API. | Must | Brief / D1 / D4, UC-08 |
| FR-TRANS-02 | The system shall allow a seller to save a **Draft-Only** train-ticket record in `draft_entitlement_details` containing route, train service, class, and passenger restriction fields, displaying a clear compliance notice that Bangladesh Railway e-tickets require passenger NID / Birth Registration matching and cannot be published live. | Could | Brief / D1, UC-08 |
| FR-TRAIN-01 | The system shall accept a train-ticket listing for live eligibility review and publication only when an authorised railway passenger-reassignment mechanism exists (blocked in the academic prototype per `FR-LIST-03`). | Won't | Brief / D1, UC-08 |

### 4.9 Coupons, vouchers and other entitlements — Draft-Only / Complete System

**Description.** Supports saving Draft-Only coupon and gift-voucher records in the prototype (`Could`), while retaining full merchant-entitlement eligibility specifications for the complete proposed system (`Won't`).

**Stimulus/response sequence.** Sellers enter coupon or voucher benefit fields into `draft_entitlement_details`; prototype publication remains blocked under `FR-LIST-03`.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-COUPON-01 | The system shall save a Draft-Only coupon listing (`draft_entitlement_details`) with benefit type/value, eligibility, expiry, minimum spend, and single/multi-use fields without permitting publication. | Could | Brief / Design, UC-09 |
| FR-COUPON-02 | The system shall flag a duplicate issuer and canonical reference among active merchant listing submissions. | Won't | Brief / Design, UC-09 |
| FR-COUPON-03 | The system shall accept a coupon for review only when its single-use or multiple-use terms are recorded. | Won't | Brief / Design, UC-09 |
| FR-VOUCHER-01 | The system shall save a Draft-Only gift voucher (`draft_entitlement_details`) with denomination, expiry, and evidenced balance or use limit without permitting publication. | Could | Brief / Design, UC-09 |
| FR-VOUCHER-02 | The system shall refuse voucher approval when required issuer-backed remaining balance or permitted uses are unknown or exhausted. | Won't | Brief / Design, UC-09 |
| FR-PASS-01 | The system shall accept a digital pass listing for review only when its issuer, included rights, and validity windows are recorded. | Won't | Brief / Design, UC-09 |

### 4.10 External transfer, invalidation and redemption — Complete System (`Won't`)

**Description.** Complete-system specifications for automated external issuer transfer, cancellation, and partial-redemption webhooks (deferred outside the academic prototype; prototype admin withdrawal and manual handover are governed by §4.3, §4.6, §4.7, and §4.8).

**Stimulus/response sequence.** External issuers emit authenticated transfer, invalidation, or redemption events; the platform updates eligibility, voids unpaid holds, opens paid-order exception cases, and notifies affected buyers.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-TRANSFER-01 | The system shall block completion when an external issuer's approved transfer channel cannot establish current eligibility. | Won't | Brief / Design, UC-10 |
| FR-TRANSFER-02 | The system shall record confirmed external travel or merchant delivery only for the approved method with issuer evidence linked to that paid order. | Won't | Brief / Design, UC-10 |
| FR-TRANSFER-03 | The system shall withdraw an affected unsold unit when authoritative external cancellation or invalidation makes it ineligible. | Won't | Brief / Design, UC-10 |
| FR-TRANSFER-04 | The system shall open an exception case when authoritative external invalidation affects a confirmed unfulfilled order. | Won't | Brief / Design, UC-10 |
| FR-COUPON-05 | The system shall record a redemption status change only from approved issuer evidence linked to the entitlement. | Won't | Brief / Design, UC-10 |
| FR-VOUCHER-03 | The system shall apply the same issuer redemption event at most once to the recorded balance or use count. | Won't | Brief / Design, UC-10 |
| FR-NOTIFY-03 | The system shall notify the buyer when authorised delivery of a merchant entitlement completes. | Won't | Brief / Design, UC-10 |
| FR-TRANSFER-05 | The system shall void an unpaid hold when authoritative external invalidation makes its unit ineligible. | Won't | Brief / Design, UC-10 |
| FR-TRANS-04 | The system shall record issuer-accepted external travel cancellation or invalidation against the affected unit. | Won't | Brief / Design, UC-10 |
| FR-NOTIFY-02 | The system shall notify the buyer when their travel order receives an authoritative external transfer, cancellation, or expiry update. | Won't | Brief / Design, UC-10 |

### 4.11 Disputes, real refunds and reconciliation — Complete System (`Won't`)

**Description.** Complete-system rules for participant-opened disputes, real-money gateway refund execution, and concurrent refund-cap reservation (prototype records unapplied funds in `refund_reviews` via `FR-PAY-08` without moving real money).

**Stimulus/response sequence.** An authorised participant opens a dispute or an administrator approves a refund; the system enforces unrefunded balance caps and reconciles verified provider outcomes idempotently.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-ADMIN-04 | The system shall record an order dispute from an authorised participant with source reason and order reference. | Won't | Brief / Design, UC-11 |
| FR-PAY-09 | The system shall initiate an approved real-money refund against its original payment up to the verified unrefunded amount. | Won't | Brief / Design, UC-11 |
| FR-PAY-10 | The system shall record the verified provider outcome for an existing refund without creating another refund on replay. | Won't | Brief / Design, UC-11 |
| FR-ORDER-10 | The system shall mark a `Confirmed` or `Missed` unfulfilled order `Cancelled` after an authorised cancellation decision while refusing cancellation of `Fulfilled` orders. | Won't | Brief / Design, UC-11 |
| FR-NOTIFY-04 | The system shall notify the buyer when an approved refund reaches a verified terminal outcome. | Won't | Brief / Design, UC-11 |
| FR-PAY-11 | The system shall reserve the unrefunded amount against concurrent pending refund requests. | Won't | Brief / Design, UC-11 |

### 4.12 Seller BI analytics & Admin Operations Center — Minor

**Description.** Exposes real-time database-view business intelligence for verified sellers and centralized operations/governance tooling (including curated academic demo data management) for administrators.

**Stimulus/response sequence.** A seller opens the dashboard to inspect live KPIs from `view_seller_analytics`; an administrator manages account statuses, queues, and Demo Data Studio resets in the Operations Center.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-BI-01 | The system shall provide verified sellers with a real-time Business Intelligence dashboard backed by PostgreSQL view `view_seller_analytics` showing total revenue (BDT), active listings, units rescued/sold, completed orders, and average verified rating (with clean zero-state defaults for new sellers). | Should | DBMS Reuse, UC-02, UC-03, UC-08 |
| FR-ADM-01 | The system shall provide an **Admin Operations Center** displaying live platform KPIs, Seller KYC and Eligibility Review Desk queues, report/exception/refund-review queues, and user account governance controls (`active`, `suspended`, `blocked`) that immediately revoke sessions and block sign-in for suspended or blocked accounts. | Should | DBMS Reuse, UC-07 |
| FR-ADM-02 | The system shall provide an administrator-only **Demo Data Studio** capable of creating fresh Bangladesh-wide demo listings (`create_demo_data`: `is_demo = true` food lots, event & bus tickets), refreshing demo timers (`seed_demo`), and clearing demo data (`clear_demo_data`) in strict FK order without touching non-demo listings or altering database schema migrations. | Should | DBMS Reuse / Lab Guideline, UC-07 |

### 4.13 Personalized discovery, social & Community Hub — Optional (`Could`)

**Description.** Reconciles all consumer-engagement and community features from the prior DBMS *LastCall* system as optional `Could` enhancements built on the unified PostgreSQL schema.

**Stimulus/response sequence.** Buyers explore personalized "For You" feeds, follow trusted vendors, view cumulative BDT savings on the leaderboard, and participate in topic-tagged community discussions with likes, nested comments, and edit histories.

| ID | Requirement | Priority | Basis / use case |
|---|---|---|---|
| FR-RECOM-01 | The system shall provide signed-in buyers with a personalized "For You" recommendation feed ranking up to 12 currently reservable listings using a 4-tier heuristic (4 = Followed Seller, 3 = Saved `user_preferences`, 2 = Historical Completed Purchases, 1 = City/Area Proximity), tie-broken by nearest `sales_cutoff_at`. | Could | DBMS Reuse, UC-04 |
| FR-FOLLOW-01 | The system shall allow signed-in buyers to follow and unfollow verified sellers (`followed_sellers` composite primary key `(follower_id, seller_id)`), surfacing followed sellers in discovery and recommendations. | Could | DBMS Reuse, UC-04, UC-12 |
| FR-GAME-01 | The system shall render a public **Food Savings Leaderboard** backed by PostgreSQL view `view_food_savings_leaderboard` ranking the top 10 buyers by cumulative BDT saved (`SUM(original_price_minor - unit_price_minor)`) across fulfilled surplus food purchases, alongside a live Bangladesh-wide footer impact strip (`getImpactStats()`, 60s `unstable_cache` with on-demand `impact-stats` tag revalidation on payment/fulfilment/cancel) aggregating `confirmed` and `fulfilled` meals rescued and total BDT saved. | Could | DBMS Reuse, UC-04, UC-12 |
| FR-COMM-01 | The system shall allow signed-in users to publish **Bangladesh Community Hub** posts (`community_posts`) categorized by topic (`food`, `events`, `bus`, `general`, `feedback`) with optional JPEG/PNG/WebP image attachments (`<= 4 MB`, magic-byte validated) stored in `public-media`. | Could | DBMS Reuse, UC-12 |
| FR-COMM-02 | The system shall support idempotent post liking (`community_likes` composite primary key `(post_id, user_id)`) and nested threaded replies (`community_comments` self-referential `parent_id`) with optional JPEG/PNG/WebP image attachments (`image_url`, stored in `public-media/community-comments`) on community posts and replies. | Could | DBMS Reuse, UC-12 |
| FR-COMM-03 | The system shall preserve prior post revisions in `community_post_edits` whenever an author edits a community post, marking the post `is_edited = true` and allowing revision inspection. | Could | DBMS Reuse, UC-12 |
| FR-COMM-04 | The system shall permit post authors or administrators to delete community posts (cascading to comments, likes, and edit history via foreign-key `ON DELETE CASCADE`) and permit signed-in users to report abusive posts to the moderation queue (`FR-ADMIN-01`). | Could | DBMS Reuse, UC-07, UC-12 |

---

## 5. Non-functional requirements

All targets below are **proposed acceptance criteria** aligned with Decision D5 (not claimed as executed results in this specification revision). Test reports in `docs/06-testing/` must record hardware, Vercel/Supabase region, build hash, browser version, dataset size, and measurement methodology.

| Evaluation | Proposed acceptance scope and measurement method |
|---|---|
| **Catalogue performance** | Measure client request-to-complete-response latency over 500 requests, 20 concurrent clients, and 1,000 synthetic listings (including category/location filters and dynamic pricing); nearest-rank p95 `<= 2 s`, zero failed requests. Repeating at 5,000 listings is `Could` (`NFR-SCALE-01`). |
| **Availability** | 120 catalogue HTTP probes, one per minute across a scheduled two-hour evaluation window; HTTP 200 with valid catalogue structure within 5 seconds counts as success; at least 119/120 successes (`>= 99%`). |
| **Usability** | Four consenting first-time pilot participants each complete an unaided find-and-reserve task (food or bus/event offer); record individual completion times, errors, and completions (`>= 3/4` within 3 minutes each). |
| **Browser coverage** | Baseline: installed stable Google Chrome at 360px/390px mobile and 1280px desktop CSS-pixel widths (zero clipped controls, zero horizontal scroll). Firefox at both widths is `Could` (`NFR-COMP-02`). |
| **Backup & recovery** | Isolated snapshot-and-restore integrity check (`NFR-REC-02`) is `Must`. Timed 60-minute recovery / 24-hour RPO drill (`NFR-REC-01`) is `Could`. |

| ID | Category | Requirement |
|---|---|---|
| NFR-PERF-01 | Performance | The system shall complete catalogue requests (including dynamic time-decay price evaluation and filters) with nearest-rank p95 latency at most 2 seconds under the 500-request, 20-client, 1,000-listing profile above. |
| NFR-SEC-01 | Security | The system shall store every account password solely as a uniquely salted adaptive bcrypt (cost >= 10) or Argon2 hash. |
| NFR-SEC-02 | Security | The system shall deny every protected action outside the caller's server-verified role and object ownership permissions. |
| NFR-SEC-03 | Security | The system shall throttle sign-in attempts for an account identifier (`login_attempts`) after five failed attempts within a rolling five-minute window until the oldest failure exits that window. |
| NFR-PRIV-01 | Privacy | The system shall omit private KYC documents, ticket/PNR codes, `private_evidence` storage paths, and canonical reference hashes from every unauthenticated or unauthorised listing/API response. |
| NFR-REL-01 | Reliability | The system shall leave zero partial order confirmations or orphaned holds when an error interrupts application of a verified payment prior to PostgreSQL transaction commit. |
| NFR-AVL-01 | Availability | The system shall return a valid catalogue response for at least 119 of 120 scheduled one-minute probes across the two-hour demonstration window. |
| NFR-USE-01 | Usability | The system shall enable at least three of four first-time pilot participants to discover and reserve the specified eligible offer unaided within three minutes each. |
| NFR-ACC-01 | Accessibility | The system shall allow completion of catalogue discovery, reservation, and checkout using only a keyboard with a visible focus indicator on every interactive control. |
| NFR-MNT-01 | Maintainability | The system shall support changing the default hold duration (e.g., 10 minutes to 5 minutes) via a single configuration setting (`app_settings` / environment config) without modifying reservation transaction logic. |
| NFR-COMP-01 | Compatibility | The system shall support discovery, reservation, and dual-mode checkout without clipped controls or horizontal page scrolling in stable Chrome at 360px/390px and 1280px CSS-pixel widths. |
| NFR-INT-01 | Data integrity | The system shall preserve at most one confirmed purchase (`sold_order_id`) per `sale_unit` across concurrent checkout or webhook races. |
| NFR-INT-02 | Data integrity | The Supabase PostgreSQL 17 schema shall enforce database-level CHECK constraints (valid price bounds, draft-only Train/Coupon/Voucher block, pickup/transfer windows, discount 0–100%, rating 1–5), partial unique indexes (`uq_canonical_ref_active_or_sold`, `uq_payment_attempts_single_applied_per_order`), domain guard triggers (sold-unit immutability, cutoff `<=` fulfilment deadline, no self-reservation, post-fulfilment-only reviews), and PL/pgSQL audit triggers logging JSONB diffs to `audit_logs` on `listings`, `sale_units`, and `seller_profiles` updates. |
| NFR-REC-01 | Recovery — Could | The system shall restore a consistent dataset with no more than 24 hours of data loss within 60 minutes during an isolated disaster-recovery drill. |
| NFR-AUD-01 | Accountability | The system shall retain an attributable, timestamped state-change record (`order_events`) for every order lifecycle transition. |
| NFR-SCALE-01 | Scalability — Could | The system shall satisfy `NFR-PERF-01`'s 2-second p95 latency target with 5,000 synthetic listings while returning accurate filtered results. |
| NFR-SEC-04 | Security | The system shall validate and reject malformed, oversized, wrong-type, or out-of-range inputs server-side before modifying persisted records. |
| NFR-SEC-05 | Security | The system shall execute 100% of database operations via parameterised queries or safe ORM bindings with zero string-interpolated SQL. |
| NFR-SEC-06 | Security | The system shall render all untrusted user text (listing titles, reviews, community posts/comments) with context-appropriate output encoding preventing script execution. |
| NFR-SEC-07 | Security | The system shall reject any cookie-authenticated state-changing request lacking a valid session-bound CSRF token (including logout, reservation, checkout, KYC, and moderation). |
| NFR-SEC-08 | Security | The system shall expire authenticated sessions server-side at or after 15 minutes of inactivity or 8 hours from sign-in, whichever occurs first. |
| NFR-SEC-09 | Security | The system shall revoke the active session record in `sessions` immediately upon logout so subsequent replay of its token is denied. |
| NFR-SEC-10 | Security | The system shall keep plaintext passwords, session secrets, `SUPABASE_SERVICE_ROLE_KEY`, and SSLCOMMERZ store passwords out of Git history, client bundles, error responses, and logs. |
| NFR-SEC-11 | Security | The system shall set `Secure`, `HttpOnly`, and `SameSite=Lax` (or `Strict`) on all session cookies in HTTPS deployments. |
| NFR-REC-02 | Backup integrity | The system shall reproduce exact order, payment, unit-allocation, and custody invariants with zero orphaned foreign keys when restoring a database snapshot into an isolated PostgreSQL instance. |
| NFR-COMP-02 | Compatibility — Could | The system shall pass `NFR-COMP-01`'s flow and responsive layout checks in stable Firefox at 360px/390px and 1280px CSS-pixel widths. |

Provider callbacks (SSLCOMMERZ IPN / signed Simulator events) authenticate through source verification and idempotent replay checks (`FR-PAY-04`, `FR-PAY-06`) rather than browser CSRF cookies.

### 5.1 Security and privacy (STRIDE-lite)

| Use case | Threat (S/T/R/I/D/E) | Mitigation | Requirement ID |
|---|---|---|---|
| UC-01 Account access & sessions | **S** — credential stuffing or abandoned session hijack | Adaptive bcrypt/Argon2 hashes, rolling 5-in-5m throttle, 15m idle / 8h absolute session expiry, logout revocation, `HttpOnly`/`Secure`/`SameSite` cookies. | NFR-SEC-01, NFR-SEC-03, NFR-SEC-08, NFR-SEC-09, NFR-SEC-11 |
| UC-03 / UC-08 Bus & Train eligibility | **T** — forged PNR, duplicate ticket resale, or illegal BD Railway NID ticket transfer | Canonical hash partial unique index (`uq_canonical_ref_active_or_sold`), Admin Eligibility Review Desk verification, strict Train publication block. | FR-EVENT-03, FR-BUS-02, FR-LIST-03, FR-TRANS-03, NFR-INT-02 |
| UC-02 / UC-05 Pricing & Dual Checkout | **T** — client tampers with time-decay price, quantity, or IPN outcome | Server-side dynamic calculation & frozen quote (`quoted_amount_minor`), `SELECT ... FOR UPDATE`, SSLCOMMERZ server-to-server validation API & amount/currency matching. | FR-PRICE-02, FR-PRICE-03, FR-ORDER-04, FR-PAY-04, FR-PAY-06 |
| UC-06 Fulfilment & Custody | **R** — seller or buyer disputes food pickup or ticket/bus handover | Attributable `order_events`, immutable `ticket_ownership_history`, and PL/pgSQL `audit_logs` triggers. | FR-TCKT-02, NFR-AUD-01, NFR-INT-02 |
| UC-01 KYC & UC-03/08 Private Evidence | **I** — public user downloads vendor NID or bus PNR proof | Segregated `private-evidence` Supabase bucket, strict RBAC, signed short-lived admin URLs, redaction from all public responses. | FR-SELLER-03, NFR-SEC-02, NFR-PRIV-01 |
| UC-01 Sign-in & UC-05 Holds | **D** — brute-force sign-in or inventory hoarding | Rolling login throttle (`login_attempts`), bounded hold timer (`FR-ORDER-02`), no self-reservation (`FR-ORDER-05`), automatic expiry sweep (`FR-MAINT-01`). | NFR-SEC-03, FR-ORDER-02, FR-ORDER-05, FR-MAINT-01 |
| UC-07 Moderation & Admin Ops | **E** — buyer invokes admin/KYC/withdrawal endpoints | Public privilege-grant denial (`FR-USER-01`), server-side RBAC on every route (`NFR-SEC-02`), CSRF token enforcement (`NFR-SEC-07`). | FR-USER-01, NFR-SEC-02, NFR-SEC-07 |
| UC-01–UC-12 All user inputs | **T / E** — SQL injection or stored XSS via listings/reviews/forum | Server-side schema validation, parameterised queries, context-safe output encoding, secret isolation. | NFR-SEC-04, NFR-SEC-05, NFR-SEC-06, NFR-SEC-10 |

---

## 6. Other requirements

### 6.1 Data retention and privacy

Order records, payment attempts, refund reviews, eligibility decisions, `ticket_ownership_history`, and `audit_logs` are retained for auditability and accounting integrity. Private verification artefacts (KYC IDs, PNR proofs) are isolated in `private-evidence` and never duplicated into public tables or logs. The academic prototype uses exclusively synthetic accounts, synthetic PNRs/ticket codes, and test-mode gateway credentials—never real passenger NID numbers, live bank cards, or real merchant tax documents.

### 6.2 Backup and recovery

Supabase PostgreSQL 17 transactional data and storage metadata form the recovery boundary. Access to database backups and service-role keys is restricted to project administrators. Isolated snapshot restoration and referential/allocation invariant verification (`NFR-REC-02`) are required for prototype validation; the timed 60-minute recovery / 24-hour RPO drill (`NFR-REC-01`) remains optional (`Could`).

### 6.3 Legal, food-safety & Bangladesh Railway compliance

- **Surplus food safety:** Commercial food sellers remain solely responsible for food hygiene, safe storage, and accurate `suitability_limit_at` declarations prior to pickup; LastCall acts strictly as a transactional marketplace intermediary.
- **Event & Intercity Bus transfers:** Publication requires documented issuer/operator transfer permission verified through the Admin Eligibility Review Desk (`FR-VERIFY-01`, `FR-BUS-02`).
- **Bangladesh Railway NID compliance:** Because Bangladesh Railway e-tickets legally enforce passenger NID / Birth Registration matching and lack an authorised transfer API, Train Tickets cannot be published or traded in LastCall v0.2 (`FR-LIST-03`, `FR-TRANS-03`).
- **Sandbox financial disclaimer:** All academic checkout transactions operate exclusively on **SSLCOMMERZ Sandbox V4** or the built-in **Academic Payment Simulator**; no real fiat currency is debited or settled.

### 6.4 Data migration and schema deployment

LastCall v0.2 starts from a clean, versioned **Supabase PostgreSQL 17** migration sequence located in `src/supabase/`:
1. `migrations/0001_lastcall_core.sql` — 33 normalized tables (`app_settings` + core domain tables), `BIGINT *_minor` pricing, CHECK constraints, partial unique indexes, and RLS defense-in-depth.
2. `migrations/0002_views_and_triggers.sql` — 4 `security_invoker` views (`view_seller_analytics`, `view_listing_reviews`, `view_food_savings_leaderboard`, `view_public_catalogue`), JSONB audit triggers, and domain invariant guard triggers.
3. `migrations/0003_storage_buckets.sql` — `public-media` and `private-evidence` buckets.
4. `seed.sql` — curated synthetic dataset covering all live workflows, edge-case review fixtures, Train NID draft, Coupon/Voucher drafts, and community discussions (re-seedable via Demo Data Studio `FR-ADM-02`).

Prior DBMS MySQL structures (23 tables) have been superseded and cleanly unified into this 33-table PostgreSQL 17 schema rather than migrated from legacy production rows.

### 6.5 Training and onboarding

- **Buyers:** On-screen time-decay ladders, countdown badges, dual-payment mode labels (clearly separating SSLCOMMERZ Sandbox from the Academic Payment Simulator), and Digital Ticket Wallet walkthroughs minimize onboarding friction (`NFR-USE-01`).
- **Sellers:** Listing Studio inline validation rules explain pickup/suitability constraints, discount-tier syntax, private PNR upload requirements, and the Bangladesh Railway NID draft restriction.
- **Administrators & Evaluators:** The Admin Operations Center and Demo Data Studio document demo credentials and checklists for evaluating approved, prohibited, duplicate, unknown-policy, and payment-reconciliation scenarios during P3–P7 demos.

---

## Appendix A — Analysis and design models

Version 0.2 provides **two complementary model sets**:
1. **Editable v0.2 Mermaid Sources (`docs/03-design/diagrams/*.mmd`)** — authoritative, version-controlled text sources reflecting the unified **Next.js + Supabase PostgreSQL 17** architecture, multi-unit surplus food with time-decay pricing, promoted **Intercity Bus Tickets (`Must`)**, **Train Ticket NID Draft-Only** compliance, **Dual Payment (SSLCOMMERZ Sandbox V4 + Academic Payment Simulator)**, and all reconciled DBMS features (KYC, Digital Wallet, Seller BI, Admin Operations Center, Community Hub).
2. **Baseline Lucidchart PNG Exports (`docs/05-srs/diagrams/a-01.png`–`a-15.png`, 19 images)** — retained as high-resolution visual companions from the v0.1 full-system modelling pass (each linked to its editable Lucidchart document). Where a baseline Lucidchart panel reflects the earlier v0.1 single-unit/simulator-only constraint, the corresponding **v0.2 Mermaid `.mmd` source** is authoritative.

| Model | Editable v0.2 Mermaid Source | Baseline Visual Export |
|---|---|---|
| Level 0 Context DFD | [`docs/03-design/diagrams/context-dfd.mmd`](../03-design/diagrams/context-dfd.mmd) | Figure A-01 (`diagrams/a-01.png`) |
| Level 1 DFD | [`docs/03-design/diagrams/level1-dfd.mmd`](../03-design/diagrams/level1-dfd.mmd) | Figures A-02a–e (`diagrams/a-02a.png`–`a-02e.png`) |
| Use Case Overview | [`docs/03-design/diagrams/usecase.mmd`](../03-design/diagrams/usecase.mmd) | Figure A-03 (`diagrams/a-03.png`) |
| Design Class Diagram | [`docs/03-design/diagrams/class-diagram.mmd`](../03-design/diagrams/class-diagram.mmd) | Figure A-06 (`diagrams/a-06.png`) |
| Sequence — Reservation & Dual Payment | [`docs/03-design/diagrams/seq-reservation-payment.mmd`](../03-design/diagrams/seq-reservation-payment.mmd) | Figure A-08 (`diagrams/a-08.png`) |
| Sequence — Eligibility Review & Handover | [`docs/03-design/diagrams/seq-eligibility-handover.mmd`](../03-design/diagrams/seq-eligibility-handover.mmd) | Figures A-07, A-09 (`diagrams/a-07.png`, `a-09.png`) |
| State Machines (Listing, Unit, Order, Payment) | [`docs/03-design/diagrams/state-order-payment.mmd`](../03-design/diagrams/state-order-payment.mmd) | Figures A-10–A-13 (`diagrams/a-10.png`–`a-13.png`) |
| Unified Logical ERD (33 PostgreSQL Tables) | [`docs/03-design/diagrams/erd-logical.mmd`](../03-design/diagrams/erd-logical.mmd) | Figure A-14 (`diagrams/a-14.png`) |

[lucid-appendix]: https://lucid.app/lucidchart/ecef40c9-6e6c-4374-8963-d323e4c919fd/edit
[lucid-a-06]: https://lucid.app/lucidchart/83ab2627-1c92-4916-b6ec-0e1d9fd02e7b/edit
[lucid-a-07]: https://lucid.app/lucidchart/99c8088f-f27a-429d-bcfe-fdebde5631a3/edit
[lucid-a-08]: https://lucid.app/lucidchart/1a2aff29-103b-4460-91ea-a1711bb0a645/edit
[lucid-a-09]: https://lucid.app/lucidchart/aeb0be4f-a0c4-4e1f-b001-d6aed952020d/edit
[lucid-a-14]: https://lucid.app/lucidchart/cc8ec725-59e9-46b8-9037-adfe49d4bda7/edit

### A.1 Context diagram and level 1 DFD

- **Editable v0.2 Mermaid Sources:** [context-dfd.mmd](../03-design/diagrams/context-dfd.mmd) (adds Next.js + Supabase boundary, SSLCOMMERZ Sandbox V4 + Academic Payment Simulator, Intercity Bus & Event Issuers, and Bangladesh Railway NID restriction) and [level1-dfd.mmd](../03-design/diagrams/level1-dfd.mmd) (8 numbered processes P1–P8 and 8 data stores D1–D8 including `public-media`/`private-evidence` storage and automated expiry sweep).

**Figure A-01. Context DFD (baseline Lucidchart export).**

![Figure A-01. Context DFD](diagrams/a-01.png)

[Editable Lucidchart source for A-01][lucid-appendix] · [v0.2 Mermaid source](../03-design/diagrams/context-dfd.mmd)

**Figure A-02. Level 1 DFD, panels a–e (baseline Lucidchart exports).**

**Figure A-02a. Account access.**

![Figure A-02a. Account access](diagrams/a-02a.png)

[Editable Lucidchart source for A-02a][lucid-appendix]

**Figure A-02b. Listing review and discovery.**

![Figure A-02b. Listing review and discovery](diagrams/a-02b.png)

[Editable Lucidchart source for A-02b][lucid-appendix]

**Figure A-02c. Reservation and payment.**

![Figure A-02c. Reservation and payment](diagrams/a-02c.png)

[Editable Lucidchart source for A-02c][lucid-appendix]

**Figure A-02d. Fulfilment and validity updates.**

![Figure A-02d. Fulfilment and validity updates](diagrams/a-02d.png)

[Editable Lucidchart source for A-02d][lucid-appendix]

**Figure A-02e. Support and reconciliation.**

![Figure A-02e. Support and reconciliation](diagrams/a-02e.png)

[Editable Lucidchart source for A-02e][lucid-appendix] · [v0.2 unified Mermaid Level 1 DFD](../03-design/diagrams/level1-dfd.mmd)

### A.2 Use case diagram and descriptions

- **Editable v0.2 Mermaid Source:** [usecase.mmd](../03-design/diagrams/usecase.mmd) (covers `UC-01`–`UC-12` including live Intercity Bus Tickets, Train NID Draft-Only, Dual Payment, Digital Wallet, Seller BI, Admin Operations Center, and Community Hub).

**Figure A-03. Use case diagram (baseline Lucidchart export).**

![Figure A-03. Use case diagram](diagrams/a-03.png)

[Editable Lucidchart source for A-03][lucid-appendix] · [v0.2 Mermaid source](../03-design/diagrams/usecase.mmd)

| ID | Use case / actors | Precondition | Main scenario | Exception and postcondition |
|---|---|---|---|---|
| **UC-01** | Account access, roles & Seller KYC · visitor, buyer, sellers, admin | Public registration or designated demo account exists | Register, sign in/out (15m idle / 8h absolute expiry), self-activate individual selling (`FR-USER-02`), or submit commercial Seller KYC (`food_business`, `event_organizer`, `bus_operator`) with private ID for admin approval. | Wrong password, throttle (>5 in 5m), suspended/blocked status, or self-granting privileged roles denied; rejected KYC stores reason for resubmission. |
| **UC-02** | Publish multi-unit surplus food & time-decay pricing · food business seller | Verified `food_business` seller and valid future pickup/suitability window | Submit food lot with `1..N` independent `sale_units`, pickup window (`Asia/Dhaka`), optional `discount_rules`, and base sale price. Publish units as `Available`; inspect Seller BI KPIs. | Non-business sellers, invalid windows (`pickup_start >= pickup_end` or `pickup_end > suitability_limit`), or invalid discounts rejected unpublished. |
| **UC-03** | Create event, issue & review event tickets · organizer/reseller, admin, issuer | Event/ticket evidence and identifiable issuer policy available | Organizer creates structured `events` record or reseller submits ticket with private proof (`private-evidence`). Admin Eligibility Review Desk checks uniqueness, validity, and transfer permission, then publishes. | Canonical duplicate (`uq_canonical_ref_active_or_sold`), prohibited/unknown policy, or expired transfer window refused with recorded reason. |
| **UC-04** | Discover offers, filter, Expiring Soon & For You · visitor, buyer | Published catalogue available | Browse `Available` offers before cutoff; filter by category (`food`, `event_ticket`, `bus_ticket`), keyword, Dhaka/intercity city & area, price, and sort; inspect `<60m` Expiring Soon rail, dynamic prices, personalized 4-tier "For You" feed, and Food Savings Leaderboard. | Past-cutoff, pending, withdrawn, or zero-stock listings hidden; unavailable deep links disable reservation. |
| **UC-05** | Reserve unit(s) & pay (Dual Mode) · buyer, SSLCOMMERZ Sandbox, Payment Simulator | Signed-in buyer; available unit(s) belonging to another seller before cutoff | Atomically lock `1..N` food units or `1` ticket via `SELECT ... FOR UPDATE`; freeze dynamic BDT price (`quoted_amount_minor`); pay via **SSLCOMMERZ Sandbox V4** (IPN + validation API) or **Academic Payment Simulator**; confirm atomically before `hold_expires_at`. | Race conflict, self-reservation, decline (terminal -> new hold required), or hold expiry prevents confirmation and releases eligible stock. Replays return stored disposition. Late/excess verified funds route to `UC-11` without changing allocation. |
| **UC-06** | Collect food, handover Event/Bus tickets & Digital Wallet · buyer, seller, admin, issuer | `Confirmed` order within valid pickup or transfer window and no blocking exception | Record food pickup within pickup window or authorised Event/Bus handover before `transfer_deadline_at`; append immutable `ticket_ownership_history`; display pass in Buyer **Digital Ticket Wallet**. | Wrong actor/method, `open_blocking` exception, revoked eligibility, or passed deadline blocks fulfilment; deadline marks order `Missed` without automatic refund or restocking. |
| **UC-07** | Report, moderate, Admin Ops Center & verified photo reviews · buyer, seller, admin | Relevant listing, community post, or fulfilled order exists | Buyer inspects notices, files verified 1–5 star photo review (1 per fulfilled order), or submits report. Admin operates Operations Center (user status governance, KYC, report triage, withdrawal, blocking exceptions, Demo Data Studio). | Unpaid holds on withdrawn units become `Voided`. Reports alone leave paid sales intact; upheld reports open blocking exceptions for unfulfilled paid orders while preserving completed fulfilment history. |
| **UC-08** | List & review Intercity Bus Tickets (Live `Must`) + Train Draft (NID-Blocked) · seller, admin, bus operator | Bus route/coach/seat/PNR & ownership proof; or train draft details | **Bus (Live):** Submit coach, route (`DHK → CXB/CTG/SYL`), class, seat, private PNR, and `transfer_deadline <= departure`; Admin Eligibility Desk verifies operator transfer permission & canonical uniqueness and publishes. **Train (Draft-Only):** Save draft in `draft_entitlement_details` with Bangladesh Railway NID non-transferability banner. | Bus with prohibited/unknown operator policy or duplicate PNR rejected (`FR-TRANS-03`, `FR-BUS-02`). Train tickets can never publish (`FR-LIST-03`). |
| **UC-09** | Draft & review merchant entitlements · seller, admin, issuer | Merchant benefit & expiry details | Save Draft-Only discount coupon or gift voucher records (`draft_entitlement_details`) in prototype; full merchant eligibility review & duplicate detection retained for complete system (`Won't`). | Prototype blocks live publication of coupons, vouchers, and unapproved pass categories (`FR-LIST-03`). |
| **UC-10** | External transfer, invalidation & redemption updates (Complete System — `Won't`) · buyer, seller, issuer | Confirmed entitlement order or external issuer webhook | Verify live external eligibility, confirm external transfer, handle authoritative external cancellation/invalidation, and apply idempotent voucher redemption balance updates. | Deferred outside academic prototype (`Won't`); manual admin withdrawal and handover govern prototype categories. |
| **UC-11** | Reconcile late/excess payments, refund reviews & disputes · buyer, seller, admin, payment provider | Unapplied verified funds (`FR-PAY-08`), upheld exception, or participant dispute | Record unapplied late/excess verified payments in `refund_reviews` (`pending_review`) without changing order state or unit allocation; admin reviews disposition. Complete system adds live provider refund execution (`FR-PAY-09..11`) and cancellation (`FR-ORDER-10`). | Late funds never reopen a released or resold allocation; prototype records refund review decisions without executing real fiat payouts. |
| **UC-12** | Community Hub, vendor following & savings leaderboard (`Could`) · visitor, buyer, admin | Public feed or signed-in account | Follow/unfollow verified sellers (`followed_sellers`), view Top-10 Food Savings Leaderboard (`view_food_savings_leaderboard`), publish topic-tagged Community Hub posts (`food`, `events`, `bus`, `general`, `feedback`), toggle idempotent likes, post nested comments, and inspect edit history (`community_post_edits`). | Authors/admins may delete posts (cascading comments/likes/edits); abusive posts route to `UC-07` moderation queue. |

### A.3 Activity diagrams

**Figure A-04. Food listing, purchase and pickup (baseline Lucidchart export).**

![Figure A-04. Food activity](diagrams/a-04.png)

[Editable Lucidchart source for A-04][lucid-appendix]

**Figure A-05. Entitlement eligibility review and authorised handover (baseline Lucidchart export).**

![Figure A-05. Entitlement activity](diagrams/a-05.png)

[Editable Lucidchart source for A-05][lucid-appendix]

### A.4 Class diagram (design)

- **Editable v0.2 Mermaid Source:** [class-diagram.mmd](../03-design/diagrams/class-diagram.mmd) — aligns domain classes directly to the Next.js / Supabase PostgreSQL 17 model (`User`, `Location`, `Session`, `SellerProfile`, `Event`, `Listing`, `SaleUnit`, `DiscountRule`, `FoodOfferDetail`, `EventTicketDetail`, `BusTicketDetail`, `DraftEntitlementDetail`, `EligibilityDecision`, `PrivateEvidence`, `Order`, `OrderUnit`, `PaymentAttempt`, `RefundReview`, `OrderEvent`, `TicketOwnershipHistory`, `ExceptionCase`, `Report`, `Review`, `CommunityPost`).

**Figure A-06. Domain class diagram (baseline Lucidchart export).**

![Figure A-06. Domain class diagram](diagrams/a-06.png)

[Editable Lucidchart source for A-06][lucid-a-06] · [v0.2 Mermaid source](../03-design/diagrams/class-diagram.mmd)

### A.5 Sequence diagrams

- **Editable v0.2 Mermaid Sources:**
  - [seq-reservation-payment.mmd](../03-design/diagrams/seq-reservation-payment.mmd) — atomic multi-unit food / single-unit ticket reservation (`SELECT ... FOR UPDATE`), dynamic price freeze, dual-mode SSLCOMMERZ Sandbox V4 + Academic Payment Simulator dispatch, and all five `alt` reconciliation branches (Timely Success, Verified Decline, Hold Expiry, Webhook Replay, Late/Excess Success → Refund Review).
  - [seq-eligibility-handover.mmd](../03-design/diagrams/seq-eligibility-handover.mmd) — Event & Intercity Bus canonical duplicate check, private evidence upload, Admin Eligibility Review Desk approval/rejection, authorised handover & `ticket_ownership_history`, and the Bangladesh Railway Train Ticket NID-blocked draft branch.

**Figure A-07. Eligibility sequence (baseline Lucidchart export).**

![Figure A-07. Eligibility sequence](diagrams/a-07.png)

[Editable Lucidchart source for A-07][lucid-a-07] · [v0.2 Mermaid source](../03-design/diagrams/seq-eligibility-handover.mmd)

**Figure A-08. Reservation and payment sequence (baseline Lucidchart export).**

![Figure A-08. Reservation and payment sequence](diagrams/a-08.png)

[Editable Lucidchart source for A-08][lucid-a-08] · [v0.2 Mermaid source](../03-design/diagrams/seq-reservation-payment.mmd)

**Figure A-09. Transfer sequence (baseline Lucidchart export).**

![Figure A-09. Transfer sequence](diagrams/a-09.png)

[Editable Lucidchart source for A-09][lucid-a-09] · [v0.2 Mermaid source](../03-design/diagrams/seq-eligibility-handover.mmd)

### A.6 State machine diagrams

- **Editable v0.2 Mermaid Source:** [state-order-payment.mmd](../03-design/diagrams/state-order-payment.mmd) — unified four-lifecycle `stateDiagram-v2` covering `ListingLifecycle`, `SaleUnitLifecycle`, `OrderFulfilmentLifecycle`, and `PaymentRefundLifecycle`.

Key invariants preserved across all state machines:
- `Published` is a listing state; `Held` and `Sold` are per-`sale_unit` allocation states. A `Sold` unit has **no return path** to `Available` (`FR-LIST-08`).
- `Declined`, `Expired`, and `Voided` unpaid orders are terminal and never return to `Held` or `Confirmed`; retry requires a fresh reservation (`FR-PAY-12`).
- An unapplied verified payment (`Succeeded`) creates a `refund_reviews` record without mutating order status or stealing unit allocation (`FR-PAY-08`).
- An `open_blocking` exception case blocks `Confirmed → Fulfilled` (`FR-ORDER-14`); reaching `fulfilment_deadline_at` transitions `Confirmed → Missed` without reversing payment or restocking (`FR-ORDER-08`, `FR-PAY-13`).

**Figure A-10. Listing states (baseline Lucidchart export).**

![Figure A-10. Listing states](diagrams/a-10.png)

[Editable Lucidchart source for A-10][lucid-appendix]

**Figure A-11. Sale-unit states (baseline Lucidchart export).**

![Figure A-11. Sale-unit states](diagrams/a-11.png)

[Editable Lucidchart source for A-11][lucid-appendix]

**Figure A-12. Order and fulfilment states (baseline Lucidchart export).**

![Figure A-12. Order and fulfilment states](diagrams/a-12.png)

[Editable Lucidchart source for A-12][lucid-appendix]

**Figure A-13. Payment and refund states (baseline Lucidchart export).**

![Figure A-13. Payment and refund states](diagrams/a-13.png)

[Editable Lucidchart source for A-13][lucid-appendix] · [v0.2 unified Mermaid state machines](../03-design/diagrams/state-order-payment.mmd)

### A.7 Database schema (ERD) & deployment architecture

- **Editable v0.2 Mermaid Source:** [erd-logical.mmd](../03-design/diagrams/erd-logical.mmd) — complete 3NF logical schema matching all **33 Supabase PostgreSQL 17 tables** (`src/supabase/migrations/0001_lastcall_core.sql`), 4 `security_invoker` views & guard/audit triggers (`0002_views_and_triggers.sql`), and storage buckets (`0003_storage_buckets.sql`):
  - **Auth, Config & KYC (6):** `locations`, `users`, `sessions`, `login_attempts`, `seller_profiles`, `app_settings`.
  - **Catalogue, Multi-Unit Stock, Pricing & Eligibility (10):** `events`, `listings`, `sale_units` (with `active_hold_order_id`, `sold_order_id`, and partial unique index `uq_canonical_ref_active_or_sold`), `discount_rules`, `food_offer_details`, `event_ticket_details`, `bus_ticket_details`, `draft_entitlement_details`, `eligibility_decisions`, `private_evidence`.
  - **Orders, Dual Payment, Custody & Exceptions (7):** `orders`, `order_units`, `payment_attempts` (with partial unique index `uq_payment_attempts_single_applied_per_order`), `refund_reviews`, `order_events`, `ticket_ownership_history`, `exception_cases`.
  - **Notices, Reviews, Moderation, Discovery & Community (10):** `notifications`, `reviews`, `community_posts`, `community_comments`, `community_likes`, `community_post_edits`, `reports`, `followed_sellers`, `user_preferences`, `audit_logs`.
  - **Views & Triggers:** 4 `security_invoker` views (`view_seller_analytics`, `view_listing_reviews`, `view_food_savings_leaderboard`, `view_public_catalogue`); PL/pgSQL JSONB audit triggers (`listings`, `sale_units`, `seller_profiles`) and domain guard triggers (`trg_guard_sale_unit_invariants`, `trg_guard_order_no_self_reservation`, `trg_guard_review_fulfilled_order`).

**Figure A-14. Logical ERD (baseline Lucidchart export).**

![Figure A-14. Logical ERD](diagrams/a-14.png)

[Editable Lucidchart source for A-14][lucid-a-14] · [v0.2 unified 33-table PostgreSQL Mermaid ERD](../03-design/diagrams/erd-logical.mmd)

**Figure A-15. Deployment and recovery concept (baseline Lucidchart export — instantiated on Vercel HTTPS + Supabase PostgreSQL 17 + Supabase Storage in v0.2).**

![Figure A-15. Deployment and recovery concept](diagrams/a-15.png)

[Editable Lucidchart source for A-15][lucid-appendix]

---

## Appendix B — Requirements traceability matrix

All **135 checks** below (`TC-01`–`TC-109` preserving all v0.1 IDs + `TC-110`–`TC-135` for v0.2 additions) are **proposed acceptance tests** for P4–P6 execution (`docs/06-testing/`), not claimed as executed results in this specification revision. The Jira story column remains open until sprint issue keys are linked in Lab 6.

| Requirement | Use case | Jira story | Design element | Test case | Status |
|---|---|---|---|---|---|
| FR-AUTH-01 | UC-01 |  | `users` | TC-01 — Submit a new email/phone; verify a `buyer` account is created. | Proposed — Must |
| FR-AUTH-02 | UC-01 |  | `users`, `sessions` | TC-02 — Enter wrong password or suspended/blocked account; verify no session is issued. | Proposed — Must |
| FR-AUTH-03 | UC-01 |  | `sessions` | TC-03 — Sign in with valid active credentials when unthrottled; verify authenticated session. | Proposed — Must |
| FR-USER-01 | UC-01 |  | `users` | TC-04 — Request business-seller or admin role via public registration/API; verify denial. | Proposed — Must |
| FR-USER-02 | UC-01 |  | `users.can_sell_individual` | TC-05 — Self-activate individual reseller access as a buyer and open the ticket/bus submission form. | Proposed — Must |
| FR-FOOD-01 | UC-02 |  | `food_offer_details` | TC-06 — Submit the same valid food lot from `food_business` and individual reseller accounts; permit only `food_business` to publish. | Proposed — Must |
| FR-FOOD-02 | UC-02 |  | `food_offer_details` | TC-07 — Omit required food fields; test `pickup_end_at <= NOW()` and `pickup_end_at > suitability_limit_at`; reject invalid and accept valid deadline with auto-set `pickup_start_at`. | Proposed — Must |
| FR-FOOD-03 | UC-02 |  | `listings`, `sale_units` | TC-08 — Submit a complete discounted multi-unit food lot with future pickup; verify all `sale_units` appear `Available` in catalogue. | Proposed — Must |
| FR-EVENT-01 | UC-03 |  | `event_ticket_details`, `eligibility_decisions` | TC-09 — Submit complete event ticket + private proof; verify listing remains private in `pending_review`. | Proposed — Must |
| FR-VERIFY-01 | UC-03 |  | `eligibility_decisions` | TC-10 — Submit prohibited, unknown-policy, expired, and mismatched Event/Bus fixtures; verify approval refusal. | Proposed — Must |
| FR-VERIFY-02 | UC-03 |  | `eligibility_decisions` | TC-11 — Approve eligible Event and Bus submissions; verify each becomes `published` with `available` unit. | Proposed — Must |
| FR-VERIFY-03 | UC-03 |  | `eligibility_decisions` | TC-12 — Reject a submission; verify `reviewer_id`, `decided_at`, `rejected` outcome, and mandatory `reason` are persisted. | Proposed — Must |
| FR-EVENT-03 | UC-03 |  | `sale_units` (`uq_canonical_ref_active_or_sold`) | TC-13 — Submit duplicate canonical event reference across sellers and post-transfer without fresh permission; verify rejection. | Proposed — Must |
| FR-LIST-01 | UC-04 |  | `listings` | TC-14 — Test zero, equal, higher, and valid discounted positive `sale_price_minor` against `original_price_minor`; accept only `0 < sale < original`. | Proposed — Must |
| FR-LIST-02 | UC-04 |  | `listings.sales_cutoff_at` | TC-15 — Request reservations just before, exactly at, and after `sales_cutoff_at`; allow only strictly before cutoff. | Proposed — Must |
| FR-SEARCH-01 | UC-04 |  | `listings`, `sale_units` | TC-16 — Mix `draft`, `pending_review`, `rejected`, `expired`, `withdrawn`, and `published` listings (some all `held`/`sold`); return only `published` offers with eligible `available` units before cutoff. | Proposed — Must |
| FR-SEARCH-02 | UC-04 |  | `listings.category` | TC-17 — Filter mixed eligible stock by `food`, `event_ticket`, and `bus_ticket`; verify each result set matches only the chosen category. | Proposed — Should |
| FR-ORDER-01 | UC-05 |  | `sale_units`, `order_units` | TC-18 — Race two buyers for a single ticket unit (exactly one succeeds); separately hold 2 units each from a 4-unit food listing concurrently via `SELECT ... FOR UPDATE` with zero oversell. | Proposed — Must |
| FR-ORDER-02 | UC-05 |  | `orders.hold_expires_at` | TC-19 — With 10-minute default config, hold one offer far from cutoff and one 2 minutes before cutoff; expect deadlines in 10m and 2m respectively. | Proposed — Must |
| FR-ORDER-03 | UC-05 |  | `orders`, `sale_units` | TC-20 — Expire an unpaid hold before cutoff; verify another buyer can immediately reserve the released `available` unit(s). | Proposed — Must |
| FR-ORDER-04 | UC-05 |  | `orders.quoted_amount_minor` | TC-21 — Acquire a reservation, then advance into a deeper time-decay discount or alter listing price; verify the order retains exact quoted minor-unit amount & `BDT`. | Proposed — Must |
| FR-ORDER-05 | UC-05 |  | `orders` | TC-22 — Attempt self-reservation from the listing seller account; verify refusal and zero hold creation. | Proposed — Must |
| FR-PAY-01 | UC-05 |  | `payment_attempts`, `orders`, `sale_units` | TC-23 — Test verified success before, at, and after `hold_expires_at`, plus amount mismatch, `voided` order, and expired eligibility; only timely valid case confirms atomically (`Confirmed` + `Sold`). | Proposed — Must |
| FR-PAY-02 | UC-05 |  | `payment_attempts`, `orders` | TC-24 — Submit verified decline while `Held` with time remaining; verify attempt `failed` and order `declined`; verify a late decline cannot overwrite a `Confirmed` order. | Proposed — Must |
| FR-PAY-03 | UC-05 |  | `payment_attempts` | TC-25 — Attempt checkout initiation at/after expiry and on `declined`, `voided`, and `confirmed` orders; verify refusal. Allow valid `held` order before deadline. | Proposed — Must |
| FR-PAY-04 | UC-05 |  | `payment_attempts.application_disposition` | TC-26 — Replay the same verified success webhook/simulator outcome before and after expiry; verify `ignored_replay` and exactly one confirmation. | Proposed — Must |
| FR-ORDER-06 | UC-06 |  | `orders`, `food_offer_details` | TC-27 — As food seller, attempt pickup confirmation before `pickup_end_at` and at/after `pickup_end_at`; accept anytime strictly before `pickup_end_at` (deadline-only) and reject at/after `pickup_end_at`. | Proposed — Must |
| FR-EVENT-02 | UC-06 |  | `orders`, `event_ticket_details` | TC-28 — Attempt wrong-method, revoked, and past-deadline event handovers; accept only timely authorised handover. | Proposed — Must |
| FR-ORDER-07 | UC-06 |  | `orders` | TC-29 — Verify unrelated seller/buyer is denied fulfilment confirmation while authorised seller/transfer actor succeeds. | Proposed — Must |
| FR-ORDER-08 | UC-06 |  | `orders` | TC-30 — Advance confirmed unfulfilled food, event, and bus orders past `fulfilment_deadline_at` (including one with `open_blocking` exception); expect `missed`, unchanged paid state, and `sold` allocation. | Proposed — Must |
| FR-NOTIFY-01 | UC-07 |  | `notifications` | TC-31 — Confirm an order via SSLCOMMERZ Sandbox or Simulator; verify an in-app confirmation notification is stored and visible to the buyer. | Proposed — Should |
| FR-ADMIN-01 | UC-07 |  | `reports` | TC-32 — File listing and post reports as a signed-in user (and attempt self-report); verify valid report persists metadata and self-report is denied. | Proposed — Should |
| FR-ADMIN-02 | UC-07 |  | `reports`, `listings`, `sale_units` | TC-33 — Uphold a report on a listing with unsold/held units; verify unsold units become `unavailable` and listing `withdrawn`. | Proposed — Should |
| FR-REVIEW-01 | UC-07 |  | `reviews`, `view_listing_reviews` | TC-34 — Attempt rating before fulfilment, by unrelated user, rating outside 1–5, and twice after fulfilment; accept only first post-fulfilment 1–5 review (with optional `public-media` photo) by buyer and verify visibility in `view_listing_reviews`. | Proposed — Should |
| FR-TRANS-01 | UC-08 |  | `bus_ticket_details` | TC-35 — Create and save an Intercity Bus Ticket listing with operator, coach number, route, boarding point, departure (`Asia/Dhaka`), class, seat, and private PNR; verify all fields persist cleanly. | Proposed — Must |
| FR-TRANS-02 | UC-08 |  | `draft_entitlement_details` | TC-36 — Save and reopen a Train Ticket draft with class, passenger restrictions, and compliance note; verify Bangladesh Railway NID notice is shown and live publication remains blocked. | Proposed — Could |
| FR-COUPON-01 | UC-09 |  | `draft_entitlement_details` | TC-37 — Save fixed-value and percentage coupon drafts; verify benefit fields persist in `draft_entitlement_details` and remain unpublished. | Proposed — Could |
| FR-VOUCHER-01 | UC-09 |  | `draft_entitlement_details` | TC-38 — Save a gift-voucher draft with denomination and remaining balance; verify fields persist and remain unpublished. | Proposed — Could |
| FR-LIST-03 | UC-04 |  | `listings` | TC-39 — Verify prototype permits publication for valid Food, Event Ticket, and Intercity Bus Ticket offers, and strictly blocks publication for Train Tickets (BD Railway NID), Coupons, Gift Vouchers, and unapproved categories. | Proposed — Must |
| FR-COUPON-02 | UC-09 |  | `sale_units` | TC-40 — Submit two active merchant listings with identical issuer & canonical reference; verify duplicate flag. | Proposed — complete system |
| NFR-PERF-01 | UC-04 |  | Catalogue API + PostgreSQL | TC-41 — Run 500 catalogue requests from 20 concurrent clients over 1,000 listings (with filters & dynamic pricing); record environment and verify p95 `<= 2 s` and zero failures. | Proposed — Must |
| NFR-SEC-01 | UC-01 |  | `users.password_hash` | TC-42 — Inspect hashes of two test accounts with identical passwords; verify distinct salted bcrypt (`cost >= 10`) or Argon2 hashes and zero plaintext. | Proposed — Must |
| NFR-SEC-02 | UC-07 |  | Server RBAC middleware | TC-43 — Exercise buyer, two sellers, and admin across protected order, KYC, evidence, and moderation APIs; deny every unauthorised role/object pair. | Proposed — Must |
| NFR-SEC-03 | UC-01 |  | `login_attempts` | TC-44 — Fail sign-in 5 times in 5 minutes for one email; verify 6th attempt denied even with valid password; verify recovery once oldest failure exits window while other accounts stay unaffected. | Proposed — Must |
| NFR-PRIV-01 | UC-03 |  | `private_evidence`, `private-evidence` bucket | TC-45 — Insert synthetic secret markers in KYC docs, ticket/PNR codes, and `private_evidence`; verify public, buyer, and unrelated-seller API responses omit every marker. | Proposed — Must |
| NFR-REL-01 | UC-05 |  | PostgreSQL ACID transaction | TC-46 — Inject a failure before transaction commit during payment application, then replay verified outcome; verify zero partial state and one coherent commit. | Proposed — Must |
| NFR-AVL-01 | UC-04 |  | Vercel + Supabase | TC-47 — Execute 120 one-minute catalogue probes over two hours; require `>= 119` HTTP 200 responses with valid structure within 5 seconds. | Proposed — Must |
| NFR-USE-01 | UC-05 |  | UI Prototype & App | TC-48 — Time 4 consenting first-time pilot participants from catalogue to reservation confirmation unaided; require `>= 3/4` within 3 minutes and record all errors/times. | Proposed — Must |
| NFR-ACC-01 | UC-05 |  | Responsive Web UI | TC-49 — Complete catalogue discovery, reservation, and checkout via keyboard only; verify visible focus rings on every control and full completion without pointer. | Proposed — Must |
| NFR-MNT-01 | UC-05 |  | `app_settings` | TC-50 — Change configured hold duration from 10 to 5 minutes in `app_settings` without editing transaction code; verify new far-from-cutoff hold expires in 5 minutes. | Proposed — Must |
| NFR-COMP-01 | UC-05 |  | Responsive Web UI | TC-51 — Record stable Chrome version & OS; test discovery, reservation, and dual checkout at 360px/390px and 1280px widths with zero clipping or horizontal scroll. | Proposed — Must |
| NFR-INT-01 | UC-05 |  | `sale_units.sold_order_id` | TC-52 — Race concurrent verified payment successes against the same `sale_unit`; verify at most one confirmed purchase ever succeeds. | Proposed — Must |
| NFR-REC-01 | UC-05 |  | Supabase backup | TC-53 — Optional timed drill: restore snapshot `<= 24 h` old within 60 minutes into isolated instance and verify invariants. | Proposed — Could |
| NFR-AUD-01 | UC-06 |  | `order_events` | TC-54 — Reconstruct full order lifecycle (`held` → `confirmed` → `fulfilled`/`missed`) from `order_events`; verify actor identity, transition states, and server timestamps. | Proposed — Must |
| FR-LIST-04 | UC-04 |  | `sale_units.eligibility_expires_at` | TC-55 — Expire one unit at `eligibility_expires_at`; verify exclusion from reservable stock while still-valid sibling units remain reservable. | Proposed — Must |
| FR-PAY-05 | UC-05 |  | `payment_attempts.idempotency_key` | TC-56 — Submit concurrent/duplicate checkout requests sharing one `idempotency_key`; verify exactly one provider attempt created. | Proposed — Must |
| FR-PAY-06 | UC-05 |  | Payment verification handler | TC-57 — Send unauthenticated webhook and mismatched `tran_id`, `amount_minor`, or non-`BDT` currency; verify rejection with zero state change. | Proposed — Must |
| FR-PAY-07 | UC-05 |  | `payment_attempts` | TC-58 — Exercise `pending`, `failed`, `expired`, and `succeeded` states; verify late decline after local expiry logs `failed` without altering the `expired` order or released stock. | Proposed — Must |
| FR-PAY-08 | UC-11 |  | `refund_reviews`, `payment_attempts` | TC-59 — Deliver verified success at/after expiry, after decline/void, and as distinct excess payment after confirmation (including after unit resold to buyer 2); verify one `refund_reviews` row per distinct payment and zero order/allocation change. | Proposed — Must |
| FR-ORDER-09 | UC-05 |  | `sale_units` | TC-60 — Trigger verified decline before cutoff; verify released eligible unit(s) can be reserved by another buyer. | Proposed — Must |
| FR-ORDER-11 | UC-05 |  | `orders` | TC-61 — Reserve available food unit(s) and a bus/event ticket as a signed-in non-seller buyer; verify hold ownership and stock decrement. | Proposed — Must |
| FR-ORDER-12 | UC-06 |  | `orders` | TC-62 — Record timely food pickup, event handover, and bus handover on separate `Confirmed` orders; verify each becomes `Fulfilled`. | Proposed — Must |
| FR-ADMIN-03 | UC-07 |  | `orders` | TC-63 — Uphold listing withdrawal while an unpaid hold is active; verify order transitions to `Voided`. | Proposed — Should |
| FR-BUS-01 | UC-08 |  | `bus_ticket_details` | TC-64 — Submit a bus ticket missing operator, coach number, seat, PNR proof, or with `transfer_deadline > departure`; reject invalid submissions and accept complete contract into `pending_review`. | Proposed — Must |
| FR-TRAIN-01 | UC-08 |  | `draft_entitlement_details` | TC-65 — Attempt to submit a train ticket for live eligibility review/publication; verify rejection/block in prototype (deferred until official railway reassignment API exists). | Proposed — complete system |
| FR-TRANS-03 | UC-08 |  | `eligibility_decisions` | TC-66 — Submit permitted bus transfer, prohibited bus transfer, unknown-policy bus fixture, and Bangladesh Railway NID train ticket; verify only permitted bus fixture can be approved. | Proposed — Must |
| FR-TRANS-04 | UC-10 |  | External cancellation | TC-67 — Record external issuer-accepted travel cancellation against affected unit. | Proposed — complete system |
| FR-NOTIFY-02 | UC-10 |  | `notifications` | TC-68 — Emit external travel transfer/cancellation/expiry update and verify buyer notice. | Proposed — complete system |
| FR-COUPON-03 | UC-09 |  | Merchant contract | TC-69 — Submit coupon without single/multi-use terms; reject for review, then accept complete terms. | Proposed — complete system |
| FR-VOUCHER-02 | UC-09 |  | `eligibility_decisions` | TC-70 — Test positive, unknown, and zero issuer-backed voucher balances; approve only positive. | Proposed — complete system |
| FR-PASS-01 | UC-09 |  | Merchant contract | TC-71 — Omit validity window or included rights from pass submission; verify rejection. | Proposed — complete system |
| FR-LIST-05 | UC-09 |  | `listings` | TC-72 — Submit unapproved category with generic listing fields; verify it remains unpublished. | Proposed — complete system |
| FR-COUPON-04 | UC-04 |  | Catalogue detail | TC-73 — Open approved merchant offer and verify terms, expiry, minimum spend, and evidenced balance display. | Proposed — complete system |
| FR-TRANSFER-01 | UC-10 |  | External transfer | TC-74 — Attempt external transfer on expired, revoked, or unknown eligibility; verify block. | Proposed — complete system |
| FR-TRANSFER-02 | UC-10 |  | External transfer | TC-75 — Reject unrelated order/wrong method; accept matched external handover evidence. | Proposed — complete system |
| FR-TRANSFER-03 | UC-10 |  | `sale_units` | TC-76 — Apply external invalidation to held unit; verify removal from available stock. | Proposed — complete system |
| FR-TRANSFER-04 | UC-10 |  | `exception_cases` | TC-77 — Apply external invalidation to paid order; verify blocking exception opens and fulfilment blocked. | Proposed — complete system |
| FR-COUPON-05 | UC-10 |  | Redemption event | TC-78 — Compare seller screenshot vs issuer-confirmed usage; only issuer evidence changes state. | Proposed — complete system |
| FR-VOUCHER-03 | UC-10 |  | Redemption event | TC-79 — Replay partial voucher redemption event; verify single decrement and unknown external use stays unknown. | Proposed — complete system |
| FR-NOTIFY-03 | UC-10 |  | `notifications` | TC-80 — Complete approved merchant entitlement handover; verify buyer notice. | Proposed — complete system |
| FR-TRANSFER-05 | UC-10 |  | `orders` | TC-81 — Apply external invalidation to held transport/merchant units; verify unpaid orders become `Voided`. | Proposed — complete system |
| FR-ADMIN-04 | UC-11 |  | `exception_cases` | TC-82 — Open transfer dispute as purchasing buyer vs unrelated account; permit only authorised participant. | Proposed — complete system |
| FR-PAY-09 | UC-11 |  | Refund execution | TC-83 — Approve partial refund against original payment; reject excess refund above unrefunded balance. | Proposed — complete system |
| FR-PAY-10 | UC-11 |  | Refund reconciliation | TC-84 — Replay verified refund confirmation twice; verify single refund outcome and no duplicate payout. | Proposed — complete system |
| FR-ORDER-10 | UC-11 |  | `orders` | TC-85 — Approve cancellation on `Confirmed` and `Missed` orders (`Cancelled`); refuse cancellation on `Fulfilled` order. | Proposed — complete system |
| FR-NOTIFY-04 | UC-11 |  | `notifications` | TC-86 — Confirm and fail separate approved refunds; verify corresponding buyer notifications. | Proposed — complete system |
| FR-PAY-11 | UC-11 |  | Refund concurrency | TC-87 — Submit two concurrent refund requests exceeding original payment; verify provider receives only allowed cap. | Proposed — complete system |
| NFR-SCALE-01 | UC-04 |  | Catalogue API + PostgreSQL | TC-88 — Optional: repeat TC-41 over 5,000 synthetic listings; verify p95 `<= 2 s`, zero failures, accurate filters. | Proposed — Could |
| FR-LIST-06 | UC-04 |  | `listings.sales_cutoff_at` | TC-89 — Test cutoff in past, at now, after unit fulfilment deadline, and equal to future deadline; reject first three and accept fourth. | Proposed — Must |
| FR-LIST-07 | UC-04 |  | `sale_units` | TC-90 — Mix `available`, `held`, `sold`, and `unavailable` units across multi-unit food and single-unit ticket listings; verify exact eligible count before cutoff and zero at cutoff. | Proposed — Must |
| FR-LIST-08 | UC-06 |  | `sale_units` | TC-91 — Apply missed collection, cancellation, invalidation, and refund-review fixtures to `sold` units; verify zero units ever revert to `available`. | Proposed — Must |
| FR-LIST-09 | UC-02 |  | `listings`, `sale_units` | TC-92 — Submit food listings with 0, 1, and 4 independent units (reject 0; accept 1 and 4); submit Event and Bus listings with 0, 1, and 2 units (accept only exactly 1 discrete unit). | Proposed — Must |
| FR-PAY-12 | UC-05 |  | `payment_attempts`, `orders` | TC-93 — Decline payment with time remaining; verify retry on the `declined` order is refused, while a fresh reservation succeeds. | Proposed — Must |
| FR-ORDER-13 | UC-05 |  | `orders`, `payment_attempts` | TC-94 — Leave attempt `pending` until `hold_expires_at`; verify order and attempt move to `expired`, stock releases, and subsequent late success cannot confirm it. | Proposed — Must |
| FR-ADMIN-05 | UC-07 |  | `reports`, `orders` | TC-95 — Submit a report against a `Confirmed` order's listing; verify report is logged and neither order nor payment status changes. | Proposed — Should |
| FR-ADMIN-06 | UC-07 |  | `exception_cases` | TC-96 — Uphold reports against separate `Confirmed` and `Fulfilled` orders; verify `open_blocking` exception links to unfulfilled order and completed fulfilment history remains intact. | Proposed — Should |
| FR-ORDER-14 | UC-06 |  | `exception_cases`, `orders` | TC-97 — Attempt handover on a `Confirmed` order with `open_blocking` exception; verify rejection until resolved to `resolved_allow_fulfilment` before deadline. | Proposed — Should |
| FR-PAY-13 | UC-06 |  | `orders`, `payment_attempts` | TC-98 — Let paid food/bus order pass `fulfilment_deadline_at`; verify `missed`, unchanged paid attempt, no automatic refund, and `sold` unit retained. | Proposed — Must |
| FR-LIST-10 | UC-03 |  | `event_ticket_details`, `bus_ticket_details` | TC-99 — Test `transfer_deadline_at > event_start_at` and `> departure_at`; reject both and accept `<=` boundary with handover strictly before deadline. | Proposed — Must |
| NFR-SEC-04 | UC-02 |  | Server Zod/schema validation | TC-100 — Send missing, wrong-type, oversized, malformed, and out-of-range fields to API routes; verify HTTP 400 rejection prior to DB writes. | Proposed — Must |
| NFR-SEC-05 | UC-01 |  | Parameterised SQL bindings | TC-101 — Inspect queries and submit SQL injection payloads in sign-in and keyword search; verify values bind strictly as data. | Proposed — Must |
| NFR-SEC-06 | UC-04 |  | React / output encoding | TC-102 — Persist `<script>`/HTML payloads in listing, review, and community text; verify literal safe rendering without script execution. | Proposed — Must |
| NFR-SEC-07 | UC-05 |  | `sessions.csrf_token` | TC-103 — Send cookie-authenticated mutations (reserve, checkout, KYC, logout, moderation) with missing, wrong, and cross-session CSRF tokens; deny all and accept valid session token. | Proposed — Must |
| NFR-SEC-08 | UC-01 |  | `sessions` | TC-104 — Test active session just before and at 15 idle minutes, and continuous activity reaching 8 hours; verify server rejection at both limits. | Proposed — Must |
| NFR-SEC-09 | UC-01 |  | `sessions.revoked_at` | TC-105 — Log out and replay captured session cookie from a second browser/tab; verify immediate HTTP 401 denial. | Proposed — Must |
| NFR-SEC-10 | UC-01 |  | Env & Git audit | TC-106 — Scan Git history, Next.js client bundles, API errors, and logs for secret markers (`SUPABASE_SERVICE_ROLE_KEY`, SSLCOMMERZ password); verify zero leaks. | Proposed — Must |
| NFR-SEC-11 | UC-01 |  | `Set-Cookie` headers | TC-107 — Inspect `Set-Cookie` on HTTPS Vercel deployment for `Secure`, `HttpOnly`, and `SameSite=Lax`/`Strict`; verify `document.cookie` cannot read session token. | Proposed — Must |
| NFR-REC-02 | UC-05 |  | Supabase backup restore | TC-108 — Snapshot `held`, `confirmed`, `missed` orders, payments, and custody rows; restore to isolated PostgreSQL instance and verify zero orphans and intact invariants. | Proposed — Must |
| NFR-COMP-02 | UC-05 |  | Responsive Web UI | TC-109 — Repeat TC-51 in recorded stable Firefox at 360px/390px and 1280px widths; document layout and flow results. | Proposed — Could |
| FR-SELLER-01 | UC-01 |  | `seller_profiles` | TC-110 — Submit Seller KYC applications for `food_business`, `event_organizer`, and `bus_operator` with ID document; verify row saved in `pending` state and file stored in `private-evidence`. | Proposed — Should |
| FR-SELLER-02 | UC-01 |  | `seller_profiles` | TC-111 — Reject a KYC application with mandatory reason (verify applicant sees reason & can resubmit); approve revised KYC and verify commercial seller permissions activate atomically. | Proposed — Should |
| FR-SELLER-03 | UC-01 |  | `private-evidence` bucket | TC-112 — Attempt uploading disallowed MIME (`.exe`/`.html`) or >4 MB KYC file; verify rejection; verify accepted PDF/JPG path is inaccessible publicly. | Proposed — Should |
| FR-PRICE-01 | UC-02 |  | `discount_rules` | TC-113 — Attach multiple `discount_rules` (e.g., 60m → 30%, 30m → 50%) to a food lot; reject duplicate `threshold_minutes`, discount `<= 0` or `>= 100`, rule yielding price `<= 0`, or a smaller discount nearer the cutoff. | Proposed — Must |
| FR-PRICE-02 | UC-04 |  | Dynamic price SQL / service | TC-114 — Evaluate food listing at 90m, 45m, and 15m before `sales_cutoff_at` (`Asia/Dhaka`); verify effective price switches accurately to matching lowest-threshold rule. | Proposed — Must |
| FR-PRICE-03 | UC-05 |  | `orders`, `order_units` | TC-115 — Reserve 2 food units at 45m (30% tier), let clock cross 30m (50% tier) before payment; verify checkout still charges frozen 30%-tier `quoted_amount_minor`. | Proposed — Must |
| FR-TCKT-01 | UC-03 |  | `events`, `event_ticket_details` | TC-116 — As verified `event_organizer`, create a future Dhaka event and link issued ticket(s) to it; verify event metadata and venue appear on ticket detail. | Proposed — Must |
| FR-TCKT-02 | UC-06 |  | `ticket_ownership_history` | TC-117 — Complete Event Ticket and Intercity Bus Ticket purchases/handovers; verify immutable `ticket_ownership_history` entries record seller → buyer, `order_id`, `transfer_method`, and timestamp. | Proposed — Must |
| FR-SEARCH-03 | UC-04 |  | Catalogue search API | TC-118 — Combine keyword, city/area (`Dhaka` / `Dhanmondi`), food category, min/max price, and sort (`nearest_deadline`, `lowest_price`, `highest_discount`); verify exact result ordering. | Proposed — Should |
| FR-SEARCH-04 | UC-04 |  | Expiring Soon rail | TC-119 — Seed listings at 30m, 60m, and 90m before cutoff; verify only `<= 60m` reservable offers appear in the Expiring Soon rail. | Proposed — Should |
| FR-PAY-14 | UC-05 |  | SSLCOMMERZ V4 + Simulator | TC-120 — Complete one checkout via SSLCOMMERZ Sandbox V4 (IPN + validation API `VALID`) and exercise all 5 Simulator scenarios (Timely Success, Decline, Expiry, Replay, Late Success → Refund Review) verifying shared state-machine enforcement. | Proposed — Must |
| FR-MAINT-01 | UC-05 |  | Maintenance sweep | TC-121 — Create expired unpaid hold, past-cutoff listing, and past-deadline confirmed order; invoke `runMaintenanceSweep`; verify atomic `expired`/`missed` transitions and eligible unit release. | Proposed — Must |
| FR-WALLET-01 | UC-06 |  | Digital Ticket Wallet UI | TC-122 — Open Digital Ticket Wallet as buyer with confirmed/fulfilled Event and Bus passes; verify route/venue, seat, handover status, and custody history render while hiding other users' passes. | Proposed — Should |
| FR-BUS-02 | UC-08 |  | `bus_ticket_details`, `sale_units` | TC-123 — Submit duplicate Bus PNR across sellers (verify canonical conflict rejection) and verify Admin Eligibility Review Desk approval is required before public visibility. | Proposed — Must |
| FR-BUS-03 | UC-06 |  | `bus_ticket_details`, `ticket_ownership_history` | TC-124 — Complete confirmed Intercity Bus boarding-pass/counter handover strictly before `transfer_deadline_at`; verify order `fulfilled`, custody row appended, and post-deadline/wrong-method blocked. | Proposed — Must |
| FR-BI-01 | UC-02 |  | `view_seller_analytics` | TC-125 — Inspect Seller BI Dashboard for a new seller (expect clean zero-state KPIs) and an active seller (verify exact revenue BDT, active deals, rescued units, and avg rating match DB totals). | Proposed — Should |
| FR-ADM-01 | UC-07 |  | Admin Operations Center | TC-126 — Verify Admin Operations Center KPIs and suspend/block a user account; verify immediate session revocation and sign-in rejection (`FR-AUTH-02`). | Proposed — Should |
| FR-ADM-02 | UC-07 |  | Demo Data Studio | TC-127 — Trigger Demo Data Studio reset/re-seed as admin (verify non-admin denied); confirm curated food, event, bus, pending-review, and Train NID draft fixtures reload cleanly. | Proposed — Should |
| FR-RECOM-01 | UC-04 |  | Recommendation query | TC-128 — Verify "For You" ranks followed-seller (4) > saved-preference (3) > purchase-history (2) > location-proximity (1) offers up to 12 items, tie-broken by nearest cutoff. | Proposed — Could |
| FR-FOLLOW-01 | UC-04 |  | `followed_sellers` | TC-129 — Follow and unfollow a seller; verify composite PK prevents duplicate follow rows and followed seller rises in "For You". | Proposed — Could |
| FR-GAME-01 | UC-04 |  | `view_food_savings_leaderboard` | TC-130 — Complete multi-unit discounted food orders for multiple buyers; verify leaderboard computes exact `SUM(original_price_minor - unit_price_minor)` and ranks Top 10 descending. | Proposed — Could |
| FR-COMM-01 | UC-12 |  | `community_posts` | TC-131 — Publish Community Hub posts across `food`, `events`, `bus`, `general`, and `feedback` topics with optional `public-media` photo; verify topic filtering. | Proposed — Could |
| FR-COMM-02 | UC-12 |  | `community_likes`, `community_comments` | TC-132 — Toggle likes repeatedly (verify composite PK idempotency) and submit parent + nested child comments (`parent_id`); verify thread hierarchy renders accurately. | Proposed — Could |
| FR-COMM-03 | UC-12 |  | `community_post_edits` | TC-133 — Edit an authored community post; verify `is_edited = true` and prior title/content/topic preserved in `community_post_edits`. | Proposed — Could |
| FR-COMM-04 | UC-12 |  | `community_posts`, `reports` | TC-134 — Report an abusive post (verify moderation queue entry) and delete a post as author/admin (verify cascading deletion of comments, likes, and edit history). | Proposed — Could |
| NFR-INT-02 | Architecture |  | PostgreSQL constraints & triggers | TC-135 — Attempt raw constraint violations (invalid discount >100%, rating 6, dual hold, duplicate canonical hash) and update a listing/unit/KYC row; verify DB rejects violations and triggers log JSONB diffs into `audit_logs`. | Proposed — Must |

---

## Appendix C — Glossary · AI-use disclosure

### C.1 Domain glossary

| Term | Meaning in LastCall |
|---|---|
| **Academic Payment Simulator** | Built-in deterministic checkout harness running alongside SSLCOMMERZ Sandbox V4 to exercise Timely Success, Verified Decline, Hold Expiry, Webhook Replay, and Late/Excess Success → Refund Review through the same server-side state machine. |
| **Available** | Unsold eligible `sale_unit` with no active hold strictly before `sales_cutoff_at`. |
| **Bangladesh Railway NID Rule** | Statutory rule requiring Bangladesh Railway e-tickets to match the travelling passenger's NID or Birth Registration number, preventing unauthorised transfer and keeping Train Tickets Draft-Only in LastCall v0.2. |
| **Canonical reference (`canonical_ref_hash`)** | Private normalised hash of an issuer slug + ticket/PNR identifier indexed via `uq_canonical_ref_active_or_sold` to prevent duplicate or post-transfer re-listing. |
| **Confirmed** | Order with a timely verified payment applied atomically to its reserved `sale_unit(s)`, awaiting pickup or handover. |
| **Declined** | Terminal unpaid order closed after a verified payment decline; eligible units release, and retrying requires acquiring a new reservation (`FR-PAY-12`). |
| **Digital Ticket Wallet** | Buyer view surfacing confirmed/fulfilled Event Ticket and Intercity Bus Ticket passes alongside immutable `ticket_ownership_history`. |
| **Draft / Draft-Only** | Private unpublished listing (`draft`); mandatory permanent state for Train Tickets (NID-blocked), Coupons, and Gift Vouchers in v0.2. |
| **Dynamic time-decay pricing** | Automated BDT discount scaling defined by `discount_rules` as server time approaches a food listing's `sales_cutoff_at`, frozen at reservation time. |
| **Eligibility decision** | Attributable admin decision (`eligibility_decisions`) recording issuer source, observed status, approved handover method, and reason. |
| **Exception case** | Review record (`exception_cases`) attached to a paid order; an `open_blocking` case halts fulfilment without reversing payment or erasing completed fulfilment history. |
| **Expired** | Separate states per record: Listing (cutoff passed), Order (unpaid hold deadline passed), PaymentAttempt (local window closed with unresolved provider outcome). |
| **Fulfilled** | Confirmed order whose valid pickup or authorised Event/Bus handover was recorded before `fulfilment_deadline_at`. |
| **Held** | Exclusive temporary claim (`active_hold_order_id`) by one buyer on one or more `sale_units` acquired under `SELECT ... FOR UPDATE`. |
| **Minor units (`*_minor`)** | Integer paisa representation (`BIGINT`, `100 = ৳1.00 BDT`) preventing floating-point rounding drift. |
| **Missed** | Confirmed order whose `fulfilment_deadline_at` passed unfulfilled; triggers neither automatic refund nor restocking (`FR-LIST-08`, `FR-PAY-13`). |
| **Pending review** | Private entitlement submission (Event or Intercity Bus Ticket) queued for the Admin Eligibility Review Desk. |
| **Private evidence (`private-evidence`)** | Access-controlled Supabase Storage bucket holding seller KYC IDs and private PNR/ticket proofs, never exposed in public API responses (`NFR-PRIV-01`). |
| **Published** | Approved listing discoverable whenever at least one eligible `Available` `sale_unit` remains before cutoff. |
| **Refund review (`refund_reviews`)** | Reconciliation queue capturing verified late or excess funds (`FR-PAY-08`) without changing order status or unit allocation. |
| **Sale unit (`sale_units`)** | Individually lockable sellable lot (1..N per food listing; exactly 1 per Event or Intercity Bus listing). |
| **Sold** | Terminal permanent allocation (`sold_order_id`) after timely verified payment; never automatically restocked. |
| **SSLCOMMERZ Sandbox V4** | Official Bangladesh developer test gateway (`sandbox.sslcommerz.com`) supporting bKash, Nagad, Rocket, Visa, and Mastercard sandbox checkout with IPN + server-to-server validation. |
| **Voided** | Unpaid order closed because listing withdrawal or invalidation removed its unit's eligibility. |
| **Withdrawn** | Listing removed from further sale by seller or admin moderation; historical paid orders and audit logs remain intact. |

### C.2 AI-use disclosure & prior-work attribution

- **Faculty-approved prior-work reuse:** With explicit approval from the CSE 3412 course teacher (Rejwan Ahmed), LastCall Version 0.2 builds upon and extends Ahanaf Abtahi's prior DBMS *LastCall* project (*LastCall: Dynamic Surplus Food Rescue & Verified Ticket Marketplace*), modernising the architecture from Vanilla PHP/MySQL to Next.js (Vercel) + Supabase PostgreSQL 17 while integrating Team SAD-APJ's eligibility verification, Intercity Bus Ticketing, Bangladesh Railway NID compliance, and dual-mode payment reconciliation architecture.
- **AI tools used across versions:**
  - **OpenAI Codex** assisted during the earlier SRS v0.1 drafting pass (requirements refinement, scope separation, Lucidchart model checks, and initial traceability matrix structuring).
  - **Google Antigravity** (together with connected **Stitch**, **Figma**, and **Supabase** MCP tooling) assisted during the v0.2 architectural baseline pass with SRS v0.2 reconciliation, editable Mermaid `.mmd` authoring (`docs/03-design/diagrams/`), UI/UX design system prototyping, and unified PostgreSQL schema alignment.
- **Academic integrity statement:** AI tools serve solely as productivity and verification assistants—not student authors. Ahanaf Abtahi is the confirmed student project coordinator for Team SAD-APJ. All Team SAD-APJ students remain fully responsible for reviewing, verifying, testing, and defending every requirement, diagram, schema invariant, and code artifact submitted for Milestones P3–P7. All acceptance and security tests listed in Appendix B remain **proposed** until executed and evidenced in `docs/06-testing/`.
