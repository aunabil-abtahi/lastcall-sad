# Buyer Journey Map & Major Workflow Screen Inventory — LastCall

**Project:** LastCall — Surplus Food Rescue & Verified Ticket Marketplace  
**Course:** CSE 3412 — System Analysis and Design Lab (Section B, Fall 2026) · UIU  
**Team:** SAD-APJ (Ahanaf Abtahi · Shawli Sharmin Prionti · Shahriar Alom Joy)  
**Deliverable:** Week 3 UI Design Track — Milestone 1 (`docs/04-ui/journey-map.md`)  
**Primary Role Mapped:** Buyer — **Tanvir Hasan** (see [`personas.md`](./personas.md))

---

## 1. End-to-End Buyer Journey A — Surplus Food Rescue (Dhanmondi Closing-Hour Lot)

**Scenario:** At 8:45 PM (`Asia/Dhaka`), Tanvir opens LastCall on his phone/laptop looking for an affordable dinner near Dhanmondi 27 before bakeries close at 10:00 PM.

```mermaid
journey
    title Buyer Journey A: Surplus Food Rescue (Discover -> Pickup -> Review)
    section 1. Discover
      Open LastCall & filter Food + Dhanmondi: 4: Buyer
      Scan <60m Last Chance rail & live BDT prices: 5: Buyer
    section 2. Evaluate
      Inspect pickup window & time-decay tier ladder: 4: Buyer
      Verify seller KYC badge & photo reviews: 5: Buyer
    section 3. Reserve & Pay
      Lock 1 unit with 10-min exclusive hold: 4: Buyer
      Check frozen BDT total & pay via SSLCOMMERZ / Simulator: 3: Buyer
    section 4. Pickup & Fulfil
      Show pickup code at Dhanmondi 27 counter before 10:00 PM: 5: Buyer
      Seller marks Fulfilled & order timeline updates: 5: Buyer
    section 5. Post-Fulfilment
      Submit verified photo review & see Leaderboard rank rise: 5: Buyer
```

| Stage | User Action | Screen / Touchpoint | User Thought | Feeling | Low-Point Friction | LastCall Design Opportunity (SRS Link) |
|---|---|---|---|---|---|---|
| **1. Discover** | Opens Marketplace Home, taps `Food Rescue` pill, filters `Dhanmondi` & sorts by `Expiring Soon`. | Marketplace Home (`1280px` / `390px`) | *"What can I actually pick up within the next 45 minutes without trekking across Dhaka?"* | Curious / Hungry | Listing cards on generic apps bury pickup deadlines and neighborhood names under marketing fluff. | Surface a dedicated **`<60m Last Chance` rail**, dark-glass JetBrains Mono countdown pill (`38m left`), neighborhood tag (`Dhanmondi 27`), and unit count (`3 boxes left`) above the fold (`UC-04`, `FR-SEARCH-03..04`). |
| **2. Evaluate** | Opens *Crumb & Hearth Artisan Bakery — Evening Pastry & Dinner Box*; checks portion count, pickup window progress bar, and time-decay tier ladder. | Listing Detail — Food Rescue | *"If I wait 15 minutes will it drop from 50% to 65% off, or will the last 2 boxes sell out?"* | Engaged / Calculating | Buyers fear bait-and-switch pricing or unclear pickup end times. | Render an explicit **Time-Decay Discount Ladder** (showing active tier vs. upcoming tier in mono `৳`), `Asia/Dhaka (+06:00)` pickup window bar, Seller KYC badge, and verified photo reviews (`FR-PRICE-01..03`, `FR-REVIEW-01`). |
| **3. Reserve (Hold)** | Clicks `Reserve 1 Unit — ৳280` (Signal Coral CTA). System atomically locks 1 `sale_unit` for 10 minutes (capped by sales cutoff). | Checkout — Dual Mode | *"Great, nobody else can grab my box while I open bKash—how long do I have?"* | Focused / Slight Urgency | **LOW POINT 1:** Anxiety that stock will vanish mid-checkout or price will change if a discount boundary crosses during payment. | Pin a high-visibility **10:00 JetBrains Mono Hold Timer Bar** across the top of checkout and display a **Frozen Price Quote Lock (`FR-ORDER-04`)** confirming the `৳280` price cannot fluctuate during the hold (`UC-05`, `NFR-INT-01`). |
| **4. Pay (Dual Mode)** | Selects **SSLCOMMERZ Sandbox** (bKash / Nagad / Visa) OR exercises **Academic Payment Simulator** (Timely Success, Verified Decline, Hold Expiry, Replay, Late Success). | Checkout — Dual Mode | *"Wait—what happens if my bKash PIN fails or network drops right as the timer hits 00:00?"* | Anxious / Cautious | **LOW POINT 2:** Payment ambiguity on decline/timeout causes double-charging fear or confusion about whether the hold stays active. | Separate **Primary Gateway (SSLCOMMERZ Sandbox)** cleanly from **Academic Payment Simulator** with an explicit badge; show real-time **`OrderEvent` audit trace** and plain-language recovery copy (`Declined -> Hold released; start a new reservation` or `Late Verified Payment -> Routed to Refund Review without reclaiming stock`) (`FR-PAY-04..08`, `D2`, `D3`, `NFR-AUD-01`). |
| **5. Collect / Fulfil** | Walks to Dhanmondi 27 before 10:00 PM; opens Order Detail showing pickup code `LC-8421` and seller counter address; seller confirms handover. | Buyer Orders & Fulfilment Timeline | *"I have my pickup code ready—glad I can see the exact counter cutoff so I don't miss it."* | Relieved / Satisfied | Showing up late after cutoff results in `Missed` status with no automatic refund. | Display an unmistakable `Confirmed -> Fulfilled / Missed` state stepper, pickup deadline warning banner, and in-app confirmation notice (`UC-06`, `FR-ORDER-06..12`, `FR-NOTIFY-01`). |
| **6. Review & Impact** | Uploads a photo review of the rescued pastry box and checks saved BDT / kg on the Food Savings Leaderboard. | Order Detail + Community Hub & Leaderboard | *"Saved ৳320 and 1.2 kg of food—I'll follow this bakery for next week."* | Delighted / Loyal | Unverified reviews on open platforms erode trust. | Gate reviews strictly to `Fulfilled` orders (1 per order, optional photo) and link directly to `Follow Seller` and Community Hub discussions (`FR-REVIEW-01`, `FR-FOLLOW-01`, `FR-GAME-01`, `FR-COMM-01`). |

