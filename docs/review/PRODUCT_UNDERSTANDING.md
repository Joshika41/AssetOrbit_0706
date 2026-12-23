# AssetOrbit — Independent Product Understanding

> Reconstructed directly from the implemented application (`frontend/src/routes/_layout/`, `frontend/src/components/`, generated OpenAPI contracts, and `docs/ui-specs/STATUS.md`). No application source was modified during this audit.

## 1. Real-World Problem Solved
Organizations managing physical equipment across multiple sites struggle with fragmented records: purchase values sit in finance spreadsheets, calibration certificates sit in shared folders, preventive maintenance lives on whiteboards, and equipment health is judged by guesswork. AssetOrbit consolidates these into one **evidence-backed operational record per asset**, so teams can answer three concrete questions without hunting across tools:
1. *What is this asset and where is it right now?*
2. *Is it operationally ready to run—and if not, which exact recorded facts block it?*
3. *Should we keep maintaining it or plan to replace it based on recorded costs?*

## 2. Target Organizations & Users
- **Sectors:** Manufacturing plants, university/campus laboratories, healthcare/facilities engineering, and multi-site IT/infrastructure teams (currently demonstrated via seeded synthetic organizations such as **Northstar Facilities** and **Meridian Campus**).
- **Five Roles (organization-scoped):**
  - **Organization Admin (`admin`)** — full tenant structure, member/role governance, asset lifecycle, approvals, compliance verification, and cost scenario saving.
  - **Asset Manager (`asset_manager`)** — day-to-day asset stewardship, transfers, compliance review, PM schedules, and financial scenario saving.
  - **Department Manager (`department_manager`)** — department-scoped operational visibility, transfer approvals, and repair-vs-replace comparison.
  - **Maintenance Technician (`technician`)** — executes work orders, completes PM schedules and inspections, and confirms transfer receipt.
  - **Auditor / Viewer (`auditor`)** — read-only governance across inventory, readiness, compliance, audit history, reports, and cost comparison (cannot mutate records or save cost scenarios).
- **Separate Platform Role:** Superuser (`is_superuser`) for cross-platform account administration (`/admin`).

## 3. Primary Value Proposition & Differentiators
- **Deterministic Readiness Intelligence (zero black-box scoring):** Readiness states (`ready`, `attention_required`, `not_ready`, `insufficient_evidence`, `not_applicable`) are computed strictly by backend policy ([`readiness-policy-v2`](READINESS_POLICY.md)) from recorded work orders, schedules, inspections, and mandatory compliance evidence. Every blocker links to the underlying record.
- **Digital Asset Passport (`/assets/$assetId`):** Single permanent identity anchoring specs, QR label, layered 2.5D anatomy, lifecycle history, maintenance, compliance vault, readiness verdict, optional OrbitBrief advisory, and ownership costs.
- **Optional, Evidence-Grounded Gemini Advisory (`OrbitBrief`):** Explicit-click advisory summarizing recorded readiness and cost facts with verifiable evidence references and rule-based fallback. Core operations work identically if AI is disabled or offline.
- **Zero-WebGL Reliability:** Layered 2.5D SVG + Motion experiences for login orbital assembly and equipment anatomy ensure visual polish without brittle WebGL blank-canvas failures.

## 4. Implemented Modules & Actual Capabilities

