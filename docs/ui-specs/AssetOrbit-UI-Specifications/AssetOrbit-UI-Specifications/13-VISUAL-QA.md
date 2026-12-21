# Visual & functional acceptance — evidence, not just a passing build

## QA-01 — Baseline and setup
Verify current working tree/commit, running frontend http://localhost:8080 and API base/proxy. Health check and actual authorized login; no test bypass hidden inside production app. Confirm dev server serves changed files (route and visual marker), browser hard refresh when appropriate, check runtime console+network. Use production build for second targeted check if available. Capture BEFORE of applicable routes in same org, role, dataset, viewport, theme, scroll=top, no browser chrome, stable content and fonts; don't compare two unrelated modes or fixtures. Avoid exposing credentials, emails/PII not needed, tokens in screenshots/trace; use approved synthetic demo account/data. 
Use separate directories: frontend/qa-screenshots/ui-spec-v1/<batch>/before and /after (or equivalent repo QA path). Clear old artifacts or name by timestamp/commit and mark current; never reuse stale screenshots. Screenshot page with visible actual data; use route-specific locator assertions, API success/empty handling, image loading/decoded, fonts ready bounded; no blanket networkidle if long polls or screenshot while skeleton or animations still settling. For motion capture sequence/video, use normal motion. For static comparison prefer reduced motion or settle actual transition. Screenshot target element/viewport, optionally full page if needed; top plus relevant scrolled states. No arbitrary wait to game load time. 
Every batch includes manually inspect screenshots at actual resolution (not only log “0 console errors”). Compare actual composition, legibility, functionality and acceptance IDs. Attach or list exact filenames and describe what visibly changed. If browser tool unavailable, cannot capture/inspect actual visuals: mark visual gate BLOCKED, don't substitute image mockup as proof. 

## QA-02 — Required screenshot and interaction matrix
For all touched routes take 1440×900 dark AND light, at 1280×800 and 390×844 both themes at least principal view and high-impact interactions; test resize/overflow on every route. If viewport/browser constraints prevent, record explicitly. At all sizes, content/controls readable, no horizontal viewport scroll (table may scroll internally). For 3D feature separately capture frames as 11. Check 200% zoom and reduced motion, keyboard, visible focus, contrast target WCAG AA (4.5:1 normal, 3:1 large and meaningful graphics/UI), touch controls.
| Screen | Loaded screenshot state | Critical interactions |
|---|---|---|
| login/signup/recover/reset | hero/form, both themes, small screen; real error state | login, auth navigation, visible password toggle, branding replay/skip |
| shell | full & collapsed nav, open org switcher, mobile nav | keyboard/collapse persistent, switch org, logout, theme |
| Overview | actual metrics, distribution legend, priority actions, due and portfolio | chart/list filters if interactive, links, correct counts, stale/empty test |
| Asset registry | gallery and table, filters + typed search, real/illustrated thumbnail | toggles, search/filter clear, register/edit sheet, passport link |
| Passport | top identity, default evidence summary with OrbitBrief entry, tabs identity/history/maintenance/compliance/readiness/costs | deep links, correct ID, QR/print, photo upload/download, tab switch; no hidden required UI |
| OrbitBrief | empty, pending, generated response with mode/ref/time, fallback, error | explicit POST, no auto calls, one live synthetic result, stale and tenant switch |
| Readiness | actual state distribution and action centre, selected filter/record | denominator and status labels, action deep link, no data |
| Costs | actual composition, currency, result comparison, scenario history | comparable totals/assumptions, validation, save permissions |
| Maintenance | Work Order queue + detail/create, PM and inspection tabs | actual filters, allowable transitions, due status and failure linkage |
| Transfers | actual queue, request form and timeline/status | current/destination diff, no-op rejected, permissions |
| Compliance/vault | evidence summary and expiry, actual document rows + version panel | upload/renew/verify permission, secure download, expired/missing |
| Reports | actual report choices/filter/preview | all report types, real CSV/PDF exports |
| Audit | actual events and selected detail | search and filter, deep links |
| Organization | General, Sites, Departments, Members & Roles, org switcher | authorized A→B→A, real list, role scope, reload, errors |
| Admin/settings | real users/account, role-restricted or readonly state | authorization guard, settings and forms, no credential display |
| Anatomy | normal assembled, mid-separation, exploded, selected, reassembled; forced fallback assembled/exploded | actual changing pixels and selected parts, context loss+resize, mobile/reduced motion |

Screenshots of empty/error/fallback fixture states must be clearly named fixture, not misrepresented as real backend. Read-only actual smoke by default. Test writes against isolated approved test DB/tenant, mock edge cases if no test environment, explicitly label. Do not add test-only routes, hidden forced-data logic or public credentials to production. 
## QA-03 — Visual scorecard (every requirement is a gate)
Mark PASS/FAIL/BLOCKED with evidence for:
- **V1 Composition:** distinct hierarchy driven by work (overview has balanced action/metrics, registry has actual gallery, passport evidence, costs actual comparison, reports and admin compact). Not just larger title or recolored original table. Layout deliberate and no oversized empty cards, truncated controls or skeletons presented as content.
- **V2 Identity:** distinct branded palette, typography, shared components and semantic statuses in both themes; verify computed CSS/token use. Check chart legends, label contrast, format currency/dates/zero/null, no random gradients/decoration.
- **V3 Data integrity:** compare displayed totals/percentages/state/date/rows to actual same org API (no hardcoded values or fabricated trend). For ready eligible denominator, retired excluded. Counts actions vs affected assets separate. 
- **V4 Interaction:** controls genuinely work and do not use disabled fake buttons, clickable row/links are accessible; show real result, proper pending/empty/error, dialogs focus and validation. 
- **V5 Responsiveness/accessibility:** screenshots at defined sizes, keyboard/effective focus, no unintended scroll/overflow, dark/light contrast. 
- **V6 Security:** cross-tenant and role scope, authenticated storage, no secret in source/log/capture, no previous tenant flash. 
- **V7 Performance:** no new N+1/duplicate request or stale scope, benchmark 12, load on real app; no runaway animation/re-render. 
- **V8 Signature visuals:** real distinct equipment images or labelled generic illustration; for motion/3D see IM-01/02/03. If WebGL normal or fallback blank, fail IM. A fallback passing does not prove native 3D works.
- **V9 AI truth:** actual browser action and backend result, real mode/model/evidence, route discoverability and fallback. Do not infer provider success from SDK ping or backend-only test; no API key exposure. 
## QA-04 — Verification report
Report each batch requirement ID with PASS/FAIL/BLOCKED/NOT IN BATCH, file/line or symbol and evidence path, actual command/test results, before/after comparison. Include actual org/role (safe label), app build revision, viewport/theme, timings, screenshot metadata, failed assertions/console errors/warnings. Check no secrets in screenshots or trace. Functional pass and visual pass separate; even if TypeScript/Vite/unit/smoke all pass, visually failed requirement remains FAIL. If requirements incomplete stop and propose smallest targeted fix, not another broad rewrite. Do not move to new batch without owner approval. No automatic commit/merge/push except approved checkpoint. Owner approves actual live visual outcome. 
