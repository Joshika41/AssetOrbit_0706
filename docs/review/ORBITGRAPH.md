# OrbitGraph verification

Stage 2 extends the approved 9c79f99 baseline on feat/operational-continuity-intelligence.

## Run locally

Use a complete PostgreSQL 17 bin directory first on PATH. In separate terminals at the repository root, start the disposable API and the local Vite proxy.

```powershell
uv run --directory backend --frozen python scripts/test_postgres.py --demo
```

```powershell
$env:VITE_API_URL = 'http://localhost:8080'
bunx --cwd frontend vite --host 127.0.0.1
```

Use the existing demo asset manager to edit relationships, or the auditor to inspect them. Open OrbitGraph from Readiness or a Digital Asset Passport. The demo uses a temporary vault and six labelled synthetic relationships in Northstar Facilities. Keep both services on loopback. Stop the services after review. Closing the runner removes its temporary database. Running without `--demo` runs the unit and integration suites instead.

## Behavior

Migration `ab7012e4cf81` adds one row per directed equipment pair. Composite foreign keys enforce organization ownership of both assets. The organization dependencies API uses active membership for reads and requires admin or asset manager for writes. Department managers see only edges entirely inside their assigned department. Unassigned department managers are denied. The OpenAPI client was regenerated from the local API.

The switchgear in the demo supplies a chiller and a circulation pump directly. The chiller supplies the air handler, which conditions the machining center. These are two direct and two indirect exposures. The pump also supplies the chiller. The map shows that additional link with a dashed arrow. Upstream exploration shows the generator. The path view gives one deterministic shortest recorded path per asset. The additional connections list exposes other links, including cycle returns. This analysis does not change readiness or establish failures, redundancy, probability or telemetry.

## Evidence

- PostgreSQL 17.12 migrated from empty to head. The Stage 1 runner passed 97 tests with one warning, including 37 unit and 60 API/CRUD tests. Coverage includes role restrictions, organization and department scope, updates, deletion, invalid endpoints, synthetic flag rejection, duplicate conflicts, cycles and equal-length paths.
- The original smoke check passed after replacing its obsolete combined Readiness heading with checks for both current headings. The expanded Chromium smoke test passed on localhost:8080 in 23.2 seconds with the isolated API. Separate manager checks exercised creation, editing, reload, removal, cycle warning and removal, alternate link navigation and keyboard selection.
- Local screenshots are under `frontend/qa-screenshots/orbitgraph/`. The before folder contains smoke-passport-dark.png and smoke-readiness-dark.png. The after folder contains `{passport,readiness}-{dark,light}-{1440,1280,390}.png` at heights 900, 800 and 844 respectively, plus create.png and keyboard-narrow.png. Both entry points had zero horizontal dialog overflow. The map pans inside its own region. Narrow screens default to the list. Reduced motion and keyboard selection were exercised. Formal screen reader and physical device testing remain unverified.
- Ruff, mypy (49 files), TypeScript and Vite passed. The two new UI components passed Biome. Against the unchanged Stage 1 frontend, Biome still reports 83 formatting and three import order errors. A failed Playwright run temporarily added a generated error report. The 33 ty errors remain in unchanged SQLModel expressions (31 attribute diagnostics and two joins). The generator emits spaces on three new blank lines in sdk.gen.ts. Generated code was left intact.
- A standalone OrbitBrief fallback test inherited local AI settings and failed. The test now explicitly disables generation for its disabled-mode case. Production AI settings are unchanged.
- The broader lifecycle E2E, privileged screenshots and hardware checks in FUNCTIONAL_ACCEPTANCE.md remain separate.
