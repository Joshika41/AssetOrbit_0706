# AssetOrbit — Engineering Rules

Authoritative engineering instructions for all AssetOrbit development.

## Core Principles

1. **KISS**: Prefer the simplest reliable implementation over unnecessary abstraction or complexity.
2. **Preserve Stack & Infrastructure**: Keep the existing React, TypeScript, Vite, FastAPI, SQLModel, Alembic, Supabase PostgreSQL, `uv`, and Bun stack, dependency lockfiles (`uv.lock`, `bun.lock`), and reusable template infrastructure.
3. **Modular Monolith**: Organize code with clear module responsibilities and controlled dependencies.
4. **Inspect Before Editing**: Before modifying existing functionality, inspect relevant files, dependencies, API contracts, and affected workflows.
5. **Root-Cause Fixes**: Diagnose root causes before applying fixes. Never make speculative or unrelated modifications.
6. **Preserve Working Behavior**: Perform targeted regression checks after changes.

## Code Quality, Typing & API Contracts

7. **Strict Typing & Validation**: Maintain strict TypeScript and Python typing (`mypy`, `ty`, `tsc`), input validation, database constraints, and consistent error handling.
8. **OpenAPI Client Sync**: Keep the generated frontend client (`frontend/src/client/`) synchronized with backend API contracts (`scripts/generate-client.sh` / `openapi-ts`). Never manually edit generated files.
9. **UI & Design**: Preserve [`PRODUCT.md`](PRODUCT.md) commitments and follow Impeccable design guidance. UI changes must not unnecessarily modify backend business logic.
10. **Quality Checks**: Use existing linting, formatting, type checking, build, and testing tools (`ruff`, `mypy`, `ty`, `biome`, `tsc`, `vite build`). Clearly distinguish passed, failed, and untested checks.

## Security, Data & Database

11. **Backend Authorization**: Enforce authentication, role-based authorization, and organization-level data isolation on the backend. Never rely exclusively on frontend permission checks.
12. **Alembic Migrations**: Use Alembic migrations for all database schema changes. Never reset, truncate, or delete database contents without explicit approval.
13. **No Exposed Secrets**: Never expose or commit credentials, tokens, connection strings, or sensitive user information. Keep `.env` and `frontend/.env` untracked.
14. **Real Data Only**: Use real application data. Never fabricate dashboard metrics, silently substitute mock functionality, or report unverified success.
15. **Test Database Safety**: Never execute destructive tests against the Supabase development database. Establish isolated test infrastructure before running database-mutating tests.
16. **Optional AI**: Keep generative AI optional and advisory, independent of core business functionality.

## Git & Reporting

17. **Focused Checkpoints**: Keep changes focused, review Git diffs, and establish recoverable checkpoints after verified milestones. Never force-push.
18. **Honest Reporting**: Report blockers honestly. Do not conceal errors, disable failing tests merely to obtain passing results, or claim unverified functionality.


## Evidence-Driven Tool Usage Protocol

For all future phases:

1. **Inspect First:** Read relevant existing files, models, routes, and contracts before modifying code.
2. **Authoritative Docs:** Use configured MCP documentation tools when authoritative framework/platform docs are needed.
3. **Impeccable UI Discipline:** Apply Impeccable Operate-mode guidance (`DESIGN.md` + `.agent/skills/impeccable/`) for significant UI changes.
4. **Reuse Architecture:** Extend existing modular-monolith services, `OrgContext`, and Orbital Intelligence components rather than duplicating logic.
5. **Static & Unit Checks:** Run `uv run --directory backend ruff check`, `uv run --directory backend mypy`, `uv run --directory backend pytest tests/unit/`, `bunx --cwd frontend biome check`, `bunx --cwd frontend tsc -p tsconfig.build.json --noEmit`, and `bunx --cwd frontend vite build`.
6. **Browser Smoke Tests:** Run standalone Playwright smoke tests (`bunx --cwd frontend playwright test --config=playwright.smoke.config.ts`) against `http://localhost:8080`.
7. **Visual Review:** Inspect rendered screenshots for hierarchy, contrast, light/dark parity, and responsive layout.
8. **Fix Before Checkpoint:** Resolve regressions before committing or merging to `main`.
9. **Honest Reporting:** Report actual tool invocations, results, artifacts, and limitations without fabricating unrun checks.

## Authoritative UI Specification Pack

- Follow `docs/ui-specs/00-START-HERE.md` and the complete `docs/ui-specs/` specification pack as the permanent product design and implementation contract for AssetOrbit.
- Follow `docs/ui-specs/13-VISUAL-QA.md` for visual acceptance and execution ledger evidence.

## Resource-Aware KISS Protocol

- Minimize model context, token consumption, execution time, and unnecessary tool calls.
- Read `docs/ui-specs/STATUS.md` and only the relevant sections of applicable specification files. Do not reread all specifications or scan the entire repository unnecessarily.
- Use targeted symbol searches and inspect only relevant source sections.
- Reuse existing components, utilities, hooks, and dependencies before creating new ones.
- Prefer minimal, purposeful changes over complete file rewrites.
- Do not repeat the same unsuccessful strategy more than twice. Diagnose, choose a simpler alternative, or document the blocker and continue independent work.
- Preserve functional and security requirements. Never bypass authentication, authorization, validation, or essential regression checks for efficiency.
- Run targeted static checks during implementation and consolidated build/regression checks at the batch boundary.
- Capture screenshots only for changed routes and relevant interaction states. Reuse valid existing evidence.
- Avoid unnecessary live Gemini API requests. Use controlled fixtures for edge cases and live generation only for required integration verification.
- Keep reports concise: actual changes, verification results, blockers, and Git status.
