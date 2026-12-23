# AssetOrbit UI Specification — Batch A Status

**Branch:** `feat/immersive-product-experience`  
**Base Checkpoint:** `9ff3687`

| Requirement ID | Area | Status | Evidence |
| --- | --- | --- | --- |
| SH-01 / SH-02 / SH-03 | Midnight-navy grouped sidebar, org switcher, theme toggle, breadcrumbs | PASS | `frontend/qa-screenshots/smoke-overview-dark.png`, `orbitbrief-light.png` |
| OV-01 / OV-02 / OV-03 | Operational Command Centre (KPIs, readiness breakdown, PM due, portfolio) | PASS | `frontend/qa-screenshots/smoke-overview-dark.png` |
| AR-01 / AR-02 | Asset Registry (gallery/table, filters, search, passport links) | PASS | `frontend/qa-screenshots/smoke-assets-dark.png` |
| DP-01 / DP-02 / DP-03 | Digital Asset Passport (identity hero, QR, 7 tabs, real records) | PASS | `frontend/qa-screenshots/smoke-passport-dark.png` |
| OB-01 / OB-02 / OB-03 | OrbitBrief (explicit POST, `AI-GENERATED (GEMINI-3.5-FLASH-LITE)`, evidence refs, rule-based fallback) | PASS | `frontend/qa-screenshots/ui-spec-v1/batch-a/after/orbitbrief-dark.png`, `orbitbrief-light.png` |
| IM-01 / IM-02 / IM-03 | WebGL2/WebGL1 + Canvas 2D procedural geometry fallback | PASS | `frontend/src/components/Immersive/SceneCanvas.tsx`, `bun frontend/tests/visual/phase10-geometry.mjs` |

## Batch B — Reference Implementation (`/readiness` only)

| Requirement ID | Area | Status | Evidence |
| --- | --- | --- | --- |
| RD-01 / RD-02 | Readiness Intelligence & Action Centre (4 selectable KPIs, 2-col mobile KPIs, 5/3/4 composition, zero 1280px legend truncation, labelled Recharts donut + evidence coverage bar, Action Centre filters & expandable rows, Asset Breakdown search/filter/evidence drawer, mobile overflow fixed 494px → 390px) | PASS | `frontend/src/routes/_layout/readiness.tsx`, `frontend/qa-screenshots/ui-spec-v1/readiness-ref/refined/` |
| AI-01 / AI-02 | Shared `OrbitBriefPanel` reused on both `/readiness` and Digital Asset Passport (`assets/$assetId.tsx`, 88 duplicate lines removed); live Gemini verified (`gemini-3.5-flash-lite`, POST count=1, 5.4s, 3 evidence refs, disclaimer, loading state seen, 0 auto calls on load) | PASS | `frontend/src/components/Orbital/OrbitBriefPanel.tsx`, `frontend/qa-screenshots/ui-spec-v1/readiness-ref/refined/readiness-orbitbrief-live-dark-1440.png` |
| MT-01 / MT-02 | Maintenance & Inspections (2-col mobile / 4-col KPI strip, WO distribution bar, tabbed queue with live counts, search + priority/status filters, critical-first sorting, expandable WO details, upcoming/overdue rail & unlinked failures panel) | PASS | `frontend/src/routes/_layout/maintenance.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-b-impl/after/maintenance-dark-1440.png` |
| TR-01 | Asset Transfers (selectable pipeline KPI strip, distribution bar, search/status filter, visual origin→destination badges, read-only & RBAC controls, inline relocation preview) | PASS | `frontend/src/routes/_layout/transfers.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-b-impl/after/transfers-dark-1440.png` |
| CM-01 / CM-02 | Compliance & Document Vault (selectable KPI tiles, 7/5 evidence distribution + priority attention queue, filterable evidence register, honest missing-file labels, Passport links & RBAC verify/reject) | PASS | `frontend/src/routes/_layout/compliance.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-b-impl/after/compliance-dark-1440.png` |
| CS-01 / CS-02 | Lifecycle Cost Intelligence (currency-separated totals, acquisition vs non-acquisition expenditure breakdown, paired 7/5 Repair-vs-Replace engine with stale-input indicator, `Save scenario` gated to Admin/Asset Manager so Auditor is read-only, ranked spend table with `Not recorded`, saved scenarios) | PASS | `frontend/src/routes/_layout/costs.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-b-impl/after/costs-dark-1440.png` |
| IM-01 | Continuous login orbital assembly (Replay/Skip removed, independent 16s/22s/28s CSS orbital cycles, discreet pause toggle, `visibilitychange` cleanup, reduced-motion safe, zero WebGL) | PASS | `frontend/src/components/Immersive/BrandFormation.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-d-refined/login-continuous-t1.png`, `login-continuous-t2.png` |
| IM-02 / IM-03 | Shared interactive layered 2.5D anatomy for CNC Machining Center, Scanning Electron Microscope (`EDU-LAB-001`), and Centrifugal Pump & Motor (6/6/5 independently displaced assemblies, Assemble/50% Mid/Explode/slider/zoom/reset, pin & list selection highlight, compact unsupported fallback, zero WebGL, `1440/1440` Passport overflow verified) | PASS (CNC live; SEM fixture; Pump unverified visually) | `frontend/src/components/Immersive/AnatomyExplorer.tsx`, `CncAnatomyDiagram.tsx`, `LayeredAnatomyDiagrams.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-d-refined/` |

