# Asset registry and Digital Asset Passport

## AR-01 — Asset catalogue (/assets)
Purpose: locate, compare, inspect and manage actual assets. Image-led Gallery by default if current preference; Table alternative equally usable. Preserve existing user view preference if present.
```text
| Asset registry                         | Register asset |
| inventory count 3 cols | lifecycle status bar + counts 9 cols |
| Search asset/code/serial | Category | Site | Department | Status | Criticality |
| active filters / reset | Showing X of Y | Sort | Gallery / Table |
| 3 or 4 image-led card columns (fit width)                |
| page navigation / result count                          |
```
- 1440 content ~1128px: 3 cards if each >=270–300 width; 1920 4; 1280 3/2; tablet 2; mobile 1. Use CSS auto-fit/minmax with safe breakpoints. Each card: 16:10 equipment image reserved, actual photo preferred, clearly labelled "Category illustration" only for fallback, actual photo label only if helpful. Bottom image gradient subtle only if overlapping text. Asset code (mono), status in one row; 16–18px name, manufacturer/model secondary if recorded, site/department name, criticality chip; lower border separator with edit/archive permission-controlled icon buttons. Whole primary card link accessible; nested controls must not activate navigation. Don't repeat category image as unique machine; use distinct archetype visual where available. Missing image neutral panel/icon.
- Top summary "Registered assets" and lifecycle segmented bar with action filters if wired. Avoid duplicating same four metrics as Overview. Search name/code/serial (existing behavior), filter category/site/department/status/criticality, sort actual supported options and correct query params. Mobile filter drawer and active filter count; clear filters; preserve search values and view on return from Passport where routing supports. Search debounce ~250–350ms; no fetch per keystroke race. Preserve server pagination; result count reflects filtered server population, not current page length; if backend summary scope independent label appropriately.
- Table: Asset image/name/model, code, category, site/location, criticality, lifecycle status, row actions; optionally department if column fits; at narrow width scroll own container. Sort controls never truncated. Accessible header/row links, no raw IDs in place of names when data available.
- Register/edit dialog with grouped Identity, Location & custody, Lifecycle & criticality, Acquisition & warranty, optional photo. Use current `AssetFormDialog` and generated fields; label required, numeric currency validation, dates, clear error, submit while pending. No retired→active if backend forbids. Archive/destructive confirmation identifies asset and consequences; preserve backend behavior and no irreversible delete disguised as archive. If no permission hide or disable with reason, backend still enforces.

## AR-02 — API contracts
`AssetsService.listAssets/createAsset/getAsset/updateAsset/archiveAsset/listAssetCategories/createAssetCategory/listAssetEvents`; `OrganizationsService.listSites/listDepartments`; photo methods in generated client `getAssetPhoto/uploadAssetPhoto` (locate class in live client). Query keys include orgId and filter dimensions, no requests with undefined org ID. Use existing photo auth streaming, no public storage or external image URLs. Blob revoke on unmount/changes; no uncontrolled request for every render. Reuse existing site/dept maps and cache. Upload extension/magic/size validation backend (document/photo 10MB constraint reported); use current limit, explain errors; no raw data encoded in logs.

## AP-01 — Passport composition (/assets/$assetId)
Asset detail must feel like a signature page, not identity text surrounded by whitespace. Top viewport identity and operational decision visible:
```text
| Assets / asset breadcrumb (header)                     |
| Digital Asset Passport                 | Edit | More  |
| Equipment image 4 cols | identity 5 cols | QR 3 cols  |
| actual lifecycle | criticality | verified readiness | warranty/due if known |
| [Identity & Specs] [History] [Maintenance] [Compliance] [Readiness] [Costs] [Anatomy*] |
| Identity tab: grouped spec table 7 cols | readiness + OrbitBrief card 5 cols |
```
- H1 "Digital Asset Passport" or asset name prominent, back link via breadcrumb. Identity hero image ~260×170 desktop, authorized photo or label "Category illustration"; name 24–28px, ID code selectable, site + department + organization, custodian if real, lifecycle, criticality. QR tile clear black-on-white with quiet zone independent of theme, print label real action; scan routes to authorized passport, no secret embedded. On mobile image then identity then QR compact; never obscure actions.
- Summary strip compact 3–4 cells with persisted lifecycle, criticality, backend readiness (load on demand or cache), next recorded maintenance/warranty if available. No fabricated operational health score or sensor readings. Preserve active vs ready distinction. Use pending and error states independently.
- Tabs remain consistent; horizontal scroll within tab strip on mobile, keyboard accessible; preserve deep link safe route state where possible. AI must be discoverable on default Identity & Specs through prominent "OrbitBrief" panel/CTA, not hidden six clicks away. On screen CTA "Generate OrbitBrief" if authorized and endpoint supported; shared response component also shown in Readiness tab. Only one mutation per explicit click (see 06). A concise visible readiness summary from actual endpoint supports decision; do not generate AI by default.
- Anatomy tab only when supported and visual fallback available; broken feature hidden behind dev feature flag or disabled with truthful "Anatomy preview unavailable" if no model. Never occupy entire screen with a blank stage and functioning-looking controls. See 11 for full quality gate.
- Identity & Specs: grouped technical spec definition list (manufacturer/model/serial, category, purchase cost/currency, acquisition date, warranty, location/custodian, description as available). Two columns desktop, one mobile, no massive empty panel. Unknown values "Not recorded" or em dash with legend; zero legitimate.
- History: vertical timeline of actual AssetEvent list, date + event icon label + summary + actor if authorized/available, newest-first with sort if supported, link record where exact accessible; loading/empty states; no reconstructed fake lifecycle ring. 
- Maintenance: asset-scoped work order, schedules, inspections, maintenance record panels; count/next due and state, open corresponding operational workspace with asset filter or clear fallback. Real existing actions only; if Passport read-only, preserve manage action in workspace. 
- Compliance: requirement evaluations and authenticated evidence vault, document state, expiry, verification, version history, download; expose existing supported upload/renew/verify in authorized interface per 08; no unsupported button. No data from other assets displayed due to broad query.
- Readiness: deterministic state and rule version/timestamp, blockers and warnings linked to exact known evidence, supporting evidence plus OrbitBrief advisory (shared panel). No AI-made changes.
- Costs: per-currency recorded acquisition/preventive/corrective/other and total, repair frequency, missing-cost caveat; link scenario cost workspace if supported; actual costs only (09).

## AP-02 — Real data and transitions
Existing generated services AssetsService.getAsset/listAssetEvents, OrganizationsService site/dept/member lists where permitted, LifecycleService listWorkOrders/listPreventiveSchedules/listInspections/listMaintenanceRecords, ComplianceService overview/doc/version/download, ReadinessService.getAssetReadiness, CostsService.getAssetCostBreakdown, ReportingService.createAssetOrbitBrief. Verify scope filters; client may filter response defensively but never use server data outside authorized org. Load only required default-view data and tab-specific queries lazily; do not refetch photo and all tabs during navigation. Use org+asset key and reset local result on switch.

## Acceptance
AR-01 screenshot gallery and table in both themes at desktop, 390px gallery/filter sheet, 1280px table. Search/filter/sort/pagination and register/edit/archive allowed/denied flows on isolated test data. AP-01 actual real passport ID, QR print and signed-out QR redirect, all tabs after data loaded, no broken images; verify maintenance and compliance records for specific asset and authenticated PDF download. Visual screenshot identity, timeline, maintenance, compliance, readiness with real OrbitBrief generated (redact sensitive values), costs, anatomy only if accepted. No mock data in runtime and no fake 3D label. Regression owner reviews.
