# LastCall SAD — Session Handoff (read this first)

Updated: 2027-01-01. The site is live at https://lastcall-sad.vercel.app. A project-wide fix pass was made on 1 January 2027 on top of commit `7ccbab3`; check `git log` and `git status` to see whether it has been committed and deployed.
Course: UIU CSE 3412 SAD Lab, Fall 2026, Team SAD-APJ (Ahanaf Abtahi, Shawli Sharmin Prionti, Shahriar Alom Joy). Teacher: Rejwan Ahmed.
The faculty approved reusing the earlier DBMS project (`D:\XAMPP\htdocs\lastcall`, PHP 8.2 / MySQL).
Deadline: show the updated SRS and website to faculty next week (around 3 Jan 2027).

## Goal
Port the old PHP/MySQL project into this faculty-template repo on a Vercel-compatible stack: Next.js 15 (App Router, TypeScript) + Supabase PostgreSQL 17 + Supabase Storage. The Figma prototype comes first. Update the SRS, keeping everything from the old project.

## User preferences and rules
- No AI-slop design: no purple or neon gradients, no emojis as icons, no lorem ipsum. Use real Dhaka and Bangladesh data.
- Tell the user before changing anything unexpected. Do not drop the 9 legacy Supabase tables.
- Repo rule (`AGENTS.md`): when the user says "commit", commit AND push to `origin`, then verify the remote.
- Never print or commit secrets. `src/.env.local` is gitignored.

## Decisions made
- **Categories:** 3 live categories: Surplus Food, Event Tickets, Intercity Bus Tickets (Green Line, Hanif, Shyamoli, Desh Travels).
  - Train tickets are Draft-Only because Bangladesh Railway requires NID verification (SRS FR-LIST-03 / FR-TRANS-03).
  - Coupons and Gift Vouchers are Draft-Only (Could).
- **Inventory:** Food lots are multi-unit with a time-decay discount ladder. Each Event or Bus ticket is one sale unit.
- **Payments:** Dual mode.
  - SSLCOMMERZ Sandbox V4 is the main option. The keys came from the old `.env` and are in `src/.env.local`.
  - A built-in Academic Payment Simulator has 5 outcomes: timely success, verified decline (D2), hold expiry, webhook replay, late success then refund review (D3).
- **Custody:** Ticket ownership transfers only when an order reaches Fulfilled (FR-BUS-03). A Confirmed order shows "Pending Handover".
- **Handover code:** The buyer's order shows a 6-character code. The seller must enter it to mark the order fulfilled; admins are exempt. It is derived from `SESSION_SECRET`, so no migration was needed.
- **Uploads:** 4 MB per file, because Vercel refuses bodies over 4.5 MB. Ticket listings need an uploaded proof file.
- **Demo logins:** The accounts on the login page, admin included, stay there on purpose for the faculty demo.
- **Wording:** Never use "Escrow". Use "Payment Verified" or "Verified Transfer".
- **Design system:** "Dhaka Night-Market Editorial x Boarding-Pass Utility".
  - Colors: `#FFFBF7` ivory page, `#FAF8F5` alabaster fields, `#162040` navy, `#C2410C` orange (`#9A3412` dark), `#C97A10` ochre, `#0B7A57` emerald.
  - Fonts: Bricolage Grotesque, Plus Jakarta Sans, JetBrains Mono.

## Live external assets
| Asset | ID / URL |
|---|---|
| Figma file | `zrexOBm4XG7EuwuDmdTT24` · https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24 |
| Stitch project | `2780855204678703474` · design system `assets/1229399506216620724` |
| Supabase project | `mpzoiijcsmocyksurcer` · https://mpzoiijcsmocyksurcer.supabase.co (account "aunabil-abtahi's Project") |
| GitHub | https://github.com/aunabil-abtahi/lastcall-sad (branch `main`) |

Figma has 1 page with 3 sections, 35 frames, 550 click links and 68 variables. It was matched to the live site on 2 Jan 2027, and all 35 frames are exported to `docs/04-ui/figma/`. Stitch has 10 screens, exported to `docs/04-ui/screens/`.

## What is built (all pushed)
- `docs/05-srs/SRS.md` v0.2 has 135 requirements and test cases TC-01 to TC-135, with decisions D1 to D6 resolved.
- `docs/03-design/diagrams/*.mmd` has 8 diagrams.
- `docs/04-ui/` has the personas, journey map, prototype links, usability test, and the figma and screens folders.
- `docs/06-testing/` has test-cases.md (39 cases) and security-checklist.md (OWASP Top 10:2025).
- `docs/07-final-report/deployment-migration-training-plan.md`.
- `src/supabase/` has migrations 0001 to 0004 and `seed.sql`. The live database has 33 tables, 4 views, 18 triggers, 2 buckets (`public-media`, `private-evidence`).
- `src/app/`, `src/components/` and `src/lib/` hold 32 pages and 50 API routes.
- `src/tests/` has Vitest tests.

## Verified so far
- `npm run typecheck` passes with 0 errors.
- `npm run lint` passes.
- `npm test` gives 47 passed and 6 skipped. The 6 database tests run only when `TEST_DATABASE_URL` names a separate test database. They refuse the live project and never read `.env.local`.
- `npm run build` passes.
- Browser check at 1280px and 360px: no overflow and no console errors.
- The Supabase advisors report 0 warnings on LastCall objects.

## NOT done yet — next steps
1. Create a separate test database, set `TEST_DATABASE_URL` and run the 6 database tests.
   - Vercel functions run in Seoul (`icn1`, set in `src/vercel.json`) because the Supabase database is there. Keep the two together: from another continent every query adds about 0.2 s.
2. In Vercel, set `CRON_SECRET` (daily clean-up) and `ENABLE_PAYMENT_SIMULATOR=true` (simulator for buyers). `src/.env.example` explains every setting.
3. Run a real logged-in QA pass: reserve, pay with the simulator, fulfil with the buyer's code, admin approve, and Train NID blocked.
4. Run the 4-person usability pilot and the Supabase restore check (SRS NFR-USE-01 and NFR-REC-02). These are marked pending in the docs.
5. Add real image URLs for the Event and Bus listings. The seed sets `image_url` to null for some.
6. The SRS and test docs say "pending" for anything not executed. Keep that honest and do not claim live-DB results until they are run.

## Demo logins (seed data)
- `admin@lastcall.test` / `Admin@1234`
- `food@lastcall.test`, `bakery@lastcall.test`, `events@lastcall.test`, `bus@lastcall.test`, `reseller@lastcall.test`, `buyer@lastcall.test`, `buyer2@lastcall.test`, all with `Demo@1234`.

## Tooling notes
- Figma `use_figma` calls must run one at a time. The file is already built. Pass the Figma `sessionId` only if the IDE Figma plugin gives you a new one.
- Stitch `edit_screens` works with the project ID above.
- Swarm workers could not call MCP servers. The main agent had to run those calls.
- The full original conversation transcript is at `C:\Users\aunab\.gemini\antigravity\brain\7717ce3d-fcc5-4d16-90cc-893b8c5dd05c\.system_generated\logs\transcript.jsonl`, with `walkthrough.md` and `implementation_plan.md` in the same folder.
