# Product vision, scope, and factual baseline

## Vision
AssetOrbit is a multi-tenant evidence-backed asset lifecycle intelligence platform for industrial facilities and institutional laboratories. It brings asset identity, location, maintenance, inspections, controlled transfers, documents, compliance, explainable readiness, ownership cost, reports and audit together. It supports managers, technicians, auditors, departmental users and platform administrators. The project is an MCA industrial capstone, but the interface should feel like a coherent, deployable B2B product, not a code-template demo. Provide genuine visual sophistication without undermining day-to-day operational work.

Product promise: Every asset has a story. Every decision has evidence. Use this sentence once in the login branding; do not repeat it everywhere. The principal signature is an integrated Passport + evidence-backed readiness + OrbitBrief, not a generic chatbot or live sensor simulator.

## Existing project baseline (reported/observed, not freshly audited)
- Windows workspace `D:\AssetOrbit`; React/TypeScript Vite + Tailwind, TanStack Router/Query, generated OpenAPI client, Lucide, Motion, Recharts, existing Radix/shadcn-style UI. FastAPI/SQLModel/Postgres/Supabase private vault. Existing local font and WebP assets.
- Phase 8 overlay visibly improved visual foundation, though the UI remains conventional in many routes. Much of the source already uses shared Orbital components.
- Phase 9 performance work batch-loaded cost/readiness/compliance data; 30s query stale time and no automatic focus refetch were reported. App reload/cold latency and cross-organization switching need actual regression checks.
- Phase 9C: Antigravity reported actual OrbitBrief generation for synthetic `AST-CNC-001` in Northstar Facilities, mode `gemini`, model `gemini-3.5-flash-lite`, 6.72s, one reference. That is one reported live success, not proof of current availability, arbitrary asset support or visible frontend UI.
- Phase 10 recorded checkpoint `83b53fe` on `feat/immersive-product-experience`; recovery work may be ahead of it. Do not hardcode current HEAD, assume branch state or overwrite changes. Native WebGL plus fallback was reported but screenshot still showed "3D rendering is unavailable on this device". Preserve useful code and isolate broken viewer; D remains open.
- Last inspected frontend snapshot (Phase 10 exported source) has existing routes and typed endpoints below. Validate paths/names on the LIVE repository before editing. Existing UI or server fixes after this snapshot are not assumed.
- Gemini and cloud storage are configured on backend only; no API secrets in frontend/docs/logs. Do not change environment/model/billing; check actual current status through authorized backend requests.

## Route coverage, jobs, and visual personality
| Screen/route | User job | Design character | Spec |
| --- | --- | --- | --- |
| /login, /signup, /recover-password, /reset-password | Authenticate, recover or register | Editorial cinematic split, trustworthy, calm form | 03, 11 |
| / | Understand operational health and act | Command centre, analytical and purposeful | 04 |
| /assets | Discover/manage physical assets | Image-led catalogue with dense table alternative | 05 |
| /assets/$assetId | Verify identity, evidence, history and costs | Equipment passport, sectional with prominent AI/readiness | 05, 06, 11 |
| /readiness | Understand why assets are blocked; act | Risk intelligence and explainability | 06 |
| /costs | Understand expenditure and compare options | Analytical financial decision workspace | 09 |
| /maintenance | Assign and execute operations | Work queue, schedule and inspection views | 07 |
| /transfers | Request, approve and receive asset moves | Clear controlled workflow | 07 |
| /compliance | Close evidence gaps and manage documents | Evidence centre, date-driven | 08 |
| /reports | Preview/export scoped reports | Editorial report catalogue and preview | 09 |
| /audit | Investigate factual events | Chronological audit trail with filters | 09 |
| /organizations | Manage active workspace, sites, depts, members | Structured settings workspace | 10 |
| /admin | Manage platform users as permitted | Dense, secure administration | 10 |
| /settings | Manage own profile/password | Calm account settings | 10 |
| /items | Existing template route, if retained | Preserve behavior; do not add to nav without product need | 10 |
| error/404/loading/403/no org | Recover and locate next step | Clear status and actions | 02, 03 |

## Non-negotiable semantic definitions
- Asset lifecycle status is persisted draft/active/in_maintenance/retired. Active does NOT mean ready. Criticality is independent of readiness severity.
- Readiness is deterministic policy output; states ready, attention_required, not_ready, insufficient_evidence, not_applicable. Do not implement a different scoring algorithm in client or use AI to change assessment.
- Retired/not_applicable excluded from operational readiness denominator; retain retired count separately. Use actual backend eligible population (ready + attention + not ready + insufficient evidence), not filtered page count. If zero eligible, show "No eligible assets", not 100%.
- Action blocker total counts action records, not necessarily unique assets and not necessarily critical assets; label precisely. Multiple actions on same asset are legitimate. Do not equate blocker count to not-ready count.
- Work orders, inspection outcomes, preventive schedules, compliance requirement rows and documents are distinct entities. Display counts at proper grain.
- Compliance states valid, expiring_soon, expired, missing, pending_verification, rejected, not_applicable. "Valid" is a recorded evaluation, not a global legal certification.
- Costs: historical ownership totals and future scenarios separate. No FX conversion, no cross-currency aggregation, no imputed values, no fake savings. Distinguish missing from zero.
- QR code is asset deep link, not permission bypass. Asset images may be actual authenticated photo or clearly labelled category illustration. Model anatomy may be representative, not exact OEM CAD or telemetry.
- OrbitBrief optional explanatory advisory. Backend's response mode/model/ref list/disclaimer authoritative; AI must not invent evidence, decide readiness, approve/resolve work, alter records or send sensitive info.

## Scope boundaries
Use the latest existing backend contract. Shift-handover concepts from early planning, live sensors, IoT/digital twin, predictive failure scores, offline mutation sync, asset geolocation, notification service, AI chatbot, multi-asset LLM analysis, escalation/SLA automation, and new write workflows are NOT assumed implemented. Mark as future separate requirements if desired; no fabricated UI or functionality. The current project already contains enough real depth. Better UX and selective immersive experiences are the objective.

## Priorities
P0: preserve functional/security/tenant correctness, show real visible OrbitBrief, no blank/dead scenes or mock data; accessible and performant navigation.
P1: actual comprehensive page transformation with consistent design system and screenshots.
P2: cinematic motion, realistic equipment visuals and 3D where technically reliable.
P3: optional enhancements only with owner approval and real data contracts.
