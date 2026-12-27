# Formative Usability Test Plan, Pre-Audit & Observation Log — LastCall

**Project:** LastCall — Surplus Food Rescue & Verified Ticket Marketplace  
**Course:** CSE 3412 — System Analysis and Design Lab (Section B, Fall 2026) · UIU  
**Team:** SAD-APJ (Ahanaf Abtahi · Shawli Sharmin Prionti · Shahriar Alom Joy)  
**Deliverable:** Week 3 UI Design Track — Milestone 2 (`docs/04-ui/usability-test.md`)  
**Requirements Verified:** `NFR-USE-01` (Usability), `NFR-ACC-01` (Keyboard Accessibility), `NFR-COMP-01` (360 px & 1280 px Layout Integrity)

> **Status & Academic Honesty Notice:** Consistent with SRS v0.2 §5 (*"All targets below are proposed acceptance criteria aligned with Decision D5 (not claimed as executed results in this specification revision)"*), **no external human usability sessions have been fabricated here**. Section 3 records our team's **Internal Heuristic Walkthrough (Pre-Pilot Findings & Design Fixes)** conducted against Nielsen's 10 Heuristics during prototype creation, while Section 4 provides the structured **Pilot Participant Observation Log** ready to be populated when 4 consenting target users complete the clickable Figma/Next.js prototype exercise prior to P6 (9 Jan 2027) / P7 final evaluation.

---

## 1. Objectives & Acceptance Criteria

| Requirement | Target / Rubric | Measurement Method |
|---|---|---|
| **SRS `NFR-USE-01`** | At least **3 of 4** consenting first-time participants find and reserve the specified eligible offer **unaided within 3 minutes (180 s)** each. | Stopwatch from Marketplace Home load to `Held` / Checkout confirmation screen; record exact completion time (`s`), errors, and any moderator prompt (prompted runs do not count as unaided). |
| **Week-03 Milestone 2** | At least **3 target users** try a core workflow task; document **3 concrete findings and 3 resulting UI fixes**. | Think-aloud session on clickable Figma prototype (`1280px` desktop or `390px` mobile) + live Next.js build. |
| **SRS `NFR-ACC-01`** | Complete the reservation flow using **keyboard only** (`Tab`, `Shift+Tab`, `Enter`, `Space`) with a visible focus ring at every interactive control. | Dedicated keyboard-only pass by facilitator & QA lead (`Shahriar Alom Joy`). |
| **SRS `NFR-COMP-01`** | Zero clipped controls and zero horizontal page scrolling at **360 px** and **1280 px** CSS widths in recorded stable Chrome. | Visual + DevTools viewport audit logged with browser version and OS. |

---

## 2. Pilot Protocol & Task Scenarios

