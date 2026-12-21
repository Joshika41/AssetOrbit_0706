# Overview — operational command centre (/)

## OV-01 — Exact composition
Visual anchor: the readiness/action decision area, not a huge hero or four equally weighted charts. The previous view was rows of generic cards with excessive height. Compose a 12-column desktop workspace (inside 248px shell):
```text
| Operational overview / workspace + Asset registry | panoramic equipment crop |
| total portfolio     | ready / eligible     | readiness blockers | active PM    |
| READINESS INTELLIGENCE (7 columns)         | PRIORITY ACTIONS (5 columns)      |
| donut + four labelled counts, evidence    | 3–4 actionable rows + see all     |
|--------------------------------------------------+----------------------------|
| PORTFOLIO STATUS (5)                      | MAINTENANCE DUE (7)               |
| segmented bars + scope                    | actual chronological dates        |
| RECENT ASSETS (8)                        | ORBITBRIEF ENTRY (4)             |
```
- Hero ~150–175px high at desktop but compact 100–140 if viewport short; industrial-overview.webp right 45–50%, directional navy fade into text left; H1 ~34/1.15, actual org name + "Asset lifecycle and readiness" context, Asset registry button. Do not invent personal greeting, sensor live status, long description or large empty banner. Light uses porcelain gradient into image with dark text or dark intentional hero with white text; all contrast validated.
- KPI four 3-column cards, height ~104–120, icon tile 40px, label and metric. Use tinted semantic edge/mini indicators only for data. Clicking actionable card leads to relevant route/valid filter, with visible focus. Don't make whole card a link if it has nested controls. At <=1023 2×2; at 390 two cards or stacked if long, no horizontal scroll.
- Row 3 7/5 columns, ~300–340px target at 1440. Readiness panel has legend immediately beside donut (center count + "Eligible assets"), 180–215px donut, custom tooltip; legend counts and actual percentages, rows clickable when filter route supported. Under chart show informative eligible/retired note and optional compact evidence coverage with actual definition. Priority actions use severity, asset label, title, recommended action, direct navigation. Scroll internal only if >4 items; "All actions" goes to readiness. Empty queue says no recorded blockers/warnings only after successful query; do not imply all ready.
- Row 4 portfolio 5 / maintenance 7: compact actual lifecycle segmented bar, counts; next due vertical date cards (calendar day + month, title, asset name, overdue/upcoming). Limit dashboard preview 3–5. Use actual local date interpretation; if due today show due today, not overdue. Maintenance route accessible.
- Row 5 recent assets list 8 columns with image thumbnail, ID, name, place, lifecycle state and relevant due date if recorded; direct Passport. OrbitBrief entry 4 columns with asset selector or CTA "Open OrbitBrief" to readiness/selected asset. Do not automatically call Gemini; no fake summary. Explain one line "Generate an advisory from recorded readiness and cost evidence." If no eligible asset scope, safe disabled state. May place a smaller OrbitBrief CTA in priority area as discoverable without adding excessive text. See 06 AI.
- At 1280×800, hero/KPIs + main insights appear without mandatory scroll beyond main row; don't enforce rigid fold. At tablet row columns may stack; mobile all panels one column with donut/legend vertical. Touch tooltip counterparts via legend. Leave recent assets reachable.

## OV-02 — Data contracts
Source hints from Phase 10: `routes/_layout/index.tsx`; `components/Orbital/Intelligence.tsx`; `PriorityActionList.tsx`. Confirm latest generated client and cache conventions. Use:
| Element | Existing service | Derivation |
| --- | --- | --- |
| Total assets | AssetsService.listAssets (org scope) | backend summary.total rather than preview length, retired count from summary |
| Ready | ReadinessService.getOrganizationReadiness | summary.ready + eligible denominator as defined in 01 |
| Blockers | ReadinessService.getActionCentre | blocker_count, warning_count; not distinct asset count |
| Active PM | LifecycleService.listPreventiveSchedules | active records; only compute global count from complete result or authoritative aggregate, not paginated preview |
| Readiness graph | org readiness summary | state distribution; retired/N/A separate |
| Priority rows | action centre | backend ordered items; use verified destination_route or valid asset route |
| Portfolio distribution | asset summary | draft, active, in_maintenance, retired |
| Maintenance timeline | active schedules | sort next_due_date, resolve assets from loaded authorized list/metadata; no per-row N+1 queries |
| Recent assets | listAssets | sort_by updated_at with appropriate preview limit; site names via OrganizationsService.listSites (shared cache) |

Mark partial data honestly where API returns paginated subsets. Preserve no-data/error independently per panel; show skeleton only when no data, "Refreshing" subtle when stale data retained; if request fails display — + retry, not zero. Use exact labels and scope current workspace. No artificial trend/sparkline, KPI "improvement" percentage, compliance aggregate in overview unless data already cached/necessary. Reuse cached readiness/actions, do not add extra LLM or expensive routes to cold Overview. If Org context loading show shell + skeleton, not "Set up workspace" before membership is known.

## OV-03 — Visual/functional acceptance
Compare before/after actual screenshots at same viewport, theme/org/scroll/settled data. Check hero, KPI composition, 7/5 chart/action row, smaller lower modules; require more than color change. Values and legend must sum to backend; zero eligible safe. Click KPI/navigation, action, due item, recent asset and OrbitBrief entry; correct route, back state and no unauthorized data. Verify real action population and no fake charts. 390px no document overflow. Run tests in 13. Required screenshots: overview-dark, overview-light, overview-laptop, overview-mobile; actual renderer and tooltip/filtered destination evidence.
