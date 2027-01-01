# Design System, Prototype Links & Screen Registry — LastCall

**Project:** LastCall — Surplus Food Rescue & Verified Ticket Marketplace  
**Course:** CSE 3412 — System Analysis and Design Lab (Section B, Fall 2026) · UIU  
**Team:** SAD-APJ (Ahanaf Abtahi · Shawli Sharmin Prionti · Shahriar Alom Joy)  
**Deliverable:** Week 3 UI Design Track — Milestones 1 & 2 (`docs/04-ui/prototype-links.md`)

---

## 1. Live Prototype Links

| Artifact | Platform | Status | Link / Identifier |
|---|---|---|---|
| **Interactive Hi-Fi Prototype & Component Library** | Figma Design | Live (1 Master Page, 3 Sections, 35 Frames, 550 Wired Prototype Links, 2 Flows; matches the live site as of 2 Jan 2027) | [LastCall — SAD-APJ UI Prototype](https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24) (`fileKey: zrexOBm4XG7EuwuDmdTT24`) |
| **Visual Design System & Generated Screen Suite** | Google Stitch | Complete (10/10 Audited Screens + Design System) | [LastCall Stitch Project](https://stitch.withgoogle.com/projects/2780855204678703474) (`projectId: 2780855204678703474`, `designSystem: assets/1229399506216620724`) |
| **Exported Stitch Screen PNGs** | Local Repo | Complete (10/10 PNGs Re-Audited) | [`docs/04-ui/screens/`](./screens/) |
| **Exported Figma Frame Snapshots** | Local Repo | Exported (35 Frame PNGs) | [`docs/04-ui/figma/`](./figma/) |
| **Brand Mark Reference** | Local Reference | Active | Hourglass mark (Deep Harbor Navy disc `#162040`, red top sand `#DC2626`, amber bottom sand `#F5B942` with a `#F8DC76` falling grain, crisp white frame) |

---

## 2. Visual Direction — "Dhaka Night-Market Editorial × Boarding-Pass Utility"

LastCall rejects generic dark-purple SaaS templates in favor of a warm, daylight-legible editorial marketplace inspired by Dhaka's evening bakery counters and crisp airline/intercity boarding passes:

- **Strict Anti-Slop Guardrails:**
  - Zero purple/indigo neon gradients or glowing ambient blur orbs.
  - Zero floating emojis used as UI icons (use clean 1.5–1.75 px stroke geometric vector icons).
  - Zero lorem ipsum — all copy uses authentic Dhaka neighborhoods (`Dhanmondi`, `Gulshan`, `Banani`, `Uttara`, `Mirpur`), real BDT (`৳`) pricing, `Asia/Dhaka (+06:00)` cutoffs, and real Bangladesh intercity bus operators (`Green Line`, `Hanif Enterprise`, `Shyamoli NR`, `Desh Travels`).
  - Zero unverified resale claims — Bangladesh Railway Train Tickets are explicitly marked **Draft-Only / Publication Blocked (NID Verification Required)**.

---

## 3. Design Tokens Reference

### 3.1 Color Palette (WCAG 2.1 AA Verified)

| Token Name | Hex | Role & Usage Rule | Contrast Reference |
|---|---|---|---|
| `bg.canvas` | `#FFFBF7` | **Warm Ivory** — primary page background (60% neutral surface) | Base canvas |
| `bg.field` | `#FAF8F5` | **Warm Alabaster** — form fields, inset panels and summary boxes | Inset surface |
| `bg.elevated` | `#FFFFFF` | **Pure White** — listing cards, ticket stubs, modals, form containers | Elevated surface |
| `bg.subtle` | `#F2EFE9` | **Warm Linen** — filter bar well, secondary metadata rows, table headers | Subtle surface |
| `border.hairline` | `#E5E0D6` | **Stone** — 1 px card borders, dividers, dashed ticket-stub perforation line | Structural hairline |
| `ink.primary` | `#162040` | **Deep Harbor Navy** — brand mark, display headlines, primary nav & default CTAs (30% authority) | `15.5:1` on `#FFFBF7`, `16.0:1` on `#FFFFFF` (AAA) |
| `ink.navyHover` | `#1E2954` | **Deep Harbor Navy (Hover/Active)** — primary button hover & dark-glass countdown pill base | `12.6:1` on `#FFFFFF` (AAA) |
| `ink.secondary` | `#4B5563` | **Slate Harbor** — body copy, descriptions, form labels | `7.6:1` on `#FFFFFF` (AAA) |
| `ink.muted` | `#646B7A` | **Warm Graphite** — captions, timestamps, secondary metadata | `5.3:1` on `#FFFFFF` (AA) |
| `accent.brand` | `#C2410C` | **LastCall Orange** — primary **Reserve** and **List an Item** buttons, active navigation underline | `5.2:1` with `#FFFFFF` (AA) |
| `accent.brandHover` | `#9A3412` | **LastCall Orange (Hover)** — hover state of the orange buttons | `7.3:1` with `#FFFFFF` (AAA) |
| `accent.red` | `#DC2626` | **Signal Red** — used *sparingly* for `<60 min` urgency, the hold timer, errors and destructive actions | `4.8:1` on `#FFFFFF` (AA) |
| `accent.redInk` | `#B91C1C` | **Signal Red Ink** — small error/urgency text on light surfaces (`#FDECEC` tint) | `6.5:1` on `#FFFFFF`, `5.7:1` on `#FDECEC` (AA) |
| `accent.ochre` | `#C97A10` | **Warm Ochre** — Intercity Bus & Event Ticket borders, boarding-pass accents, Bangladesh Railway NID callout border | `3.6:1` graphical/UI contrast (AA UI) |
| `accent.ochreInk` | `#8A5106` | **Warm Ochre Ink** — text inside `#FEF6E6` transit & compliance badges | `6.0:1` on `#FEF6E6` (AA/AAA) |
| `accent.ochreTint` | `#FEF6E6` | **Warm Ochre Tint** — bus/event category pill background & NID warning surface | Soft transit tint |
| `accent.emerald` | `#0B7A57` | **Forest Emerald** — Food Rescue badges, Verified Transfer stamps, `Fulfilled` / `Confirmed` status, savings metrics | `5.3:1` on `#FFFFFF`, `4.8:1` on `#E9F7F1` (AA) |
| `accent.emeraldTint` | `#E9F7F1` | **Forest Emerald Tint** — verified status badge & food rescue pill fill | Soft trust tint |

### 3.2 Typography Scale

| Level | Font Family | Weight | Desktop Size / Line Height | Usage & Rules |
|---|---|---|---|---|
| `display-lg` | **Bricolage Grotesque** | `700` | `40px / 1.12` (`-0.025em`) | Marketplace hero headline, empty-state display |
| `heading-xl` | **Bricolage Grotesque** | `700` | `28px / 1.2` (`-0.02em`) | Listing detail title, page headers |
| `heading-md` | **Bricolage Grotesque** | `600` | `20px / 1.3` (`-0.015em`) | Section headers (`<60m Last Chance`, `Digital Ticket Wallet`), card titles |
| `body-md` | **Plus Jakarta Sans** | `400 / 500` | `16px / 1.5` | Default UI body copy (≥ 16 px per Week-03 accessibility baseline) |
| `body-sm` | **Plus Jakarta Sans** | `500` | `14px / 1.45` | Form labels, seller meta, secondary card metadata |
| `mono-price` | **JetBrains Mono** | `700` | `22px / 1.2` (`tabular-nums`) | Discounted `৳` price, frozen checkout total, route codes (`DHK -> CXB`) |
| `mono-timer` | **JetBrains Mono** | `600` | `13px / 1.2` (`tabular-nums`) | Countdown pills (`38m 14s`), `10:00` hold timer, seat codes (`B-4`), order IDs (`LC-2026-0842`), `Asia/Dhaka` timestamps |
| *Bangla Fallback* | **Noto Sans Bengali** | `400 / 600` | Matches body/heading | Ensures crisp rendering of Dhaka neighborhood and vendor names (`ধানমন্ডি`, `আরামবাগ`) |

### 3.3 Spacing, Grid & Radii (8-Point System)

- **Spacing Scale:** `4px` (`xs`), `8px` (`sm`), `12px` (`md-tight`), `16px` (`md`), `24px` (`lg`), `32px` (`xl`), `48px` (`2xl`).
- **Desktop Grid (`1280px`):** Max container `1200px`, 12 columns, `24px` gutter, `40px` outer margin.
- **Mobile Grid (`360px`–`390px`):** 4 columns, `16px` gutter, `16px` outer margin; zero horizontal scroll (`NFR-COMP-01`).
- **Corner Radii:** `8px` for buttons, inputs, and badges (`ROUND_EIGHT` architectural utility); `12px` for cards & ticket stubs; `9999px` (pill) strictly for category filter pills & countdown capsules.

---

## 4. Signature Domain Components

1. **Food Rescue Card:** Edge-to-edge 16:10 food photography (warm editorial photography), top-left dark-glass mono countdown pill (`rgba(22,32,64,0.88)` + red dot for `<60m`), Forest Emerald `-50% NOW` badge, Dhaka neighborhood & verified bakery row, pickup window progress bar (`20:30–22:00 +06:00`), mini time-decay step indicator (`30% -> 50% -> 65%`), struck-through original `৳` + bold mono sale `৳`, unit stock (`3 of 6 units left`).
2. **Perforated Ticket Stub Card (Event & Intercity Bus):** Two-column boarding-pass layout on `#FFFFFF` with semicircular radial cutout notches matching the `#FFFBF7` canvas and a `1px dashed #E5E0D6` tear-line separating main route/event details (`DHK -> CXB`, `Green Line · AC Business`, `Arambagh 22:30 +06:00`) from the right stub (`Seat B-4`, Forest Emerald `Admin Verified Transfer` stamp, mono `৳1,650`, `Reserve Seat` CTA).
3. **Dual-Mode Checkout Panel:** Persistent top `10:00` mono hold timer progress bar + frozen price receipt (`FR-ORDER-04`) + clearly separated **(1) SSLCOMMERZ Sandbox** (bKash / Nagad / Visa-Mastercard) and **(2) Academic Payment Simulator** (5 deterministic SRS scenario triggers + live chronological `OrderEvent` audit log).
4. **Bangladesh Railway NID Compliance Callout:** Warm Ochre `#FEF6E6` callout with `1px solid #C97A10` left accent stripe (`4px`), icon + bold heading *"Train Tickets — Draft-Only (Publication Blocked)"*, clearly citing Bangladesh Railway e-ticket NID / Birth Registration passenger verification (`FR-LIST-03`, `FR-TRANS-03`).
5. **Status Badge Matrix (Color + Icon + Text):** `Available` (Emerald), `Held` (Ochre), `Confirmed` (Navy), `Fulfilled` (Emerald solid check), `Missed` (red outline), `Declined` (red tint), `Pending Review` (Ochre tint), `Draft-Only / NID Blocked` (Linen + Ochre border).

---

## 5. Stitch Screen Suite Registry

**Stitch Project:** `2780855204678703474` ([Open in Stitch](https://stitch.withgoogle.com/projects/2780855204678703474))  
**Stitch Design System Asset:** `assets/1229399506216620724` (*LastCall — Dhaka Night-Market Editorial x Boarding-Pass Utility*)

All 10 screens below were generated and refined via Stitch MCP (`GEMINI_3_8_FLASH`) under the shared design system, visually inspected against SRS v0.2 & anti-slop guardrails (including unified circular hourglass brand mark, `৳1,650` Seat B-4 price parity, `FR-BUS-03` pending-handover custody state, zero NID/Escrow contradictions, accurate 2026 dates/weekdays, Unicode `→`, and Warm Linen mobile nav), and exported to [`docs/04-ui/screens/`](./screens/):

| # | Screen Slug & Exported PNG | Stitch Screen ID (Final) | Viewport | Core Domain Features Covered | Status |
|---|---|---|---|---|---|
| 01 | [`01-marketplace-home-desktop.png`](./screens/01-marketplace-home-desktop.png) | `e3dc14eba6af4c0f90b372112dc70281` | Desktop `1280px` | All/Food/Events/Bus pills, `Train · NID Draft-Only` pill, aligned `<60m Expiring Under 60 Minutes` rail, neighborhood/sort filter bar, Food + Event + Bus perforated stub cards, live Dhaka impact footer | Exported & Re-Audited |
| 02 | [`02-marketplace-home-mobile.png`](./screens/02-marketplace-home-mobile.png) | `ed310453cfee405aaba45824efae1b91` | Mobile `390px` | Single-column zero-overflow mobile marketplace, circular hourglass mark, `Verified Transfer` bus stub (`DHK → CXB`), Event card, Warm Linen active bottom nav (`>= 44 px`) | Exported & Re-Audited |
| 03 | [`03-food-rescue-detail.png`](./screens/03-food-rescue-detail.png) | `8f9f878f66be4dbb8f5ae081cf6b22fb` | Desktop `1280px` | Multi-unit Food Rescue lot (`3 of 6 units`), dynamic time-decay tier ladder (`30% → 50% ACTIVE FROZEN → 65%`), `Asia/Dhaka` pickup progress bar, Dec 2026 verified photo reviews, seller KYC sidebar & Follow Seller | Exported & Re-Audited |
| 04 | [`04-bus-ticket-detail.png`](./screens/04-bus-ticket-detail.png) | `c37ac97f1bc44f29ac0f8f0619ee5951` | Desktop `1280px` | Perforated boarding-pass header (`DHK → CXB`, `Sat 26 Dec`), Green Line AC Business (`SCANIA`) Seat `B-4`, Counter 3 Arambagh, Admin Verified Transfer stamp, masked PNR privacy checklist, Train NID callout | Exported & Re-Audited |
| 05 | [`05-checkout-dual-mode.png`](./screens/05-checkout-dual-mode.png) | `d96f7a93ef654330b26bfd07f6525487` | Desktop `1280px` | Sticky `08:41` mono hold timer bar, frozen `৳1,650 BDT` receipt (`FR-ORDER-04`), SSLCOMMERZ Sandbox (bKash/Nagad/Rocket/Card) + Academic Payment Simulator 5-outcome strip + live `OrderEvent` trace | Exported & Re-Audited |
| 06 | [`06-buyer-orders-wallet.png`](./screens/06-buyer-orders-wallet.png) | `7ce2a845030f428496892065f0065306` | Desktop `1280px` | `Held → Paid (Payment Verified) → Pickup Window → Fulfilled/Missed` stepper with mono code `LC-8394`, Digital Ticket Wallet perforated Bus (`Sat 26 Dec`, Counter 3 Arambagh) & Event (`Sun 20 Dec`) stubs, `ticket_ownership_history` showing `PENDING HANDOVER` per `FR-BUS-03` | Exported & Re-Audited |
| 07 | [`07-seller-listing-studio.png`](./screens/07-seller-listing-studio.png) | `5983967cf2fa47f29bdb53aabeb91063` | Desktop `1280px` | Seller BI KPI strip, Live vs Draft-Only tabs, multi-unit Food Lot form w/ time-decay tiers, prominent **Bangladesh Railway Train Tickets — Draft-Only (Publication Blocked)** NID callout, submission queue | Exported & Re-Audited |
| 08 | [`08-admin-review-ops.png`](./screens/08-admin-review-ops.png) | `d91ee3054d0041d9863f68b96108bf7f` | Desktop `1280px` | Split-pane Event & Bus Eligibility Review Desk (`৳1,650 BDT`), Coral `DUPLICATE FLAG` queue item, Private Evidence Bucket (`NFR-PRIV-01`), 6-point checklist + mandatory decision reason, blocking exception strip & Demo Studio | Exported & Re-Audited |
| 09 | [`09-community-leaderboard.png`](./screens/09-community-leaderboard.png) | `29b08616d546444aaa6bd2e788feff25` | Desktop `1280px` | Dhaka Community Discussion Hub (Food/Bus/Policy topics, edit history, nested Verified Seller reply), Dhaka Food Savings Leaderboard (`#01–#05`), Top Followed Dhaka Vendors | Exported & Re-Audited |
| 10 | [`10-auth-ui-state-sheet.png`](./screens/10-auth-ui-state-sheet.png) | `23da9c6db1c7422b8361d9dbee28b4d5` | Desktop `1280px` | Sign-In card (`NFR-SEC-03` throttle + `NFR-ACC-01` visible focus ring + demo account pills) + Week-03 Milestone 2 **Empty, Loading, Error, Success** states for Form (2×2) & Listing Grid (`৳1,650` Bus stub) | Exported & Re-Audited |

---

## 6. Figma Live Prototype Registry

**Figma File:** [LastCall — SAD-APJ UI Prototype](https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24) (`fileKey: zrexOBm4XG7EuwuDmdTT24`)  
**Master Page:** `LastCall · Complete Prototype (Desktop + Mobile)` (`0:1`) · **Wired Connections:** `550` (281 desktop, 269 mobile; on click, `Dissolve` 150ms)  
**Variables:** `68` colour, spacing and type variables. Screens use seeded demo data, and the pickup code `K7M4QX` is made up.  
**Version history:** the earlier coral design is saved as *"Before matching the live site (coral design)"*.  
**Flow Starting Points:** `Desktop Full Flow` (`7:7` — `01 Home`) · `Mobile Full Flow (390px)` (`9:7` — `M01 Mobile Home`)

| Section | Section Node ID | Frames (Node IDs) | Local Export Folder |
|---|---|---|---|
| `01 · Desktop Screens (1280px)` | `31:1781` | `01 Home` (`7:7`), `02 Food Rescue Detail` (`7:346`), `03 Bus Ticket Detail` (`7:469`), `04 Checkout (SSLCOMMERZ)` (`7:564`), `05 Order Success Receipt` (`31:1675`), `06 Order & Ticket Wallet` (`7:676`), `07 Seller Studio` (`8:7`), `08 Admin Eligibility Desk` (`8:154`), `09 Admin Ops & Moderation` (`8:302`), `10 Community & Leaderboard` (`8:408`), `11 Sign-In & Register` (`31:1740`), `13 Order with Pickup Code` (`56:4874`), `14 Seller Orders & Handover` (`56:10784`), `15 New Listing (Food)` (`56:11256`), `16 New Listing (Bus Ticket)` (`56:11857`), `17 Leaderboard` (`56:12452`), `18 My Orders` (`56:12942`) | [`docs/04-ui/figma/`](./figma/) |
| `02 · Mobile Screens (390px)` | `31:1782` | `M01 Mobile Home` (`9:7`), `M02 Mobile Food Rescue Detail` (`20:925`), `M03 Mobile Bus Ticket Detail` (`20:969`), `M04 Mobile Checkout` (`9:138`), `M05 Mobile Order Success Receipt` (`31:1700`), `M06 Mobile Order & Ticket Wallet` (`20:1013`), `M07 Mobile Seller Studio` (`20:1056`), `M08 Mobile Admin Eligibility Desk` (`20:1094`), `M09 Mobile Admin Ops & Moderation` (`20:1128`), `M10 Mobile Community & Leaderboard` (`20:1162`), `M11 Mobile Sign-In & Register` (`20:1222`), `M12 Order with Pickup Code` (`56:7707`), `M13 Seller Orders & Handover` (`56:7986`), `M14 New Listing (Food)` (`56:8474`), `M15 New Listing (Bus Ticket)` (`56:9091`), `M16 Leaderboard` (`56:9702`), `M17 My Orders` (`56:10213`) | [`docs/04-ui/figma/`](./figma/) |
| `03 · UI State Matrix` | `31:1783` | `12 Week-03 UI State Matrix` (`9:181`) | [`docs/04-ui/figma/`](./figma/) |

---

## 7. Week-03 Assignment Traceability Checklist

- **Milestone 1 (by P2):**
  - [x] Personas for all 4 main roles (`docs/04-ui/personas.md`)
  - [x] Buyer journey map & screen list (`docs/04-ui/journey-map.md`)
  - [x] Live Figma prototype link populated above (`https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24`) and synced in repo `README.md`
- **Milestone 2 (by Dec 19 / before UI exam):**
  - [x] Shared design system tokens, styles & reusable component specs (`docs/04-ui/prototype-links.md`, Stitch Asset `assets/1229399506216620724`, Figma Page `0:1`)
  - [x] Empty, loading, error and success states for both a listing grid and a form ([`10-auth-ui-state-sheet.png`](./screens/10-auth-ui-state-sheet.png) & Figma Frame `9:181`)
  - [x] Exported hi-fi Stitch screens in [`docs/04-ui/screens/`](./screens/) (10/10 Desktop & Mobile screens generated, refined, and visually audited)
  - [x] Structured formative usability test plan, pre-pilot heuristic audit (3 findings & 3 fixes), and pilot observation log (`docs/04-ui/usability-test.md`, aligned with `NFR-USE-01`)