---

## 2. End-to-End Buyer Journey B — Verified Intercity Bus Ticket Rescue (`DHK -> CXB`)

**Scenario:** Thursday afternoon, Tanvir needs an overnight AC Business seat from Dhaka to Cox's Bazar (`Green Line Paribahan`, Seat `B-4`, departing 10:30 PM from Arambagh Counter) after regular counters sold out.

| Stage | User Action | Screen / Touchpoint | User Thought | Feeling | Low-Point Friction | LastCall Design Opportunity (SRS Link) |
|---|---|---|---|---|---|---|
| **1. Discover & Filter** | Selects `Bus Tickets` category pill, filters destination `Cox's Bazar`, verifies it is a **Live Verified** bus listing (not a blocked train ticket). | Marketplace Home | *"Can I actually trust a resold Green Line seat? And why aren't train tickets listed here?"* | Skeptical / Hopeful | **LOW POINT 1:** High fraud trauma from informal bus/train resale groups; confusion over why Bangladesh Railway train tickets are excluded. | Style Bus & Event cards as tactile **perforated boarding-pass stubs** with `DHK -> CXB` route code, seat badge `B-4`, and Forest Emerald `Admin Verified Transfer` stamp; clearly surface the **Bangladesh Railway NID compliance notice** whenever Train is inspected (`FR-BUS-01..03`, `FR-TRANS-03`). |
| **2. Verify Transfer Policy** | Inspects Bus Ticket Detail: coach number (`GL-408 AC Business`), boarding counter (`Arambagh`), transfer cutoff (`9:00 PM +06:00`), operator transfer policy (`Authorized Counter Name Reassignment`), and seller trust score. | Listing Detail — Intercity Bus Ticket | *"The PNR is hidden until payment, and an admin already checked Green Line's transfer eligibility and duplicate hash."* | Reassured | Buyers worry about duplicate PNR sales across multiple buyers or sellers leaking private ticket barcodes. | Show **Admin Verification Stamp** (`Canonical Duplicate Check: Clear`, `Private Evidence: Vault-Verified`, `PNR Masked Until Confirmed`) without exposing private evidence (`NFR-PRIV-01`, `FR-EVENT-03`, `FR-BUS-01`). |
| **3. Reserve & Pay** | Locks the single discrete `sale_unit` (10-min hold, capped by transfer cutoff) and completes checkout via SSLCOMMERZ Sandbox or Simulator. | Checkout — Dual Mode | *"Seat B-4 is locked exclusively to me at ৳1,650 (down from ৳2,200)."* | Confident | Race conditions when two students tap the same last seat simultaneously. | Enforce PostgreSQL `SELECT ... FOR UPDATE` + partial unique index on active holds; show immediate HTTP 409 conflict recovery banner if another buyer reserved milliseconds earlier (`FR-ORDER-02`, `NFR-INT-01`). |
| **4. Digital Ticket Wallet & Custody Chain** | Opens Digital Ticket Wallet after `Confirmed` status; views perforated boarding pass (`DHK -> CXB`, Seat `B-4`), authorised handover instructions, and immutable custody log (`Seller -> Buyer`). | Buyer Orders & Digital Ticket Wallet | *"I have the exact transfer instructions and verified ownership trail right in my wallet before boarding."* | Secure / Relieved | **LOW POINT 2:** Confusion if an open report/exception case blocks handover or if seller misses transfer cutoff. | Display live **Chain-of-Custody timeline (`ticket_ownership_history`)**, clear `Confirmed -> Authorised Handover -> Fulfilled` status, and explicit blocking-case notice if admin opens an exception (`FR-WALLET-01`, `FR-TCKT-01..02`, `FR-ORDER-14`, `FR-ADMIN-06`). |

