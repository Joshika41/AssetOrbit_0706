# Automated UAT and root-cause audit

## Stage 5B correction status

| Finding | Correction |
| --- | --- |
| UAT-001 | The API uses a Bearer 401 for missing, invalid or expired credentials. The browser only clears an existing session on 401. Permission refusals preserve the session and OrbitBrief displays the server message. Authorized users in ordinary organizations receive the local evidence summary. |
| UAT-002 | Site, department and member removal require explicit confirmation. The dialog starts on Cancel, returns focus on dismiss, and shows server conflicts. Referenced sites and departments cannot be deleted. Member updates and removal serialize the last-Administrator check. |
| UAT-003 | Organization includes a Categories tab. Authorized users can create a category there or while registering an asset. The asset form selects the new category and preserves its other fields. Uncategorized remains available. |

External Gemini access requires the existing demo slug **and** an organization UUID in trusted server configuration `GEMINI_TRUSTED_DEMO_ORG_IDS` (a JSON array, empty by default), in addition to the provider settings. A matching name or slug grants no external access. Organization, asset and department authorization precede either advisory mode. Automated tests mock the provider. The historical findings and run below describe the original baseline.

The corrected build passed 151 disposable PostgreSQL tests and all four Chromium acceptance cases. The original run passed 149 backend cases and two of four Chromium cases. Regression evidence covers invalid or missing authentication, an expired credential, ordinary-tenant advisories, mocked provider refusals, a browser session surviving 403, department scope and nonmember access, reference conflicts, last-admin protection, keyboard cancellation and explicit deletion, duplicate categories, and unsaved form values. Ruff, mypy, TypeScript, changed-file Biome and the production build passed. Live Gemini, full transfer approval, camera and print workflows, photo access and a comprehensive accessibility review remain outside this check.

Persistent UAT was rebuilt and restarted with `uat.cmd` after the fresh backup was fully decoded and checked against the upload vault. Read-only before-and-after fingerprints matched across all 21 database tables and the vault. The original instance remained selected and `NIT-SRV-001` was present after restart.

Baseline `29354ad`. Application behavior was unchanged. Backend tests used the existing disposable PostgreSQL runner. The Chromium suite used a separate disposable demo API on 8003 and frontend on 8080 with generated accounts and fixtures. The persistent UAT instance on 8081 and its database, vault, backups and accounts were left untouched. The supplied real-account login was unnecessary because the same failure reproduced on a new tenant with the same role and Passport workflow. No live Gemini or SMTP calls were made.

## Findings

### UAT-001 · High · A valid session is cleared after an OrbitBrief policy refusal

**Reproduce.** In a regular organization, sign in as Asset Manager, open a registered asset's Digital Asset Passport, select Readiness and click **Ask OrbitBrief**.

**Expected.** The user stays on the Passport and sees the eligibility message. **Actual.** The browser redirects to login. The Playwright test captures a 403 from the POST and a bearer header. A direct POST with the same role returns the synthetic-organization restriction, and `GET /users/me` with the issued token still succeeds after the logout. This establishes that API authentication and the role are valid. The persistent Arjun/Nova instance was not accessed.

**Cause.** `create_asset_orbit_brief` in `backend/app/api/routes/reporting.py` permits Asset Managers. `generate_orbit_brief` in `backend/app/services/orbit_brief.py` checks the synthetic-organization allowlist before reading Gemini settings, building evidence or making a provider request. The refusal becomes a 403. The generated client supplies the bearer token from local storage. The React Query mutation error handler in `frontend/src/main.tsx` handles Axios 401 and 403 alike, clears the token and redirects. This behavior can also affect genuine role denials elsewhere. Invalid JWTs currently return 403 from `get_current_user` in `backend/app/api/deps.py`.

**Fix and regression risk.** Distinguish credential failures from policy and role refusals in the API and frontend. Coordinate the invalid-JWT status with the global handler, including tests for invalid, missing and expired credentials, asset and organization scope, and an authorized user's session after a refusal. Teach `OrbitBriefPanel` to display eligibility feedback while preserving the synthetic-only policy. Keep provider errors within the existing fallback. Four mocked Gemini failures covering 401, 403, 429 and 503 all produced a rule-based brief. Missing configuration is covered by the existing disabled-provider case. Transport exceptions, live provider behavior and quota recovery were not exercised.

### UAT-002 · Medium · Site and department removal has no confirmation

**Reproduce.** Open Organization, choose Sites or Departments, and activate Delete for an unused fixture. **Expected.** A confirmation that identifies the record and allows cancellation. **Actual.** The UI immediately submits DELETE.

**Cause and evidence.** In `frontend/src/routes/_layout/organizations.tsx`, `SitesTab` and `DepartmentsTab` both call the delete mutation directly from the button. The Chromium case checks keyboard activation against a confirmation dialog and an actual DELETE response.

**Fix and regression risk.** Add a shared confirmation pattern and retain the backend conflict rules for structures in use. Check Cancel, Escape, focus return, concurrent clicks and successful deletion.

### UAT-003 · Medium · New organizations have no UI path to provision categories

