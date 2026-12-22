# AssetOrbit — Product Vision Alignment & Reverse Audit

> Assessed against `PRODUCT.md`, `DESIGN.md`, and `docs/ui-specs/` using implemented source, live Playwright captures, and `docs/ui-specs/STATUS.md`. No application code or database state was altered.

## 1. Requirement Classification Matrix

| Requirement / Pillar | Classification | Evidence & Notes |
| --- | --- | --- |
| **Dual-theme Orbital Intelligence identity (`DESIGN.md`)** | ALIGNED AND VERIFIED | `Manrope`/`Inter`/`IBM Plex Mono`, Midnight Telemetry & Porcelain Daylight verified across Overview, Readiness, Batch B, Batch C, and Batch D. |
| **Operational Readiness Intelligence (`RD-01`, `RD-02`)** | ALIGNED AND VERIFIED | `/readiness` reference workspace: 4 selectable KPIs, `5/3/4` top composition, evidence coverage bar, Action Centre filters, inline evidence drawer, `0px` overflow at `1440`/`1280`/`390`. |
| **Optional Gemini OrbitBrief (`AI-01`–`AI-04`)** | ALIGNED AND VERIFIED | Shared `OrbitBriefPanel` on `/readiness` & Passport; live Gemini verified (`gemini-3.5-flash-lite`, single POST, 5.4s, 3 evidence refs, disclaimer, 0 auto calls). |
| **Maintenance, Transfers, Compliance (`MT`, `TR`, `CM`)** | ALIGNED AND VERIFIED | Visually approved Batch B implementations (`a44b36e`) with real API reads, filtering, RBAC-gated actions, and `0px` mobile overflow. |
| **Lifecycle Cost Intelligence (`CS-01`, `CS-02`)** | ALIGNED AND VERIFIED | Currency-separated totals, Acquisition vs. operational spend chart, paired `7/5` Repair-vs-Replace engine with stale detection, Auditor `Save scenario` gated (`Read-only role`). |
| **Reports, Audit, Settings (`RP-01`, `AUD-01`, `GN-03`)** | ALIGNED AND VERIFIED | Grouped 4-domain report picker, event-type filter + category icons in Audit, `Appearance` tab in Settings (`46abd3e`). |
| **Organization & Platform Admin (`GN-01`, `GN-02`)** | IMPLEMENTED BUT UNVERIFIED | Existing tabs preserved; Auditor redirect from `/admin` verified, **superuser `/admin` screenshot & multi-org A→B→A switch still unverified in this cycle**. |
| **QR Scan-to-Intelligence (`QR-01`–`QR-04`)** | ALIGNED AND VERIFIED | Global `Scan Asset` trigger, strict foreign-URL/scheme rejection, manual lookup, real QR PNG upload decode (`jsQR`), `VITE_PUBLIC_APP_URL` label support, login redirect preservation (`18dc3d4`). |
| **Laptop Webcam QR Scanning (`QR-05`)** | ALIGNED AND VERIFIED | User-performed manual test passed (2026-12-23): phone-displayed AssetOrbit QR scanned via laptop webcam navigated to the Digital Asset Passport. |
| **Printed-Label & Smartphone QR Scanning (`QR-06`, `QR-07`)** | INTENTIONALLY DEFERRED | Printed-label scan on a physical registered asset remains `PENDING`; smartphone camera scanning remains `DEFERRED`. |
| **Continuous Login Orbital Animation (`IM-01`)** | ALIGNED AND VERIFIED | `16s`/`22s`/`28s` independent CSS orbital cycles, discreet pause toggle, `visibilitychange` cleanup, zero WebGL, `Replay`/`Skip` removed. |
| **Interactive Equipment Anatomy (`IM-02`, `IM-03`)** | PARTIALLY IMPLEMENTED | CNC verified live (`0%`/`50%`/`100%`, selection, light/dark); SEM verified via **fixture**; Centrifugal Pump implemented & compiled but **visually unverified**. True WebGL 3D intentionally replaced by reliable zero-WebGL layered 2.5D illustrations. |
| **Live Mutation & Negative RBAC E2E Suite** | IMPLEMENTED BUT UNVERIFIED | Demo database protected from mutation; backend unit tests and write-flow E2E tests (WO transitions, transfer approval/receive, doc upload/verify/download) need an isolated `TEST_DATABASE_URL` run. |
| **Asset-level Expense Entry / PDF Print Template** | PARTIALLY IMPLEMENTED | Print label invokes `window.print()` (no dedicated `@media print` label sheet yet); `/costs` focuses on summary & scenarios rather than a standalone expense-entry modal. |

