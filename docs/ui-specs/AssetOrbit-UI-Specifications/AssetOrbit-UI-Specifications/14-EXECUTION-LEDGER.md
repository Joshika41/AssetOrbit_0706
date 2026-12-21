# Implementation ledger template and handoff prompts

Create docs/ui-specs/STATUS.md from the template below once. This file is the stable specification; keep it unchanged during implementation unless owner authorizes amendment. STATUS.md is the short living state, not a second specification. Record requirements individually (including failures). Do not mark completion solely from a test run or a code write. Use this ledger and scoped specs each iteration to reduce unnecessary reading.

## STATUS.md template
```md
# AssetOrbit UI status
Spec version: 1.0
Current branch / commit:
Current app URL:
Approved batch: A / B / C / D
Baseline evidence path:
Actual source/API differences from specs:
Blockers:
Latest owner decision:
Next approved task:

| ID | Scope | Status | Files/symbol | Proof (path, behavior, command) |
| --- | --- | --- | --- | --- |
| DS-01..08 | Design system | NOT STARTED | | |
| SH-01..03 / AU-01..02 | Shell/auth | NOT STARTED | | |
| OV-01..03 | Overview | NOT STARTED | | |
| AR-01..02 / AP-01..02 | Registry/passport | NOT STARTED | | |
| RD-01 / AI-01..04 | Readiness/OrbitBrief | NOT STARTED | | |
| OP-01 | Work orders | NOT STARTED | | |
| OP-02 | PM and inspections | NOT STARTED | | |
| OP-03 | Transfers | NOT STARTED | | |
| CV-01 | Compliance | NOT STARTED | | |
| CV-02 | Vault | NOT STARTED | | |
| CV-03 | Scope and refresh | NOT STARTED | | |
| CO-01 | Costs | NOT STARTED | | |
| CO-02 | Compare/scenarios | NOT STARTED | | |
| RP-01 | Reports | NOT STARTED | | |
| AUD-01 | Audit | NOT STARTED | | |
| GN-01 | Organization | NOT STARTED | | |
| GN-02 | Admin | NOT STARTED | | |
| GN-03 | Account/settings | NOT STARTED | | |
| IM-01 | Login motion | NOT STARTED | | |
| IM-02 | Anatomy interaction | NOT STARTED | | |
| IM-03 | Rendering incl fallback | NOT STARTED | | |
| IM-04 | Equipment images | NOT STARTED | | |
| EN-01..04 | Engineering and performance | NOT STARTED | | |
| QA-01..04 / V1..V9 | Visual and functional gates | NOT STARTED | | |
```
Expand rows to one ID each based on actual headers in 02–06 and 12–13; status values NOT STARTED, IN PROGRESS, PASS, FAIL, BLOCKED, NOT IN BATCH. 
For each batch add concise sections: approved scope and baseline; changed files and user-visible delta; actual data/API contract; tool invocation/evidence (not used + why where relevant); screenshot manifest with before/after/dark/light/mobile, real vs fixture; AI mode and actual 3D renderer where applicable; test commands+results; benchmark samples/median; known regressions/limitations; git status and checkpoint; request owner decision. Never include secret values, raw env, unauthorized records or unredacted trace. No inflated completion percentage. 
Keep useful existing source code from prior phases, don't overwrite working route simply to meet style. Reassess only unresolved requirement if a visual gate fails. 
 
## Persistent AGENTS.md pointer (append only after review)
```md
## AssetOrbit product and UI contract
For any UI implementation, start with docs/ui-specs/00-START-HERE.md.
Follow shared design-system, product, engineering and QA specs. Read only
the approved batch route specifications and relevant source. Update
docs/ui-specs/STATUS.md with evidence. Do not call functional/build/smoke
success visual acceptance. Preserve backend/auth/RBAC/tenant boundaries,
real data and existing APIs. Owner approval required before advancing batch,
merging or pushing.
```

## Efficient operator prompts
Initial installation: paste only the prompt in 00. No need to paste contents or send app archive. 
For subsequent batch after owner approval:
> Read docs/ui-specs/00-START-HERE.md and STATUS.md, then the shared and applicable route specs. Batch B (or C/D) approved. Implement only its unresolved requirements, preserve reviewed work, and follow the visual/functional gates. Show screenshot evidence and updated ledger. Stop for approval.
For failure:
> Inspect the FAILED requirement IDs and exact before/after screenshot from STATUS.md. Reproduce in the live browser on the same route, role, theme, viewport. Fix only the root cause, verify actual visible behavior including fallback. Report whether each failed ID now passes. Do not rewrite unrelated features, increase timeouts to mask failures, or claim completion while blank.
For new design request:
> Add my explicitly approved change as a small versioned amendment in docs/ui-specs, reference affected requirement IDs and update STATUS.md. Preserve existing scope and acceptance conditions. Execute only the requested delta and rerun related regression gates.
For safe finalization:
> Review all accepted batches, unresolved items and Git diff. Run final functional & visual regression and verify no backend/schema/env/secret changes or unrelated deletions. Report evidence. Wait for my approval before merge/push.

## Finish criteria
Owner must see substantive real page changes in live app and confirm them. If API, GPU, tools, image availability or time is limiting, name gap and best honest fallback. The target is a polished coherent operational product plus explicitly functioning signature features, not a stream of completion reports.
