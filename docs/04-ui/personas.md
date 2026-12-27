# User Personas — LastCall

**Project:** LastCall — Surplus Food Rescue & Verified Ticket Marketplace  
**Course:** CSE 3412 — System Analysis and Design Lab (Section B, Fall 2026) · UIU  
**Team:** SAD-APJ (Ahanaf Abtahi · Shawli Sharmin Prionti · Shahriar Alom Joy)  
**Deliverable:** Week 3 UI Design Track — Milestone 1 (`docs/04-ui/personas.md`)  
**SRS Alignment:** SRS v0.2 (§2.3 User Classes, UC-01–UC-12)

> **Methodological Note (Academic Transparency):** Consistent with SRS §1.4 and §2.3, these four personas are **proto-personas** synthesized from Dhaka university-student, local F&B closing-hour, and intercity bus-travel domain analysis prior to formal field interviews. Quotes represent typical role scenarios and should be updated once stakeholder interviews are logged.

---

## Persona 1 — Buyer (Primary Role)

| Field | Details |
|---|---|
| **Name, Age, Role** | **Tanvir Hasan**, 22 — Final-year BSc CSE student at UIU & part-time junior developer (Buyer; occasional Individual Ticket Reseller via `FR-USER-02`) |
| **Location & Context** | Lives in a shared mess in Dhanmondi; commutes across Satmasjid Road, Gulshan, and Madani Avenue; travels home to Chattogram or Cox's Bazar during semester breaks. |
| **Goals** | 1. Grab quality surplus bakery/cafe meals between 8:00 PM and 10:30 PM at 40%–65% off before closing time.<br>2. Find a verified last-minute concert pass or AC intercity bus seat (`DHK -> CTG` / `DHK -> CXB`) without risking Facebook-group scams.<br>3. Know the exact total in BDT (`৳`), remaining pickup/departure time in `Asia/Dhaka (+06:00)`, and hold countdown before paying via bKash/Nagad. |
| **Pain Points** | - *"Facebook resale groups are full of fake screenshots—you pay on bKash and the seller disappears, or two people show up with the same seat."* (illustrative scenario)<br>- Hidden fees or price jumps while checking out near closing time.<br>- Unclear whether a transport ticket is legally transferable (especially confusing bus vs. Bangladesh Railway NID-locked train tickets). |
| **Device & Tech Comfort** | Mid-range Android smartphone (360–390 px viewport, Chrome Mobile on 4G) during evening commutes + 1280 px laptop at hostel. High digital-wallet comfort (bKash, Nagad, SSLCOMMERZ). |
| **Accessibility & Local Needs** | Needs Bangla Unicode venue/area rendering (e.g., ধানমন্ডি ২৭, আরামবাগ কাউন্টার), clear `৳` tabular pricing, ≥ 44 px tap targets for one-handed mobile browsing, and non-color status badges. |
| **Key Workflows & SRS Links** | Browse/filter catalogue (`UC-04`), inspect dynamic time-decay food ladder (`FR-PRICE-01..03`), reserve with exclusive 10-minute hold (`UC-05`, `FR-ORDER-04`), pay via SSLCOMMERZ Sandbox or Academic Simulator (`FR-PAY-01..13`), track Digital Ticket Wallet & custody chain (`FR-WALLET-01`), collect food or bus/event handover (`UC-06`), leave verified photo review (`FR-REVIEW-01`), check Food Savings Leaderboard (`FR-GAME-01`) & Community Hub (`FR-COMM-01`). |

---

## Persona 2 — Food Business Seller

| Field | Details |
|---|---|
| **Name, Age, Role** | **Nusrat Jahan**, 31 — Operations Manager at *Crumb & Hearth Artisan Bakery*, Dhanmondi 27 (Approved Food Business Seller via `FR-SELLER-01..03`) |
| **Location & Context** | Manages a 14-seat bakery/cafe with daily fresh sourdough, croissants, and savory dinner boxes that cannot be sold the next morning. |
| **Goals** | 1. Publish a multi-unit surplus lot (e.g., 6 mixed pastry boxes) in under 90 seconds before the 8:30 PM rush.<br>2. Automatically step down prices via time-decay discount rules (30% off at 120 min left → 50% off at 60 min → 65% off at 30 min) instead of manually editing posts.<br>3. Verify paid pickups quickly at the counter without accidentally handing out unpaid or expired holds, and monitor weekly waste-saved KPIs. |
| **Pain Points** | - *"At 9:15 PM I am closing the register—I cannot reply to 25 Messenger DMs asking 'still available?' only for people to no-show."* (illustrative scenario)<br>- Confusing stock tracking when multiple buyers try to claim the last 2 boxes at once.<br>- No simple record of rescued kilograms and revenue recovered for owner reporting. |
| **Device & Tech Comfort** | Counter Android tablet / 1280 px POS laptop + personal smartphone. Moderate technical skill; needs single-column forms, sensible defaults, and instant pickup confirmation. |
| **Accessibility & Local Needs** | High-contrast counter-readable order codes (`LC-2026-0842`), explicit `Asia/Dhaka` cutoff timestamps, and immediate visual confirmation (`Fulfilled` vs `Missed`) with zero ambiguity. |
| **Key Workflows & SRS Links** | Complete Business Seller KYC (`FR-SELLER-01`), create multi-unit Food Rescue lot with time-decay tiers (`UC-02`, `FR-LIST-01`, `FR-PRICE-01`), monitor Seller Analytics (`FR-BI-01`), verify buyer pickup code within window (`UC-06`, `FR-ORDER-06`, `FR-ORDER-12`), track follower notifications (`FR-FOLLOW-01`). |

---

## Persona 3 — Event & Intercity Bus Ticket Seller