## Phase 11 — QR Scan-to-Intelligence

| Requirement ID | Area | Status | Evidence |
| --- | --- | --- | --- |
| QR-01 | Global `Scan Asset` top-bar trigger & mobile-friendly modal (`Camera`, `Upload`, `Code` tabs) | PASS | `frontend/src/components/Assets/ScanAssetDialog.tsx`, `frontend/qa-screenshots/ui-spec-v1/phase-11-qr/` |
| QR-02 | Payload validation & security (rejects foreign URLs, unsafe schemes, malformed/unknown codes; preserves `/login?redirect=/assets/<id>`; resolves via authorized API) | PASS | `frontend/src/lib/qrScanner.ts` (Playwright verified: foreign/scheme/unknown rejected, manual & QR upload navigate, unauth redirect preserved) |
| QR-03 | Deployed HTTPS printable label URL (`VITE_PUBLIC_APP_URL` with `window.location.origin` fallback; no hardcoded `localhost`) | PASS | `frontend/src/components/Assets/AssetQrCode.tsx` |
| QR-04 | Real QR PNG image upload decoding (`jsQR` + `BarcodeDetector` fallback) | PASS (SIMULATED / UPLOAD) | Playwright uploaded generated QR PNG and navigated to exact Passport |
| QR-05 | Laptop webcam QR decoding & Passport navigation (QR displayed on phone screen, scanned via laptop webcam in app → reached Digital Asset Passport) | MANUALLY VERIFIED | User-performed manual verification passed (2026-12-23) |
| QR-06 | Printed-label scanning on a physical registered asset | PENDING | Awaits physical printed label attachment and scan |
| QR-07 | Smartphone camera QR scanning & physical hardware demo | DEFERRED | Deferred per laptop-first review scope |

## Batch C — Reports, Audit, Organization, Admin & Settings

| Requirement ID | Area | Status | Evidence |
| --- | --- | --- | --- |
| RP-01 | Reports & Exports (grouped 4-domain report picker, optional status filter, export pending labels, bordered right-aligned numeric preview table) | IMPLEMENTED — PENDING VISUAL REVIEW | `frontend/src/routes/_layout/reports.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-c/after/reports-dark-1440.png` |
| AUD-01 | Audit Centre (read-only chronology label, event-type filter, category icons, Export audit report link, mono asset code links) | IMPLEMENTED — PENDING VISUAL REVIEW | `frontend/src/routes/_layout/audit.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-c/after/audit-dark-1440.png` |
| GN-01 | Organization workspace (existing General/Sites/Departments/Members & Roles preserved without unnecessary rewrite) | EXISTING — VERIFIED UNCHANGED | `frontend/src/routes/_layout/organizations.tsx` |
| GN-02 | Platform Administration (explicit superuser scope note; Auditor redirect verified) | IMPLEMENTED — PENDING SUPERUSER SHOT | `frontend/src/routes/_layout/admin.tsx` (Auditor redirected away from `/admin`) |
| GN-03 | User Settings (new Appearance tab with Dark/Light/System cards reusing `useTheme()`) | IMPLEMENTED — PENDING VISUAL REVIEW | `frontend/src/routes/_layout/settings.tsx`, `frontend/qa-screenshots/ui-spec-v1/batch-c/after/settings-dark-1440.png` |

## Retained Future Requirement (Do Not Drop During Finalization)

- **QR & Hardware Demo**: QR scanner, printable asset labels, mobile scan-to-passport navigation, and physical hardware demonstration (scheduled after Batch D).

## Functional & Security Acceptance (2026-12-23)

- Backend non-mutating unit tests: **36 passed, 0 failed** (`uv run --offline --directory backend pytest tests/unit/ -v`).
- Backend static checks: `ruff check` (**All checks passed!**), `mypy app` (**Success: no issues found in 42 source files**).
- Stage 1 (9c79f99) resolved the database blocker. 59 API/CRUD and 36 unit tests passed on disposable PostgreSQL 17.12. See [baseline](../review/STAGE1_POSTGRES.md).
- Full matrix: see `docs/review/FUNCTIONAL_ACCEPTANCE.md`.

## OrbitGraph — isolated Stage 2 verification

- 97 backend tests passed on disposable PostgreSQL. The extended Playwright smoke test passed on localhost:8080.
- Passport and Readiness now expose the dependency map and list. [Verification and screenshot ledger](../review/ORBITGRAPH.md).
- QR-06, QR-07, broader lifecycle E2E and privileged visual checks retain their prior statuses.

## Stage 3.5 - Unified Readiness Intelligence

- [Policy v2 and verification matrix](../review/READINESS_POLICY.md) supersede the Stage 3 threshold discrepancy. Passport, summary, OrbitBrief, OrbitSim and operational reports share one evaluator. Actions count findings per affected asset.
- 138 tests passed on isolated PostgreSQL. Chromium smoke passed against the isolated demo. Historical QA deferrals remain unchanged.

## Stage 4 - Intelligent Action Centre

- [Priority rules, evidence and walkthrough](../review/INTELLIGENT_ACTION_CENTRE.md) cover Focus today, source links, scoped exposure and contextual simulation. Readiness policy v2 remains authoritative.
- Disposable PostgreSQL passed 145 tests. Ruff, mypy, TypeScript, changed-file Biome, Vite and extended Chromium smoke passed. Local captures cover 1440, 1280 and 390 pixels. Existing QR, lifecycle and privileged visual deferrals remain unchanged.