### 2.1 Participant Recruitment & Ethics
- **Target Profile:** 4 consenting first-time users (e.g., UIU undergraduate students unfamiliar with LastCall's internals, matching Buyer persona Tanvir Hasan; optionally 1 local cafe staff member or frequent Dhaka–Chattogram bus commuter).
- **Environment:** Quiet lab room or screen-shared call; record Chrome version, OS, viewport width (`1280 × 800` or `360 × 800`), and prototype build/URL.
- **Briefing Script (read verbatim):**
  > *"We are testing the LastCall interface, not you. There are no wrong answers. Please think aloud as you explore—tell us what you expect a button to do before clicking it. I will start a timer when you begin Task 1 and will only step in if you feel completely stuck."*

### 2.2 Core Test Tasks

| Task ID | Task Prompt Given to Participant | Starting Screen | Success Definition | Target Time |
|---|---|---|---|---|
| **T1 (Primary `NFR-USE-01`)** | *"It is 8:50 PM in Dhanmondi. Find an available Surplus Food Rescue box that closes within the next hour, verify the pickup window and discounted BDT price, and reserve 1 unit so your checkout hold starts."* | Marketplace Home | Participant filters/locates the eligible Dhanmondi food lot, opens detail, clicks `Reserve 1 Unit`, and reaches Checkout with active `10:00` hold timer and frozen `৳` quote — unaided. | `<= 180 s` (3 min) |
| **T2 (Bus Ticket & Payment Mode)** | *"Find a verified Dhaka to Cox's Bazar intercity bus seat, confirm that operator transfer is verified, reserve the seat, and complete a simulated payment using the Academic Payment Simulator's Timely Success trigger."* | Marketplace Home | Participant identifies the perforated `DHK -> CXB` bus stub, checks the verified transfer badge, reserves, and triggers `Timely Success` -> sees `Confirmed` + Digital Ticket Wallet pass. | `<= 180 s` (3 min) |
| **T3 (Policy Comprehension — Train NID Block)** | *"Imagine you want to resell a Bangladesh Railway train ticket from Dhaka to Sylhet. Open the Seller Listing Studio and tell us whether you can publish it live and why."* | Seller Listing Studio | Participant locates the Draft-Only Train Ticket card and accurately explains that Bangladesh Railway NID verification blocks live resale (draft-only form). | `<= 90 s` |
| **T4 (Keyboard Accessibility — `NFR-ACC-01`)** | Facilitator / QA runs T1 without touching mouse/trackpad (`Tab` / `Enter` / `Escape`). | Marketplace Home | All filter pills, listing card links, `Reserve` CTA, and checkout buttons reachable with visible `2px` Harbor Navy / Coral focus ring. | Zero traps |

---

## 3. Internal Cognitive Walkthrough & Heuristic Pre-Audit (3 Pre-Pilot Findings & Fixes)

Before inviting external pilot users, Team SAD-APJ evaluated the initial wireframe & Stitch/Figma flows against **Nielsen's 10 Usability Heuristics** (Week-03 `student-notes.md`). Three concrete usability issues were caught and fixed in the hi-fi design system before pilot testing:

| # | Heuristic Violated | Pre-Pilot Finding | Concrete Design Fix Implemented | Affected Screens |
|---|---|---|---|---|
| **F-01** | **#1 Visibility of System Status & #5 Error Prevention** | On the initial checkout wireframe, the 10-minute reservation hold timer was tucked inside a small order-summary row, and dynamic food pricing made it unclear whether a buyer's quoted `৳` total could change mid-payment or what happens if payment is declined. | Added a full-width sticky **10:00 JetBrains Mono Hold Countdown Bar** at the top of Checkout paired with an explicit **"Price Locked at ৳280 (Frozen Quote · FR-ORDER-04)"** badge, plus inline policy copy stating that a **Verified Decline** ends the hold and releases stock so the user knows to reserve again rather than retrying a dead hold. | Checkout — Dual Mode (`1280px` & `390px`) |
| **F-02** | **#2 Match Between System and Real World & #5 Error Prevention** | Sellers opening the Listing Studio initially saw "Train Ticket" beside "Bus Ticket" with identical visual weight, risking wasted data entry before discovering that Bangladesh Railway NID rules prevent live publication. | Separated live verified categories (`Food Rescue`, `Event Ticket`, `Intercity Bus Ticket`) from **`Draft-Only` categories** (`Train Ticket`, `Coupons & Vouchers`) and placed a high-contrast Warm Ochre **Bangladesh Railway NID Compliance Callout** at the top of the Train tab explaining why live trading is disabled while preserving draft-form compliance (`FR-TRANS-02`, `FR-TRANS-03`). | Seller Listing Studio |
| **F-03** | **#4 Consistency & #9 Help Users Recover from Errors** | Combining **SSLCOMMERZ Sandbox** (bKash/Nagad/Card) and the **Academic Payment Simulator** in one flat radio list blurred which controls belong to the real Bangladesh test gateway versus the SRS deterministic test harness—especially on `390px` mobile screens. | Split Checkout into two clearly labeled cards: **(A) Primary Payment — SSLCOMMERZ Sandbox (bKash · Nagad · Card)** and **(B) Academic Payment Simulator (SRS Verification Harness)** with an explicit `SIMULATION MODE` tag, 5 single-click deterministic outcome buttons (`Timely Success`, `Verified Decline`, `Hold Expiry`, `Webhook Replay`, `Late Success -> Refund Review`), and a collapsible live `OrderEvent` trace showing plain-language next steps. | Checkout — Dual Mode (`1280px` & `390px`) |

---

## 4. External Pilot Observation Log (To Be Populated During Pilot Runs)

> **Instructions for Test Facilitator (`Shawli Sharmin Prionti` / `Shahriar Alom Joy`):** Record exact test metadata and fill one row per consenting participant. Do not coach participants during timed runs.

**Session Metadata:**
- **Prototype / Build Version:** Figma Prototype ([`zrexOBm4XG7EuwuDmdTT24`](https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24)) & Stitch Hi-Fi Suite ([`2780855204678703474`](https://stitch.withgoogle.com/projects/2780855204678703474)) / _Vercel preview URL pending Wave 2_
- **Browser & OS:** _Pending (e.g., Chrome 13x on Windows 11 / Android 14)_
- **Viewports Tested:** `1280 × 800` (Desktop) and `360 × 800` (Mobile)
- **Date Conducted:** _Pending (target: before P6 — 9 January 2027)_

### 4.1 Participant Results Table (`NFR-USE-01`: Goal ≥ 3/4 Unaided in ≤ 180 s)

| Participant ID | Role / Background | Viewport | T1 Time (s) | T1 Unaided? (Y/N) | T2 Time (s) | T3 Pass? (Y/N) | Observed Errors / Confusion | Assistance Given | SEQ Rating (1–7) |
|---|---|---|---|---|---|---|---|---|---|
| **P1** | _Consenting student #1_ | `1280px` | — | — | — | — | _Pending pilot run_ | — | — |
| **P2** | _Consenting student #2_ | `360px` | — | — | — | — | _Pending pilot run_ | — | — |
| **P3** | _Consenting student #3_ | `1280px` | — | — | — | — | _Pending pilot run_ | — | — |
| **P4** | _Consenting student #4_ | `360px` | — | — | — | — | _Pending pilot run_ | — | — |
| **Summary** | **Target: ≥ 3 / 4 Pass** | Both | **Avg: —** | **— / 4** | **Avg: —** | **— / 4** | — | — | **Avg: —** |

### 4.2 Pilot Findings & Post-Test Fixes Log (Populate Immediately After Pilot)

| Finding ID | Observed in Participants | Severity (Blocker / Major / Minor) | Observed User Behavior & Quote | Root Cause | Implemented UI Fix & Re-Test Status |
|---|---|---|---|---|---|
| **PF-01** | _Pending_ | _Pending_ | _To be recorded after pilot_ | _To be analyzed_ | _To be fixed & re-verified_ |
| **PF-02** | _Pending_ | _Pending_ | _To be recorded after pilot_ | _To be analyzed_ | _To be fixed & re-verified_ |
| **PF-03** | _Pending_ | _Pending_ | _To be recorded after pilot_ | _To be analyzed_ | _To be fixed & re-verified_ |

---

## 5. Accessibility & Responsive Verification Checklist (`NFR-ACC-01`, `NFR-COMP-01`)

| Check | Standard | Target Outcome | Status |
|---|---|---|---|
| Body text contrast against Warm Alabaster `#FAF8F5` and Pure White `#FFFFFF` | WCAG 2.1 AA (`≥ 4.5 : 1`) | `#162040` = `14.8:1` / `15.6:1`; `#4B5568` = `7.5:1`; `#0B7A57` = `5.3:1`; `#8A5106` on `#FEF6E6` = `6.0:1` | Verified in token spec |
| Touch target sizing on mobile (`360px`–`390px`) | `≥ 44 × 44 px` | All category pills, filter toggles, Reserve CTAs, and bottom nav targets `≥ 44 px` height | Enforced in design system |
| Form labels & inline error recovery | Visible `<label>` (never placeholder-only) | Every auth, seller studio, and checkout field uses top-aligned visible label + inline error message with corrective fix | Enforced in Screen #6 & #10 |
| Color-independent status coding | Text + icon + color | All statuses (`Held`, `Confirmed`, `Fulfilled`, `Missed`, `Declined`, `Pending Review`, `NID Blocked`) pair explicit text label + vector icon | Enforced across all badges |
| Keyboard-only reservation flow (`NFR-ACC-01`) | Full `Tab` order + visible focus ring | Verified on live Next.js build before P4/P6 | Pending Next.js build |
| 360 px & 1280 px Chrome zero-overflow check (`NFR-COMP-01`) | Zero horizontal scroll, zero clipped CTA | Verified on live Next.js build before P4/P6 | Pending Next.js build |
