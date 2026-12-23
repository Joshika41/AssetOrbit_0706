# Intelligent Action Centre

Stage 4 extends Readiness Intelligence at baseline `1301a32`. Facility managers can compare recorded issues, see why one appears first, inspect potential downstream exposure and try a change before entering an existing workflow. Recommendations are read-only. Staff availability, repair duration, physical safety, outage probability and financial impact are outside this model.

## Priority policy

The backend evaluates [readiness-policy-v2](READINESS_POLICY.md) at a single UTC instant. Each blocker or warning becomes one action per asset, source type and source ID. Two assets missing one shared permit have two actions. A retired asset contributes none. Insufficient evidence alone stays in the asset breakdown unless an actual finding exists. Focus today shows the first three available actions in order, even when several concern the same asset.

| Tier | Rule |
| --- | --- |
| Critical | A blocker with any of these factors — a critical or high work order, critical equipment, a failed inspection, a deadline at least seven full days overdue, or high-criticality equipment with a visible downstream dependency. |
| High | Every other blocker, including missing mandatory evidence or overdue required service without a Critical factor. |
| Medium | Every warning except those meeting all Low conditions. This includes warnings with no deadline, imminent deadlines, medium work orders and any visible downstream exposure. |
| Low | A warning more than 72 hours ahead on medium or low criticality equipment, with no recorded downstream exposure in scope and either no work order or a low-priority order. |

Seven days flags a sustained overdue blocker. The next 72 hours give operators a short review horizon inside the existing warning window. These are review thresholds chosen for Stage 4. They do not change readiness, recorded work priority, asset criticality or contractual deadlines. Even extensive dependencies cannot place a warning above a blocker.

Within a tier, compare these fields in sequence.

1. Recorded work priority from critical to low. A non-work finding shares the medium sorting position without acquiring a work priority.
2. Asset criticality from critical to low.
3. Deadline group in the order overdue, due now through 72 hours inclusive, unknown, then later. Earlier instants sort first within dated groups. A failed inspection completion time is never used as a due date. A missing deadline stays unknown.
4. More unique visible downstream assets first.
5. Asset code, asset ID, source type and source ID ascending for stable ties.

## Sources and controls

- `GET /api/v1/organizations/{org_id}/actions` uses verified membership and the same asset scope as Readiness. Department managers need an assigned department. Graph edges must belong to the organization and have both endpoints in scope. Hidden intermediates cannot connect visible assets.
- `backend/app/services/actions.py` uses the shared loaders, assessment, OrbitGraph traversal and OrbitSim eligibility. Dates come from work orders, active schedules or the latest applicable nonarchived compliance document. Requirements supply their recorded titles. Actions carry no generated repair instructions.
- OrbitGraph follows the shortest visible path to each downstream asset. The root is excluded even in a cycle. Direct and indirect counts are disjoint. Missing links leave exposure unconfirmed. Potential exposure does not establish actual equipment failure.
- Overview uses the same ordered response. Readiness refetches while active every minute. Graph and asset edits invalidate the queue alongside existing maintenance and compliance invalidation. The server recomputes on read. A record can change between requests.
- View evidence targets the authorized work order, inspection, preventive schedule, asset-specific compliance evaluation or Passport. Hash targets only select already authorized rows. Existing source workflows enforce edit permissions. A removed or inaccessible record may no longer have a matching row.
- Simulate impact opens the existing dialog, retrieves current options and applies a matching intervention with its revision. A missing document without a supported intervention gets no simulation shortcut. A linked inspection can offer corrective work verification. A lifecycle hold with several resolved orders leaves the choice to the operator. Closing returns to the queue. No simulations run during ranking.
- Open OrbitBrief selects the asset. Asking Orbi requires a separate click. AI cannot calculate priorities, exposure, authorization, readiness or simulation results.
- A nonempty batch takes five evidence queries plus one dependency query after asset selection. One adjacency index serves the request. Traversal runs once per affected asset and reuses results for all its findings. Dense fleets may still require substantial traversal work. No large-fleet benchmark was run.

## Mentor walkthrough

Use the isolated Northstar Facilities demo at [Readiness](http://localhost:8080/readiness). These synthetic scenarios are seeded only by the disposable demo runner. Dates are relative to startup.

1. **A — Supporting equipment.** Open Full queue and expand Why this priority? on SIM-001. The critical switchgear has a critical work order. Explore dependencies shows two direct and two indirect assets, four unique despite multiple paths.
2. **D — Multiple blockers.** Simulate impact on SIM-001. The selected work removes one blocker. The overdue relay test keeps the projection Not ready. Check the relay test too and compare the hypothetical result with the unchanged recorded column. Close the dialog.
3. **B — Overdue maintenance.** Search for Synthetic B. The compressor schedule is three days overdue at startup. This is High with no visible downstream links. View evidence opens Preventive maintenance.
4. **C — Later warning.** Reset filters and choose Low. Synthetic C is due in ten days on medium-criticality equipment. Selecting Overdue removes it.
5. **E — Shared evidence.** Search for Synthetic E after resetting filters. Two compressors lack the same category permit. Open each requirement row by asset. Upload and verification remain subject to existing permissions.

## Verification

- The disposable PostgreSQL runner passed 145 tests with one warning. `test_actions.py` checks thresholds, changing work priority, repeatable ordering, missing dates, shared findings, auditor write denial, scoped paths, cycles, alternate paths, read-only simulation and six SELECTs for both one and three assets. Existing readiness, organization isolation, graph and simulation tests remain in the suite.
- TypeScript and the Vite production build passed. Ruff passed. Mypy passed on 49 files. The optional ty check retained 25 diagnostics, unchanged from Stage 3.5. Changed-file Biome passed on 11 hand-written files with three pre-existing Overview style suggestions. Generated types came from the local OpenAPI document using the repository generator.
- The extended Chromium smoke test runs with `ACTION_DEMO=1` and `SMOKE_SCREENSHOT_DIR=qa-screenshots/actions` against the disposable demo. It exercises keyboard expansion, contextual simulation, record links, filters, shared evidence, theme switching and overflow at 1440, 1280 and 390 pixels. A controlled browser response tests loading and empty states. No provider call is needed.
- Local screenshots under `frontend/qa-screenshots/actions/` include `focus-dark.png`, `focus-light.png`, `full-queue.png`, `explanation.png`, `context-simulation.png`, `mobile-focus.png` and `mobile-evidence.png`. The captures remain outside Git. Browser coverage is Chromium only. No live AI, Supabase mutation, migration or deployment was performed.
