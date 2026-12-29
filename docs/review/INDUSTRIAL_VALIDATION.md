# Stage 5C industrial validation

Approved Stage 5B baseline `f65f1dce9898abfc534c85bae35aa7ebb08735b4` was pushed to the existing feature branch and verified against local HEAD with a clean checkout. The previously verified UAT homepage correction was preserved locally and is included in Stage 5C. Persistent UAT remained available on port 8081. All automated writes used disposable PostgreSQL and an isolated vault. No persistent UAT account, equipment, document or backup was used as a test fixture.

## Functional acceptance

| Area | Result and evidence |
| --- | --- |
| Asset transfer | Disposable tests cover both terminal paths (request → reject and request → approve → receive). Approval leaves the location unchanged. Receipt moves the asset's site and department, shifts department visibility and records the Passport and organization audit events. Technician receipt, unauthorized roles, foreign membership, repeat receipt and duplicate requests are checked. |
| Concurrent or stale workflow updates | Concurrent transfer approvals produce one approval. A stale approved transfer cannot overwrite a newer location. Concurrent conversion of the same failed inspection returns the same work order. A completed inspection cannot be submitted again. |
| Maintenance and inspections | Completion creates the maintenance record with the original due date and advances the schedule. Failed inspection conversion links a corrective order. Auditor write denial and cross-department history visibility are checked. |
| Compliance and asset photos | Uploaded certificates are verified, renewed as version two, reset to pending, rejected and verified again. Authorized downloads return the exact original bytes for each version. Cross-department document and photo reads fail, and a logged-out photo request gets 401. |
| Exports | Inventory CSV headers and rows equal the report API, and the PDF contains the expected asset code, name and recorded acquisition value. An organization title containing an en dash and accented text exercises the PDF font boundary. |
| Role and department scope | Administrator, Asset Manager, Department Manager, Technician and Auditor exercised. The new API case exercises managers with no assigned department. Prior tests retain member permissions, bearer failures, simulated provider failures, session survival on 403 and tenant isolation. |
| Browser | Chromium exercises A → B → A switching with distinct registry data, manual lookup scoped to the selected organization, generated PNG upload and correct Passport routing. Print-mode inspection confirms the QR and asset code remain visible while Passport tabs and the print control are hidden. Chromium renders a one-page PDF label. |
| Reliability and accessibility | Prior smoke covers keyboard expansion, focus, cancellation, loading and empty states, source-record links, and light and dark themes at 1440, 1280 and 390 px. The Stage 5B confirmation regression checks default Cancel focus and return to the trigger after Escape. No accessibility certification is implied. |

The expanded tests are `backend/tests/api/routes/test_industrial_workflows.py` and `frontend/tests/smoke/industrial-qr.spec.ts`. They extend, rather than replace, the [Stage 5A/5B audit](AUTOMATED_UAT_AUDIT.md).

## Verified defects and corrections

- **IND-001 · Department scope.** An out-of-department manager could request an asset transfer and see lifecycle records. Lifecycle reads now filter through the same organization's assets, and transfer writes verify the current department. A manager without a department now fails closed on the validated asset, vault, costs, audit and lifecycle entry points. Audit scope is applied before its row limit.
- **IND-002 · Transfer integrity.** Stale receipt overwrote a newer location. Request serialization prevents an identical pending or approved move from duplicating, state changes lock the transfer row, and receipt checks both source location fields under the asset lock.
- **IND-003 · Inspection integrity.** Concurrent conversion needed a row lock to protect the existing idempotent link. Completed inspections now return a conflict on repeat completion so the recorded outcome cannot silently change.
- **IND-004 · PDF and label output.** Inventory PDF headers could fail on a common Unicode title, and all headers marked genuine records as synthetic. PDF text is consistently encoded for the built-in font and the unconditional synthetic label was removed. Printing the QR now uses a dedicated label layout verified as one page, rather than the entire Passport.
- **IND-005 · Action Centre processing.** Ordering needs distinct direct and indirect exposure counts. The counting traversal avoids constructing paths and sorting cycle metadata for every affected asset. Existing graph evidence and priority rules remain the source of truth.
- **UAT homepage.** Preserved the local correction that serves the application shell for `/` instead of requesting a directory as a static file.

## Benchmark method

Run from the repository root with the installed PostgreSQL runtime. The runner creates and migrates a new temporary cluster and discards it at exit.

