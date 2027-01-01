# LastCall

**Team:** SAD-APJ · **CSE 3412 SAD Lab · Section B · Fall 2026 · UIU**  
**Course Teacher:** Rejwan Ahmed ([@rejwanahmed007](https://github.com/rejwanahmed007))

> One-line problem statement: **Urban buyers, food businesses, and ticket holders in Bangladesh** struggle with **perishable surplus food waste and unverified, fraud-prone secondary ticket trading**; our system lets them **list, verify eligibility, reserve atomically, pay via sandbox gateway or test simulator, and complete lawful pickup or authorised handover before cutoff**.

LastCall builds on and extends Ahanaf Abtahi's prior DBMS *LastCall* project (explicitly approved for reuse and expansion by the course teacher), migrating to **Next.js (App Router, TypeScript)** on **Vercel** with **Supabase PostgreSQL 17** and **Supabase Storage**.

The **academic prototype (SRS v0.2)** delivers **three live major workflows**:
1. **Surplus Food Rescue** — multi-unit food lots (`sale_units`) with dynamic time-decay discount rules and Dhaka neighbourhood pickup windows.
2. **Event Tickets** — verified organizer issuance, Admin Eligibility Review Desk vetting, canonical duplicate blocking, and immutable `ticket_ownership_history` chain of custody.
3. **Intercity Bus Tickets** — Dhaka ↔ Chattogram / Cox's Bazar / Sylhet operator routes (e.g., Green Line, Hanif, Shyamoli, Desh Travels) with operator transfer verification and boarding-pass handover.

**Train Tickets** are explicitly kept **Draft-Only (publication blocked)** because Bangladesh Railway e-tickets require passenger NID / Birth Registration identity matching and lack a public reassignment API. **Discount Coupons & Gift Vouchers** remain **Draft-Only** in this release. Checkout provides **dual-mode sandbox payment**: **SSLCOMMERZ Sandbox V4** (bKash, Nagad, Rocket, Visa, Mastercard sandbox + server-to-server IPN validation) alongside a deterministic **Academic Payment Simulator** exercising all SRS payment edge cases.

---

## Team
See [TEAM.md](./TEAM.md).

## Links
| What | Link |
|---|---|
| Software Requirements Specification (v0.2) | [docs/05-srs/SRS.md](./docs/05-srs/SRS.md) |
| Editable Design Diagrams (Mermaid `.mmd`) | [docs/03-design/diagrams/](./docs/03-design/diagrams/) |
| UI/UX Artefacts & Personas | [docs/04-ui/](./docs/04-ui/) |
| Figma prototype | [LastCall — SAD-APJ UI Prototype](https://www.figma.com/design/zrexOBm4XG7EuwuDmdTT24) |
| Stitch UI workspace | [LastCall Stitch Project](https://stitch.withgoogle.com/projects/2780855204678703474) |
| Jira board | `<add Jira board URL once sprint links are published>` |
| Live demo / deployment (Vercel) | [LastCall Live (Vercel)](https://lastcall-sad.vercel.app) |

## Deliverables
Templates live in the course repository: **[uiu-sad-lab-student-resources/templates](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/tree/main/templates)**. Completed deliverables are saved in the folders below.

| # | Deliverable | Due | Save in | Template |
|---|---|---|---|---|
| P1 | Proposal + benchmark matrix + MoSCoW | Sat, Nov 14 | [docs/01-proposal](./docs/01-proposal/) | [P1 template](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/P1-proposal-template.md) · [benchmark-matrix.xlsx](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/benchmark-matrix.xlsx) |
| P2 | Feasibility report + NPV sheet + context DFD + use cases | Sat, Nov 21 | [docs/02-feasibility](./docs/02-feasibility/) | [P2 template](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/P2-feasibility-template.md) · [NPV calculator](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/feasibility-npv-calculator.xlsx) |
| — | DFD and UML diagrams (source + PNG) | ongoing | [docs/03-design/diagrams](./docs/03-design/diagrams/) · [docs/05-srs/diagrams](./docs/05-srs/diagrams/) | [diagram starters](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/tree/main/templates/diagrams) |
| — | Figma link, personas, wireframes, usability test | from Nov 12 | [docs/04-ui](./docs/04-ui/) | – |
| — | Jira project | from Nov 28 | – | [Jira guide](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/jira-setup-guide.md) |
| P3 | Major prototype 50% | Sat, Dec 26 | [src](./src/) | – |
| P4 | Major prototype 100% + test cases | Thu, Dec 31 (online) | [src](./src/) · [docs/06-testing](./docs/06-testing/) | [test cases](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/test-cases-template.md) |
| P5 | Minor prototype 50% | Sat, Jan 2 | [src](./src/) | – |
| P6 | Complete system + security + go-live plan | Sat, Jan 9 | [docs/06-testing](./docs/06-testing/) · [docs/07-final-report](./docs/07-final-report/) | [security checklist](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/security-checklist.md) · [go-live plan](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/deployment-migration-training-plan.md) |
| P7 | SRS + final report | Sat, Jan 16 | [docs/05-srs](./docs/05-srs/) · [docs/07-final-report](./docs/07-final-report/) | [SRS](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/SRS-template.md) · [final report](https://github.com/rejwanahmed007-tutorials/uiu-sad-lab-student-resources/blob/main/templates/final-report-template.md) |

## Repository layout
```text
docs/
├── 01-proposal/       P1 deck, interviews, survey, benchmark (not added yet)
├── 02-feasibility/    feasibility report, NPV workbook, schedule (not added yet)
├── 03-design/
│   └── diagrams/      Editable Mermaid (.mmd) sources aligned with SRS v0.2
├── 04-ui/             Figma & Stitch links, personas, journey map, usability test, screen exports
├── 05-srs/            Software Requirements Specification (SRS.md v0.2) + Lucidchart PNG exports
├── 06-testing/        Test cases, UAT, security checklist
├── 07-final-report/   Deployment/migration/training plan (final report not added yet)
└── presentations/     Slide decks submitted for milestones
src/                   Next.js (App Router, TypeScript) web app & Supabase SQL migrations/seed
```

## How to run

### Prerequisites
- Node.js 20+ and `npm`
- A Supabase PostgreSQL 17 project (or Supabase CLI) with the migrations in `src/supabase/migrations/` applied and `src/supabase/seed.sql` loaded
- Optional: SSLCOMMERZ Sandbox V4 store credentials (for live sandbox gateway testing alongside the built-in Academic Payment Simulator)

### Local development (`src/`)
```bash
cd src
npm install

# Create .env.local (never commit secrets!) with:
# NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
# NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
# SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
# DATABASE_URL=postgresql://...
# SSLCOMMERZ_STORE_ID=<sandbox-store-id>
# SSLCOMMERZ_STORE_PASSWORD=<sandbox-store-password>
# SSLCOMMERZ_MODE=sandbox
# APP_URL=http://localhost:3000
# SESSION_SECRET=<32+ random hex characters>
# ENABLE_PAYMENT_SIMULATOR=true
# (src/.env.example explains every setting)

npm run dev
```

### Checks
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
`npm test` skips the two database suites unless `TEST_DATABASE_URL` names a separate test database. They create and delete rows, so they refuse the live project.

### Database schema & seed (`src/supabase/`)
Apply the SQL files in order against Supabase PostgreSQL 17:
1. `src/supabase/migrations/0001_lastcall_core.sql` — 33 core tables (`app_settings`, auth/KYC, multi-unit catalogue, dual payments, community), CHECK constraints, partial unique indexes, and RLS defense-in-depth
2. `src/supabase/migrations/0002_views_and_triggers.sql` — 4 `security_invoker` views (`view_seller_analytics`, `view_listing_reviews`, `view_food_savings_leaderboard`, `view_public_catalogue`), JSONB audit triggers, and domain guard triggers
3. `src/supabase/migrations/0003_storage_buckets.sql` — `public-media` (public) and `private-evidence` (private) storage buckets
4. `src/supabase/migrations/0004_community_comment_images.sql` — optional picture on community comments
5. `src/supabase/seed.sql` — curated synthetic demo accounts, multi-unit food lots, event & intercity bus tickets, pending review items, Train NID-blocked draft, and community posts

## Definition of Done
A story is Done only when: acceptance criteria pass (checked by another member) · merged via a reviewed PR · tests pass · runs from a fresh clone · errors handled · Jira updated.

## Team rules
- Every change goes through a **branch + pull request**; another member reviews.
- Branch names: `feature/<JIRA-KEY>-short-name`. Commits: `feat(<JIRA-KEY>): …`, `fix: …`, `docs: …`, `design: …`.
- Diagram **sources** (`.mmd`, Lucidchart links) are committed, not only images.
- Never commit `.env`, `.env.local`, or live/sandbox secrets.

## AI use disclosure
- **Prior work reuse:** With explicit approval from the course teacher (Rejwan Ahmed), LastCall builds upon and extends Ahanaf Abtahi's prior DBMS *LastCall* project into a Next.js + Supabase SAD Lab system.
- **AI tools used:**
  - **OpenAI Codex** assisted with earlier SRS v0.1 drafting, requirements review, scope structuring, and initial traceability mapping.
  - **Google Antigravity** (together with Stitch, Figma, and Supabase MCP tooling) assisted in SRS v0.2 reconciliation, editable Mermaid diagram authoring, UI/UX design system generation, repository documentation, and PostgreSQL schema alignment.
- **Academic responsibility:** AI tools act strictly as assistance tools, not student authors. Team SAD-APJ members review, verify, and take full responsibility for defending every requirement, diagram, schema decision, and implementation artifact.
