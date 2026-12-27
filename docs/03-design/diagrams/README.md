# LastCall Design Diagrams (SRS v0.2)

Editable Mermaid (`.mmd`) sources aligned with **SRS v0.2** (`docs/05-srs/SRS.md`) and the unified **Supabase PostgreSQL 17** schema (`src/supabase/migrations/`).

These sources satisfy the CSE 3412 SAD Lab requirement to commit editable diagram sources alongside exported images, and complement the 19 Lucidchart PNG exports archived in [`docs/05-srs/diagrams/`](../../05-srs/diagrams/).

| File | Diagram | SRS Section | Key v0.2 Additions Reflected |
|---|---|---|---|
| [`context-dfd.mmd`](./context-dfd.mmd) | Level 0 Context DFD | Appendix A.1 | Next.js + Supabase boundary, SSLCOMMERZ Sandbox V4 + Academic Payment Simulator, Intercity Bus & Event Issuers, BD Railway NID restriction |
| [`level1-dfd.mmd`](./level1-dfd.mmd) | Level 1 Data Flow Diagram | Appendix A.1 | 8 decomposed processes (Auth/KYC, Listing/Pricing/Eligibility Desk, Discovery, Atomic Reservation & Dual Payment, Fulfilment/Wallet, Moderation/Refunds, Community/BI, Maintenance Sweep) & 8 data stores |
| [`usecase.mmd`](./usecase.mmd) | Use Case Overview | Appendix A.2 | UC-01–UC-12 including live Intercity Bus (`UC-08`), Train NID Draft-Only, Dual Payment (`UC-05`/`UC-11`), and Community/Leaderboard (`UC-12`) |
| [`class-diagram.mmd`](./class-diagram.mmd) | Design Class Diagram | Appendix A.4 | Unified domain model covering multi-unit `SaleUnit`, `DiscountRule`, `FoodOfferDetail`, `EventTicketDetail`, `BusTicketDetail`, `DraftEntitlementDetail`, `PaymentAttempt`, `RefundReview`, `TicketOwnershipHistory`, `ExceptionCase` |
| [`seq-reservation-payment.mmd`](./seq-reservation-payment.mmd) | Reservation & Dual Payment Sequence | Appendix A.5 | `SELECT ... FOR UPDATE`, dynamic price freeze, dual SSLCOMMERZ/Simulator flow, and `alt` branches for Timely Success, Verified Decline, Hold Expiry, Webhook Replay, and Late/Excess Success → Refund Review |
| [`seq-eligibility-handover.mmd`](./seq-eligibility-handover.mmd) | Eligibility Review & Handover Sequence | Appendix A.5 | Event/Bus canonical duplicate check, private evidence vault, Admin Eligibility Review Desk, authorised handover + custody chain, vs Bangladesh Railway Train NID-blocked draft branch |
| [`state-order-payment.mmd`](./state-order-payment.mmd) | Coordinated State Machines | Appendix A.6 | Listing, SaleUnit (irreversible `Sold`), Order/Fulfilment, and Payment/Refund lifecycles |
| [`erd-logical.mmd`](./erd-logical.mmd) | Unified Logical ERD | Appendix A.7 | All 33 Supabase PostgreSQL 17 tables (`BIGINT *_minor` paisa pricing, `TIMESTAMPTZ` in `Asia/Dhaka`, `app_settings`, partial unique indexes, 4 views & guard/audit triggers) |

## Rendering
- Preview directly on GitHub or paste into [mermaid.live](https://mermaid.live/).
- Export PNGs locally with Mermaid CLI (`npx @mermaid-js/mermaid-cli -i <file>.mmd -o <file>.png`) when preparing the P7 PDF submission.