```powershell
$env:Path = "$env:LOCALAPPDATA\AssetOrbit-UAT\runtime\bin;$env:Path"
.venv\Scripts\python.exe backend\scripts\test_postgres.py --benchmark
```

Each organization has one preventive schedule per asset, one organization-wide mandatory compliance requirement, verified evidence on 75% of assets, past maintenance records on 50%, work orders on 20%, explicit expenses on 10%, and independent dependency chains of 50 assets. Each asset has acquisition cost. The same synthetic proportions apply to all three sizes. Each endpoint is warmed once and measured three times. SQLAlchemy counts all statements during the HTTP request, including authentication and authorization. The dashboard column sums the five requests in sequence for a reproducible server-side workload. The actual browser issues overlapping requests and incurs additional rendering costs. The registry requests 50 rows. OrbitGraph focuses on one cell while returning the organization graph. OrbitSim evaluates the recorded snapshot for one asset. Inventory PDF exports the whole organization.

Machine used Windows, Intel Core i5-10300H (4 cores, 8 threads), local PostgreSQL 17.12 and Python 3.14.6. Measurements use FastAPI TestClient and local PostgreSQL with no external network, provider or concurrent-user load.

| Workload | 100 assets ms | 1,000 assets ms | 5,000 assets ms | SQL statements |
| --- | ---: | ---: | ---: | ---: |
| Dashboard requests, serial sum | 87.6 / 94.0 | 464.8 / 475.3 | 2248.4 / 2263.8 | 33 |
| Registry, 50 rows | 12.7 / 15.4 | 29.3 / 31.0 | 125.3 / 253.7 | 6 |
| Readiness summary | 23.4 / 23.6 | 144.1 / 222.3 | 802.0 / 979.3 | 9 |
| Intelligent Action Centre | 30.0 / 34.2 | 177.8 / 276.7 | 1249.6 / 2144.0 | 10 |
| OrbitGraph | 19.1 / 120.5 | 39.9 / 43.3 | 169.7 / 282.5 | 5 |
| OrbitSim baseline | 13.0 / 15.6 | 13.3 / 20.7 | 15.7 / 16.1 | 9 |
| Lifecycle costs summary | 16.9 / 22.4 | 73.3 / 164.2 | 378.8 / 399.0 | 7 |
| Readiness report | 24.4 / 27.2 | 124.1 / 212.3 | 929.6 / 1530.0 | 9 |
| Whole-inventory PDF | 41.6 / 41.8 | 313.9 / 319.0 | 1716.2 / 2201.3 | 4 |

Table values are median / maximum of three measured requests. Statement counts were invariant across sizes and repeats, with no per-asset SQL query growth on these endpoints. The first run measured Action Centre medians of 50.8 ms, 279.4 ms and 1863.3 ms. The counts-only traversal lowered the 5,000-asset median by about 33% in the second run. The maximum remained variable and other endpoints also fluctuated across runs. These separate runs support the narrower traversal but are not a controlled throughput claim. Whole-portfolio assessment, PDF serialization and the serial dashboard workload remain the largest measured costs.

## Consolidated checks

- Backend acceptance and regression passed **155 tests** with one suite warning. The original industrial cases first exposed three failures alongside 151 existing passes.
- Chromium passed **five tests**, including the Stage 5B audit and Stage 4 extended smoke flows. The new QR test also passed independently after isolating the print stylesheet.
- The benchmark passed all three dataset sizes in both runs. Ruff, targeted mypy, TypeScript, changed-file Biome and the production build are included in the final verification.

## Remaining release acceptance

- Physical printed-label scanning, camera use on a real device and smartphone testing are deferred to finalization. The browser print PDF verifies document structure and single-page layout.
- Extend manual keyboard and assistive-technology coverage beyond the exercised dialogs and navigation.
- Full-fleet dense networks, continuous concurrent writes, soak tests, remote deployment, and a real storage provider were outside this run. Independent 50-asset chains limit path depth. Results apply to this fixture and machine.
- Stale approved transfers are blocked; there is no cancellation workflow for an already approved stale transfer. Current state checks are not a universal idempotency protocol for offline or intermittent clients.
- Inventory CSV preserves original text. PDF uses a Windows-1252 core font with fallback for unsupported glyphs and retains existing cell length limits. Verify layouts for required languages before release.
