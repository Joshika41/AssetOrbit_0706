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
| MT-01 / MT-02 | Maintenance & Inspections | PENDING REDESIGN | Prior Batch B audit only verified pre-existing Phase 8 UI |
| TR-01 | Asset Transfers | PENDING REDESIGN | Prior Batch B audit only verified pre-existing Phase 8 UI |
| CM-01 / CM-02 | Compliance & Document Vault | PENDING REDESIGN | Prior Batch B audit only verified pre-existing Phase 8 UI |
| CS-01 / CS-02 | Lifecycle Cost Intelligence | PENDING REDESIGN | Prior Batch B audit only verified pre-existing Phase 8 UI |
| IM-01 / IM-02 / IM-03 | Immersive 3D / WebGL + Canvas 2D fallback | OPEN | Pending dedicated Batch D visual acceptance |
