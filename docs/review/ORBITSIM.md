# OrbitSim · Stage 3

Local review builds on the approved OrbitGraph checkpoint `6638dfc`. No migration, new dependency, paid service or AI request is required.

## Try the synthetic example

1. Open [Readiness](http://localhost:8080/readiness) and sign in with the existing Northstar Facilities demo asset manager. Use a fresh browser session if the previous demo login has expired.
2. Open OrbitSim and select **AST-ELC-001 · Main Medium-Voltage Switchgear**. The recorded assessment has two blockers. The initial hypothetical assessment is identical.
3. Check **SIM-001 · Replace damaged breaker interlock**. The relay test is still overdue and readiness stays **Not ready**.
4. Check **Switchgear protection relay test**. Both findings clear under the assumptions. The hypothetical result is **Ready**. The recorded column remains **Not ready**.
5. Expand **Connected equipment**. The two directly exposed assets, two indirectly exposed assets and one upstream supplier remain linked. Select a node or list row to inspect the recorded reason. Exploring a different asset starts a new scenario.
6. Remove an assumption or choose **Reset simulation**. Reopening the workspace also starts with no assumptions.
7. Try **AST-CNC-003** for an expired mandatory permit and corrective work linked to a failed inspection. Try **AST-PMP-003** for retired equipment.

OrbitSim also opens from the Digital Asset Passport and from the current OrbitGraph focus. The simulation banner remains visible while the workspace scrolls. Opening OrbitGraph exits simulation mode and restores the usual role-based controls.

## Policy and data protection

- `POST /api/v1/organizations/{org_id}/assets/{asset_id}/simulate` accepts an empty selection to load the baseline. Subsequent selections send the returned option keys and evidence revision. Access requires active membership. Department managers require an assigned department and an asset inside it. Simulation grants no authority to perform real work or verify evidence.
- The server loads scoped evidence, evaluates the same single-asset policy as the Passport, and applies the chosen assumptions to fresh in-memory models. Read-only inspection facts are shared. Both columns use one UTC timestamp. Unknown, duplicate, unrelated or stale selections return HTTP 409. Reset loads current evidence.
- Work follows the existing transition rules through resolution and verification. Only failed inspections linked to verified work are cleared. The normal operational hold check controls return from maintenance. Closing a work order alone cannot establish assessment evidence.
- Active preventive schedules with findings use the normal recurrence calculation from the assessment time. The next occurrence may still warrant a warning.
- Only applicable mandatory requirements with an existing current document and a finding are eligible. Verification assumes an authorized review. Renewal assumes validity beyond the requirement's warning window without asserting a new expiry date. Missing documents remain missing.
- OrbitGraph uses a separate scoped read. The simulator never edits a link, recalculates a neighbor's readiness, predicts failure or issues operating clearance. No result is persisted. Switching assets or organizations discards the workspace state.
- **Historical Stage 3 limitation, resolved in [Stage 3.5](READINESS_POLICY.md).** The existing organization rollup uses a seven-day upcoming maintenance window and treats high-priority orders differently from the individual assessment. OrbitSim uses the Passport's 14-day window and individual blocker rules. The rollup was left unchanged. The two surfaces can therefore differ on some assets.

## Verification

- The Stage 1 disposable PostgreSQL runner passed **104 tests** with one warning, including 37 unit tests and 67 API/CRUD tests. The seven new cases cover equivalence, partial and combined selection, order independence, stale and invalid references, other departments and organizations, missing documents, verification states, unresolved inspections, retirement, insufficient evidence and maintenance recurrence.
- The integration test observed only SELECT statements throughout the comparison workflow. It reloaded the unchanged work order and schedule, compared the entire graph response before and after, and checked that the baseline revision was unchanged.
- Ruff and mypy passed (48 files checked by mypy). TypeScript and the production Vite build passed. Biome passed on the changed UI components and routes. The existing smoke file still has its pre-existing formatting diagnostic. The generated SDK has a whitespace-only line. The scoped ty run reported 31 existing SQLModel diagnostics, down from 33.
- The standalone Chromium smoke suite passed in 29.1 seconds when run separately. A concurrent build run had timed out at the final mobile step. The test covers the existing application routes, OrbitGraph, combined and partial simulation, removal, reset and switching assets. A separate manager walkthrough exercised the Passport, compliance, upstream and downstream paths, keyboard interaction, reduced motion, light and dark themes and narrow layout. A live multi-organization switch and a screen reader audit were not performed.
- Local screenshots in `frontend/qa-screenshots/orbitsim/` include `initial.png`, `partial.png`, `combined.png`, `paths.png`, `compliance.png` (1440 × 900), `light-combined.png` (1280 × 800), `narrow.png` and `narrow-comparison.png` (390 × 844). Screenshots are local review artifacts.

## Reproduce the isolated setup

Use a complete PostgreSQL installation on PATH. Run the following in separate PowerShell terminals from the repository root, only when those ports are free. The current review uses a separate Stage 3 cluster on a random loopback database port. Port 8001 serves the application API. The earlier Stage 2 API remains on port 8000.

```powershell
$env:DEMO_PORT = '8001'
uv run --directory backend --frozen python scripts/test_postgres.py --demo
```

```powershell
$env:VITE_API_URL = 'http://127.0.0.1:8001'
bunx --cwd frontend vite --host 127.0.0.1
```

The fixture maps records by the declared synthetic asset order so PostgreSQL row order cannot assign an unrelated work order to the switchgear. Only the disposable runner adds the two switchgear interventions. Use the runner without `--demo` for regression tests in another temporary cluster.