## 2. Scorecard (Concrete Evidence)

| Dimension | Rating | Assessment |
| --- | --- | --- |
| **Functional Completeness** | Strong | Full end-to-end lifecycle modules exist and connect via shared query invalidation and Passport deep links. |
| **Workflow Integration** | Strong | Readiness → Action Centre → Maintenance/Compliance → Passport → OrbitBrief → Reports/Audit link seamlessly. |
| **Usability (First-Time User)** | Strong | Clear sentence-case headings, filter chips, empty states, and global `Scan Asset` button. First-time admins can navigate cleanly without developer help. Minor friction: Passport tab still says `3D Anatomy` while badge honestly says `Interactive 2.5D illustration`. |
| **Architecture** | Strong | Modular monolith preserved, zero unnecessary frameworks, shared `OrbitBriefPanel`, single `AnatomyExplorer` chrome, lazy route splitting (`readiness` chunk ~29 kB). |
| **Security & Isolation** | Strong | Org-keyed queries, `key={activeOrg.id}` resets, strict QR URL validation, no open redirects, private storage APIs preserved, Auditor read-only gating confirmed. |
| **Visual Quality** | High | Crisp dual-theme contrast, consistent KPI rhythm, readable separated cost bars, smooth zero-WebGL orbital motion and anatomy diagrams. |
| **Innovation** | High | Evidence-first deterministic readiness paired with opt-in Gemini OrbitBrief, QR Scan-to-Intelligence, and reliable layered anatomy. |
| **Demonstration Readiness** | High | Live on `http://localhost:8080` with real synthetic data, zero console errors, and fast local builds. |

## 3. Prioritized Findings & Gaps

### P0 — Critical Release Blockers
- *None identified* for the current local demonstration scope.

### P1 — Important Corrections (Before Final Submission / Deployment)
1. **Tab label honesty on Passport (`assets/$assetId.tsx`):** The tab label reads `3D Anatomy` while the component honestly renders an `Interactive 2.5D illustration`. Rename tab to **`Anatomy`** so UI copy matches capability precisely.
2. **Printed-label QR scan (`QR-06`):** Laptop webcam decoding from a phone-displayed QR is now **MANUALLY VERIFIED**; scan one printed label attached to a physical registered asset when ready.
3. **Isolated write-flow & RBAC verification:** Run backend unit/integration tests and verify Admin/Asset Manager/Technician write mutations + cross-tenant negative tests against an isolated `TEST_DATABASE_URL` (plus capture one superuser `/admin` screenshot).

### P2 — Meaningful Improvements
1. **Visual verification of Centrifugal Pump & live SEM:** Open a real pump asset and Meridian Campus `EDU-LAB-001` in the browser to confirm live rendering outside the fixture.
2. **Dedicated `@media print` QR label styling:** Clean print stylesheet in `AssetQrCode.tsx` so printing a label outputs a crisp sticker card without sidebar/header chrome.
3. **Multi-org switcher visual proof:** Capture an authorized `A → B → A` org switch with distinct tenant counts and roles.

### P3 — Optional Enhancements
1. **Standalone "Log expense" modal on `/costs`:** Helpful if finance users enter expenses directly from the Costs dashboard rather than only via Passport/Maintenance.
2. **Physical smartphone QR demonstration:** Deferred per current laptop-first review scope.