---

## 3. Major Workflow Screen Inventory (Week-03 Lab Guide Part B2)

This screen list covers all primary journeys, secondary dashboards, and Week-03 Milestone 2 state requirements:

| # | Screen Name | Primary Role(s) | Main Input(s) | Main Output / System Feedback | SRS Traceability |
|---|---|---|---|---|---|
| 1 | **Marketplace Home (Desktop 1280 & Mobile 390)** | Buyer, Guest | Category pills (`All`, `Food`, `Events`, `Bus`), search query, Dhaka neighborhood filter, sort (`Expiring Soon`, `Biggest Discount`) | `<60m Last Chance` rail, Food Rescue cards (countdown + pickup bar + ladder), perforated Event/Bus stub cards, Personalized "For You" strip, live impact footer | `UC-04`, `FR-SEARCH-01..04`, `FR-RECOM-01`, `NFR-COMP-01` |
| 2 | **Listing Detail — Food Rescue** | Buyer | Unit quantity (1 unit per reservation), `Reserve Unit` CTA, `Follow Seller`, `Report Listing` | Dynamic time-decay discount ladder, `Asia/Dhaka` pickup window bar, seller KYC & rating sidebar, verified photo reviews | `UC-04`, `UC-05`, `FR-PRICE-01..03`, `FR-FOLLOW-01`, `FR-REVIEW-01`, `FR-ADMIN-01` |
| 3 | **Listing Detail — Intercity Bus Ticket** | Buyer | `Reserve Seat` CTA, `Report Listing` | Perforated boarding-pass header (`DHK -> CXB`, Seat `B-4`, `AC Business`), boarding counter, transfer cutoff, operator transfer verification stamp, masked PNR privacy notice | `UC-04`, `UC-05`, `UC-08`, `FR-BUS-01..03`, `NFR-PRIV-01` |
| 4 | **Checkout — Dual Mode** | Buyer | Payment mode selection (**SSLCOMMERZ Sandbox**: bKash/Nagad/Card OR **Academic Payment Simulator** outcome trigger), Confirm / Cancel Hold | 10-min mono hold timer progress bar, frozen `৳` price receipt, deterministic simulator outcome banners (Success / Terminal Decline / Hold Expiry / Replay / Late-Success Refund Review), live `OrderEvent` trace | `UC-05`, `UC-11`, `FR-ORDER-01..05`, `FR-PAY-01..13`, `NFR-AUD-01`, `NFR-INT-01` |
| 5 | **Buyer Orders, Fulfilment & Digital Ticket Wallet** | Buyer, Seller | Pickup confirmation code / authorised handover action, submit verified photo review, open report | `Held -> Confirmed -> Fulfilled / Missed` stepper, perforated Event & Bus digital wallet passes, immutable `ticket_ownership_history` custody chain, exception-case alert | `UC-06`, `UC-07`, `UC-10`, `FR-WALLET-01`, `FR-TCKT-01..02`, `FR-NOTIFY-01` |
| 6 | **Seller Listing Studio & Dashboard** | Food Seller, Ticket Seller | Tabbed forms (`Food Lot` w/ multi-unit & time-decay tiers, `Event Ticket`, `Bus Ticket` w/ private evidence upload, `Train/Coupon/Voucher Draft-Only`), Seller KYC upload | Seller BI KPIs, live review statuses & rejection reasons, prominent **Bangladesh Railway NID Verification Compliance Callout** blocking Train publication | `UC-02`, `UC-03`, `UC-08`, `UC-09`, `FR-SELLER-01..03`, `FR-TRANS-02..03`, `FR-BI-01` |
| 7 | **Admin Eligibility Review Desk & Operations Center** | Administrator | Split-pane queue filter, 6-point eligibility checklist, `Approve` / `Reject` with mandatory reason, fraud report triage, Demo Studio reset/seed controls | Private evidence vault preview, **Canonical Duplicate Reference** check banner, blocking exception-case status on paid orders, 6 operational KPI cards | `UC-03`, `UC-07`, `UC-08`, `UC-11`, `FR-VERIFY-01`, `FR-ADMIN-01..06`, `FR-ADM-01..02` |
| 8 | **Community Hub & Food Savings Leaderboard** | Buyer, Seller | Topic filter (`Food`, `Events`, `Bus`, `General`, `Feedback`), new post/comment/like, leaderboard period filter | Discussion feed with nested comments & edit-history badge, Dhaka Food Savings Leaderboard (`৳` saved, meals rescued, verified badges) | `FR-COMM-01..04`, `FR-GAME-01` |
| 9 | **Auth & UI State Matrix (Week-03 Milestone 2)** | All Roles | Sign-in / Register credentials, role-scoped redirect, filter/form interactions | Sign-in / Register with 5-attempt throttle feedback (`NFR-SEC-03`), plus explicit **Empty, Loading (skeleton), Error, and Success** states for both a listing catalogue grid and a listing/checkout form | `UC-01`, `FR-USER-01..02`, `NFR-SEC-03`, `NFR-ACC-01`, Week-03 Milestone 2 |