**Reproduce.** Create an organization and open **Register Asset**. **Expected.** An authorized manager can create a category through the application. **Actual.** Until categories are provisioned, the dropdown offers Uncategorized only.

**Cause and evidence.** The disposable API returned an empty category list for a new tenant and accepted category creation as Asset Manager. `list_asset_categories` in `backend/app/api/routes/assets.py` is organization-scoped. `AssetFormDialog` only lists existing categories. A source search found the create operation in the generated client but no calling UI. Uncategorized is a valid state and asset registration succeeds.

**Fix and regression risk.** Add a small categories management entry for the existing authorized roles or a create action from the form. Preserve org scoping, duplicate-code handling and assets saved without categories.

## Manual observations classified

| Observation | Assessment and evidence |
| --- | --- |
| Asset Manager creates sites and departments | Expected. Existing UI and backend role policy permit it. Both POSTs returned 201 as a disposable Asset Manager. |
| Asset Manager cannot manage memberships | Expected. Admin-only backend dependency protects add, update and remove. All three returned 403 as Asset Manager. |
| Registration, Passport, History | Expected. Synthetic asset creation, Passport navigation, event endpoint, and API edit and retirement exercised. Exact event rendering for the reported asset is not checked. |
| Unmapped server anatomy | Expected generic fallback when no supported illustration is mapped. No claim of OEM anatomy. |
| Empty Maintenance or Compliance, Insufficient Evidence | Expected for a fresh asset without operational evidence. Readiness tests cover no-evidence, overdue maintenance, priority windows, inspections, shared requirements and retired assets. |
| USD 8,500 recorded cost | Consistent with acquisition-only accounting. The new fixture recorded the same acquisition input and the cost endpoint responded. The exact UI totals on the persistent asset were not retested. |
| OrbitGraph with zero links and OrbitSim without choices | Expected for an asset without dependencies or intervention evidence. Existing suites also exercise linked traversal, cycles, scope and read-only simulation. |
| Gemini unavailable in local UAT | Configuration limitation. The disabled-provider fallback remains subject to current synthetic-only eligibility. |

## Coverage and remaining acceptance

The final runs executed 153 cases. The isolated pytest run passed 149 cases with one warning. Chromium passed the extended existing smoke test and the operational round-trip test. Chromium failed two acceptance cases covering three assertions. OrbitBrief redirected to `/login`, and keyboard activation issued DELETE 200 immediately for both sites and departments. No cases were skipped in these final runs. The coverage gaps below were outside the executed cases.

| Area | Status | Evidence or limit |
| --- | --- | --- |
| Auth, session, onboarding, tenancy and RBAC | Passed with failed refusal-session acceptance | Login, registration, password changes and recovery logic, organization creation, role checks, cross-org access and department scope exercised by backend and disposable audit. Real email delivery was blocked by the isolated setup. |
| Sites, departments, categories and Passport lifecycle | Passed with failed confirmation acceptance | Create permissions and category API tested. Asset creation, update, event reads and archive round-trip passed. Full category UI provisioning is missing. |
| Maintenance, work orders, PM, inspections and compliance vault | Passed for exercised workflows | Complete PM and inspection, transition and verify a work order, create a compliance requirement, upload and download the exact bytes, and reject a nonmember download. Broad lifecycle and compliance rule suites passed. |
| Readiness, costs, OrbitGraph, OrbitSim and Actions | Passed for existing suites | Policy equivalence, report totals, cost arithmetic, dependency authorization and traversal, read-only what-if, action ordering and source links. Browser smoke covers report, cost, audit and Readiness routes and scenario interactions. |
| OrbitBrief | Failed for session retention | API policy denial, disabled provider, mocked provider failure and existing deterministic summary tests exercised. |
| QR, photos, anatomy, keyboard and responsive UI | Partial | QR generation and ordinary anatomy fallback exercised in the disposable Passport. Stage 4 smoke checks keyboard interaction and layout at 1440, 1280 and 390 px. Camera scan, physical label printing, complete accessibility review and photo upload/access were not tested in this audit. |
| Transfers and remaining privileged workflows | Not Tested | Full request, approve, reject and complete transfer lifecycle, role-by-role UI matrix, document renewal and verification UI, real mail, backup/restart of production-like assets, and browser/assistive-technology variants still need acceptance. |

## Fix order

1. Fix session invalidation on authorization refusals and make the OrbitBrief eligibility message explicit. Keep provider and eligibility paths independently tested, and review whether trusted demo eligibility should be provisioned independently of a user-facing slug before enabling a live provider.
2. Add confirmation for destructive structure actions.
3. Expose category provisioning and fill the remaining lifecycle, hardware and role-specific test gaps.

## Reproduction

Use the isolated backend runner for the Python suite. For browser audit, start its disposable demo on port 8003 and point a loopback frontend on port 8080 at that API. Set `DISPOSABLE_UAT_AUDIT=1` only for that disposable instance. Enable `ACTION_DEMO=1` to include the Stage 4 smoke scenarios. Run `bunx --cwd frontend playwright test --config=playwright.smoke.config.ts`. The audit cases express expected user behavior, so known defects produce failing assertions until fixed. The test data is disposable.