| Field | Details |
|---|---|
| **Name, Age, Role** | **Rafiqul Islam**, 28 — Corporate Executive & Verified Individual Reseller / Partner Desk Contact (Event & Intercity Bus Ticket Seller) |
| **Location & Context** | Travels frequently between Dhaka and Chattogram/Sylhet for client audits and attends live Dhaka concerts (ICCB, Army Stadium). Occasionally needs to resell an unused Green Line / Hanif AC Business seat or VIP concert pass when schedules change last minute. |
| **Goals** | 1. List an unused Event or Intercity Bus ticket cleanly with route (`DHK -> CXB`), coach number, seat (`B-4`), boarding point, and transfer deadline.<br>2. Upload booking/PNR evidence privately so only the Admin reviewer sees sensitive codes while buyers see a **Verified Transfer Eligible** badge.<br>3. Understand immediately why Bangladesh Railway train tickets cannot be listed for live resale instead of wasting time filling out a rejected form. |
| **Pain Points** | - *"I never want to post my real PNR or barcode publicly where someone can steal my seat before paying."* (illustrative scenario)<br>- *"I tried to resell a Suborna Express train ticket once and didn't realize Bangladesh Railway checks NID at boarding—a platform should warn me upfront."* (illustrative scenario)<br>- Stress over last-minute handover cutoffs before bus departure. |
| **Device & Tech Comfort** | iPhone / Android smartphone (390 px) & work laptop (1280 px). Comfortable uploading PDF/image receipts and reading structured policies. |
| **Accessibility & Local Needs** | Clear distinction between **public listing fields** (route, seat, coach class, boarding counter) and **private evidence vault** fields (PNR, invoice PDF, operator transfer confirmation), plus prominent compliance notice on Draft-Only categories (Train NID block, Coupons/Vouchers). |
| **Key Workflows & SRS Links** | Activate individual seller mode (`FR-USER-02`) or Event/Bus KYC (`FR-SELLER-01`), submit Event Ticket (`UC-03`) or Intercity Bus Ticket (`UC-08`, `FR-BUS-01..03`) with private evidence (`NFR-PRIV-01`), view review status/correction reasons, complete authorised handover into Buyer's Digital Ticket Wallet (`UC-06`, `UC-10`, `FR-TCKT-01..02`), inspect Train/Coupon/Voucher draft-only forms (`FR-TRANS-02`, `FR-COUPON-01`, `FR-VOUCHER-01`). |

---

## Persona 4 — Administrator (Eligibility Reviewer & Operations Moderator)

| Field | Details |
|---|---|
| **Name, Age, Role** | **Farhana Karim**, 26 — LastCall Trust & Safety Reviewer / Operations Administrator (Designated Admin Account) |
| **Location & Context** | Operates the LastCall Eligibility Review Desk and Operations Center during peak evening food windows and pre-weekend bus/event surges; also demonstrates system invariants during academic evaluations. |
| **Goals** | 1. Inspect pending Event and Intercity Bus submissions side-by-side with private evidence from the restricted bucket without leaking private files.<br>2. Catch canonical PNR/ticket-reference duplicates across sellers before approval and verify operator transfer eligibility.<br>3. Triage fraud reports without corrupting already-paid orders (opening blocking exception cases on affected unfulfilled paid orders while withdrawing unsold stock) and review late-payment refund cases.<br>4. Reset or inspect deterministic simulator fixtures cleanly via the Operations Center & Demo Studio. |
| **Pain Points** | - Switching between raw tables to check if the same Green Line PNR or concert serial was already submitted or transferred.<br>- Accidentally approving an unknown-policy or non-transferable ticket without a mandatory structured checklist and rejection reason.<br>- Tracing payment webhook replays or late verified payments without a unified chronological `OrderEvent` audit timeline. |
| **Device & Tech Comfort** | Desktop monitor (1280–1440 px, Chrome/Firefox, heavy keyboard navigation). High domain and policy proficiency. |
| **Accessibility & Local Needs** | High-density split-pane desktop layout with keyboard-accessible checklist (`NFR-ACC-01`), unmistakable red/amber warnings for duplicate canonical hashes and open blocking exception cases, and immutable audit trail (`NFR-AUD-01`). |
| **Key Workflows & SRS Links** | Approve/reject Seller KYC (`FR-SELLER-02`), review Event & Bus eligibility + canonical duplicate check (`UC-03`, `UC-08`, `FR-EVENT-03`, `FR-BUS-01`, `FR-VERIFY-01`), enforce Train NID publication block (`FR-TRANS-03`), uphold/dismiss fraud reports & open blocking exception cases (`UC-07`, `FR-ADMIN-01..06`), adjudicate late-payment refund reviews (`UC-11`, `FR-PAY-08`), operate Operations Center & Demo Studio (`FR-ADM-01..02`). |

---

## Cross-Role Design Summary

| Role | Primary Device | Core Time Pressure | Highest-Risk Moment (Design Priority) |
|---|---|---|---|
| **Buyer (Tanvir)** | Mobile 390 px + Desktop 1280 px | `<60 min` pickup cutoff & 10:00 payment hold | Trusting ticket authenticity + completing dual-mode payment before hold expiry |
| **Food Seller (Nusrat)** | Tablet / Desktop 1280 px | Closing-hour 2-hour pickup window | Fast multi-unit posting + unambiguous counter pickup verification |
| **Ticket Seller (Rafiqul)** | Mobile 390 px + Desktop 1280 px | Transfer cutoff prior to departure/event | Keeping private PNR hidden publicly + understanding Train NID block upfront |
| **Admin (Farhana)** | Desktop 1280 px+ | Pre-departure review queue | Catching duplicate canonical refs & never approving unknown transfer policies |
