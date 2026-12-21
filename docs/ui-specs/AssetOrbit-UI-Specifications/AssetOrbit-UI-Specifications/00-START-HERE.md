# AssetOrbit UI implementation contract — v1.0
**Issued:** 21 December 2026 · **Owner:** Joshika · **Audience:** Antigravity, implementation agent and reviewer

## Mission
Build a distinctive, usable, cinematic industrial asset-lifecycle intelligence product in the EXISTING AssetOrbit React/FastAPI repository. Implement the actual running application, not a separate marketing website, screenshot, design-only document, or mock frontend. This pack captures the owner's agreed creative direction and current project history. All design choices here are implementation requirements unless explicitly marked optional/conditional. The live repo and its generated API contracts are authoritative for functionality; this pack never authorizes invented backend capabilities.

## One-time installation
Place this entire directory under `D:\AssetOrbit\docs\ui-specs\`. Do not replace an existing AGENTS.md. Add a short link to these specs in the existing repo AGENTS.md or DESIGN.md, preserving existing instructions. Commit the docs separately if the owner permits. No frontend archive needs to be sent to ChatGPT. No code is contained in this docs-only pack.

## Mandatory reading and efficient execution
Read this file, [01-PRODUCT-CONTRACT.md](01-PRODUCT-CONTRACT.md), [02-DESIGN-SYSTEM.md](02-DESIGN-SYSTEM.md), [12-ENGINEERING-AND-TOOLS.md](12-ENGINEERING-AND-TOOLS.md), [13-VISUAL-QA.md](13-VISUAL-QA.md), then only the files for the batch being implemented. Read other route specs when their shared component or cross-link is touched. Do not reread the entire repository or all 15 specifications on every task. Build/update a one-page status ledger from [14-EXECUTION-LEDGER.md](14-EXECUTION-LEDGER.md). At every batch, use Git diff, symbol search, and the generated client to locate only relevant files. Treat the existing Phase 10 visual failure as open, not accepted.

| Batch | Specs | Required outcome |
| --- | --- | --- |
| A — Signature experience | 03, 04, 05, 06 (OrbitBrief portion), 11 (login fallback portion) | Shared design system, shell, actual login, command centre, registry, passport including highly visible working OrbitBrief. |
| B — Operational intelligence | 06, 07, 08, 09 (costs portion) | Readiness, action queue, costs, maintenance, inspections, transfers, compliance, vault. |
| C — Governance and coherence | 09 (reports and audit), 10, 03 | Reports, audit, organization, administration, account, auth flows, consistent responsive experience and regression cleanup. |
| D — Immersive enhancement | 11 | Real 3D/anatomy and cinematic branding if reliable; guaranteed useful 2D fallback. Independent of A–C, never blocks the rest. |

Stop for owner visual approval after each batch. Checkpoint actual reviewed work, not just compilation. Owner may choose to run B or C while D remains blocked. Never automatically merge/push without permission.

## Definition of done (not negotiable)
- The actual browser at the running app URL shows substantially changed, purposeful composition; old screenshot plus new chart or new color alone is not acceptance.
- Real, organization-scoped data and existing workflows are used. No hardcoded demo metrics, trend lines, fake AI outputs, or decorative controls.
- The app is rendered in dark and light at 1440×900, 1280×800, and 390×844 as specified in visual QA. Screenshots exclude loading, browser chrome, personal emails/secret values where possible; capture the content after data/render readiness.
- A surprise limitation is recorded as BLOCKED, not quietly substituted with a dead feature. Functional success ≠ visual success.
- Preserve project behavior, auth, role and tenant boundaries, existing routes/deep links, API contracts, data, Supabase vault, optional Gemini key configuration and performance decisions. No paid cloud services, new backend features or schema migrations without separate approval.
- Use one shared component system and existing libraries; do not add libraries just to claim tool usage.
- Stop changing things solely to satisfy superficial screenshot similarity. Actual UX and honest data take priority.

## One short prompt for the owner to paste
> Read docs/ui-specs/00-START-HERE.md and follow its reading order. Treat the specification pack as the implementation contract. Begin Batch A only, with the existing Git repository and a safe checkpoint. Implement and verify the actual live app, not docs or mock screens. Follow 13-VISUAL-QA.md and update the execution ledger. Verify OrbitBrief through the real UI. Report before/after visual evidence and pass/fail by requirement ID. Do not merge/push or proceed to Batch B until I approve.

To resume: "Resume the next approved batch from docs/ui-specs/00-START-HERE.md and the execution ledger; implement only unresolved in-scope requirements, run the required visual/functional gates."

## Conflict resolution
Explicit owner instruction > existing security/business and repo constraints > this design pack > discretionary design ideas. If a requirement needs a backend capability that does not currently exist, mark it in the ledger, ship the best honest UI with existing APIs, and ask before expanding backend scope. Never fake permission, asset photo, record, telemetry, AI output, or test result.
