# Unified readiness policy

Stage 3.5 replaces the two implementations at 077a33e. New assessments use `readiness-policy-v2` because the same facts can now produce a different verdict. Existing snapshots and exports retain their original meaning. No stored evidence or schema migration is required.

## What changed

For active equipment with otherwise satisfactory evidence, the old and new results were as follows.

| Evidence | Previous organization summary | Previous Passport and OrbitSim | All current views |
| --- | --- | --- | --- |
| Maintenance due in 10 days | Ready | Attention required | Attention required |
| High priority open repair | Not ready | Attention required | Not ready |
| Overdue maintenance on low criticality asset | Attention required | Attention required | Not ready |
| Categorized asset missing an organization-wide permit | Could show Ready | Not ready | Not ready |
| Medium priority open repair during maintenance | Warning for the order | Blocker | Blocker |

The old summary used seven days, overlooked some shared requirements and applied its own repair rules. The Action Centre also collapsed the same requirement across assets. A permit missing on three assets now contributes three traceable findings. Summary totals count assets by verdict. Action totals count distinct asset, record type and record ID combinations. Existing action ordering is unchanged.

## Authoritative evaluation

The scoped routes supply authorized assets. The compliance loader indexes applicable requirements and the most recently updated non-archived document per asset and requirement, breaking ties by ID. The readiness loader groups work orders, inspections and active schedules. Both single and batch paths feed normalized records and one evaluation instant to `assess` in `backend/app/services/readiness.py`. It performs no queries. Each request has its own clock, so compare identical evidence at the same time.

1. Retired equipment is **Not applicable**.
2. Any blocker means **Not ready**. Keep all findings, even when other evidence is absent.
3. Warnings alone mean **Attention required**.
4. Draft equipment or equipment without an active schedule, valid or expiring verified requirement, or passed inspection has **Insufficient evidence** when no findings apply.
5. Otherwise the result is **Ready**. This describes recorded checks and gives no operating clearance.

Active work means open, in progress or on hold. Critical and high priorities block. Medium and low priorities warn on active equipment. All active work blocks equipment in maintenance. Maintenance without active work has its own lifecycle blocker. A resolved order leaves the active queue and is still unverified. It cannot clear a linked failed inspection. A failure remains a blocker until its linked order on that asset is verified. An unlinked failure remains open.

Every active preventive schedule is treated as required because the model has no optional flag. An earlier due instant blocks, including earlier today. From the exact due instant through 14 days ahead inclusive, the schedule warns. Later dates are current. Comparisons use UTC instants, with naive timestamps interpreted as UTC.

Organization-wide requirements apply alongside matching category and asset requirements. An explicit asset target takes precedence over category scope. Missing, expired, pending or rejected mandatory evidence blocks. The applicable requirement retains its configured expiry warning interval. Optional missing evidence alone cannot establish readiness.

## Verification matrix

| Surface | Evidence checked |
| --- | --- |
| Overview and Readiness | Both read the organization response. PostgreSQL tests compare every returned row with Passport and check totals. |
| Passport | Exact equality of single and batch results at a fixed time, including evidence and version. |
| Action Centre | Two affected assets retain the shared permit. Four blockers and one warning agree with individual findings. |
| OrbitBrief | Badges use the assessment. The backend writes the verdict and counts. A mocked contradictory Gemini response can select only valid supporting references. Cache keys include state and counts. |
| OrbitSim | Zero interventions match Passport. A hypothetical repair removes one blocker only in the projection. Both columns use the same evaluator. |
| Reports | Filtered counts, policy column, CSV row equality and PDF generation checked. |
| Scope and performance | Foreign requirements excluded. Department filters and unassigned managers checked. One and two assets both use five evidence queries after asset selection. |
| OrbitGraph | Exposure stays separate. Existing graph and simulation regression coverage retained. |

Unit tests exercise 7, 10, 14 and 15 days, microsecond boundaries, timezone offsets, all active work statuses and priorities, missing evidence, retirement and verification. See `backend/tests/unit/test_readiness_unit.py`, `backend/tests/api/routes/test_readiness_policy.py` and `test_orbitsim.py`.

## Limits

Query count is bounded for a nonempty batch. Large-fleet latency and memory were not benchmarked. A generated brief is a timestamped snapshot. Regenerate it if evidence changes without changing counts or verdict. No live Gemini or Supabase calls were required. No Stage 4 ranking changes are included.

## Stage 3.5 verification results

- The isolated PostgreSQL runner passed 138 tests including 70 unit tests, with one warning. The suite includes API and CRUD tests. No external database was used.
- Ruff and mypy passed for the backend checks (49 files for mypy). TypeScript and Vite production build passed. Biome passed on four changed files with three existing template-literal suggestions. Optional ty reported 25 diagnostics outside the changed services and routes.
- Chromium smoke passed on localhost port 8080. The dark Readiness screenshot showed v2, 15 eligible assets, one excluded retired asset, 10 blockers and two warnings. Screenshots remain local under `frontend/qa-screenshots/readiness-policy/`. No new mobile or light-theme visual sweep was performed.