| Module / Route | Implemented User Capabilities |
| --- | --- |
| **Auth (`/login`, `/signup`, `/recover`, `/reset`)** | Credential sign-in, continuous orbital emblem with discreet pause toggle, safe same-origin `?redirect=/assets/<id>` preservation through login. |
| **Overview (`/`)** | Operational command centre with KPIs, readiness distribution, maintenance due list, and asset portfolio summary. |
| **Asset Registry (`/assets`)** | Gallery & table views, search/filters, register/edit dialogs, direct Passport links. |
| **Digital Asset Passport (`/assets/$assetId`)** | Identity hero, offline QR label (`VITE_PUBLIC_APP_URL` aware) + print trigger, 7 tabs (`Identity & Specs`, `3D Anatomy`, `History`, `Maintenance`, `Compliance`, `Readiness`, `Costs`), shared `OrbitBriefPanel`. |
| **Scan Asset (global top-bar modal)** | Camera scanning (with track cleanup & 2.5s dedupe), local QR PNG/JPEG/WebP upload (`jsQR`), manual asset code/UUID/link lookup, strict foreign-URL and unsafe-scheme rejection, authorized API resolution. |
| **Readiness Intelligence (`/readiness`)** | 4 selectable state KPIs (2-col mobile), `5/3/4` top composition (Recharts donut, deterministic evidence coverage bar, discoverable `OrbitBriefPanel` with asset selector), prioritized Action Centre (search/severity/type filters, expandable details), searchable Asset Breakdown with inline evidence drawer. |
| **Maintenance & Inspections (`/maintenance`)** | 4 KPIs, WO state distribution bar, collapsible WO creation, tabbed Work Orders / Preventive Schedules / Inspections with live counts, critical-first sorting, expandable details, upcoming/overdue rail, failed-inspection-to-WO conversion. |
| **Asset Transfers (`/transfers`)** | Selectable 4-state pipeline KPIs, distribution bar, search/status filters, origin→destination visual rows, inline relocation preview in request form, approve/reject/receive workflow. |
| **Compliance & Vault (`/compliance`)** | Selectable requirement KPIs, `7/5` evidence distribution + priority attention queue, collapsible add-requirement form, filterable evidence register, RBAC verify/reject, honest `No file recorded` labels. |
| **Lifecycle Costs (`/costs`)** | Currency-separated ownership totals (`Intl.NumberFormat`), **Acquisition (capital)** separated from **Non-acquisition operational spend** bar chart, paired `7/5` Repair-vs-Replace engine with stale-input detection, Auditor read-only gating on `Save scenario`, ranked spend table (`Not recorded` for null), saved scenarios. |
| **Reports & Exports (`/reports`)** | 8 reports grouped across 4 domains (`Inventory & readiness`, `Operations & compliance`, `Financial`, `Governance`), status filter, bordered right-aligned numeric preview table, authenticated CSV/PDF export. |
| **Audit Centre (`/audit`)** | Read-only `AssetEvent` chronology, search + event-type filter, category-specific icons, `Export audit report` cross-link, mono asset links. |
| **Organization (`/organizations`)** | Org identity, `General`, `Sites`, `Departments`, and `Members & Roles` tabs scoped to active org membership. |
| **Platform Admin (`/admin`)** | Superuser-only user list, metrics, and account creation (redirects standard users/auditors). |
| **Settings (`/settings`)** | `My profile`, `Password`, `Appearance` (`Dark` / `Light` / `System`), and `Danger zone`. |

## 5. Cross-Module Lifecycle Flow
1. **Register** asset → appears in Registry, Overview totals, and gets a permanent Passport + QR label.
2. **Schedule & Maintain** (PM, WO, Inspection) → invalidates and updates Readiness state, Action Centre queue, Audit chronology, and Maintenance cost totals.
3. **Upload & Verify Compliance** → updates Compliance overview, resolves/raises Readiness blockers, and logs Audit events.
4. **Transfer** (Request → Approve → Receive) → updates assigned site/location across Registry, Passport, and Audit history.
5. **Analyze Costs & Advisory** → Repair-vs-Replace compares undiscounted future scenarios excluding sunk costs; explicit `OrbitBrief` summarizes current deterministic evidence without mutating state.
6. **Report & Audit** → exports scoped snapshots as CSV/PDF matching backend records.

## 6. Purpose & Honest Limitations of Flagship Features
- **QR Scanning (`ScanAssetDialog`):** Bridges physical assets to authorized Passports. *Limitation:* Does not bypass login or org scope; physical laptop webcam and smartphone camera scans remain pending manual device tests (image-upload decoding and manual lookup are verified).
- **Readiness Intelligence:** Transparent deterministic health evaluation. *Limitation:* Reflects **recorded** evidence only (`insufficient_evidence` is NOT safety certification, and `ready` is NOT a physical inspection guarantee).
- **Gemini OrbitBrief:** Optional, user-triggered executive summary explaining deterministic blockers/costs with deep links. *Limitation:* Never alters readiness, never runs automatically on load, requires allowlisted backend configuration, and falls back honestly to `rule_based` when disabled/unavailable.
- **Equipment Anatomy:** Educational, zero-WebGL layered 2.5D illustrations for **CNC Machining Center**, **Scanning Electron Microscope**, and **Centrifugal Pump & Motor**. *Limitation:* Generic and not to scale—not OEM CAD, no live telemetry, and unmapped equipment types display a compact honest message.
