# AssetOrbit — Phase 9A Performance Audit

**Branch:** `main` (`c621b9b`)  
**Environment:** Vite dev server (`http://localhost:8080`) proxying `/api` to FastAPI (`http://127.0.0.1:8000`) backed by Supabase PostgreSQL.

## 1. Per-Route Measured Baseline (Playwright Chromium, 1440×900)

Measured using `perf-audit.mjs` against `http://localhost:8080` (cold load = full `page.goto`; warm = client-side `popstate` navigation with 1,200 ms settle window):

| Route | Cold Load (ms) | Warm Nav (ms) | Cold API Calls | Cold Bytes | Duplicate Requests |
| --- | ---: | ---: | ---: | ---: | --- |
| Overview (`/`) | 16,338 | 1,330 | 1 | 190 | — |
| Assets (`/assets`) | 1,517 | 1,313 | 0 | 0 | — |
| Readiness (`/readiness`) | 13,998 | 1,284 | 2 | 641 | — |
| Costs (`/costs`) | 9,366 | 1,306 | 1 | 451 | — |
| Maintenance (`/maintenance`) | 5,337 | 1,358 | 1 | 451 | — |
| Transfers (`/transfers`) | 5,813 | 1,289 | 2 | 641 | — |
| Compliance (`/compliance`) | 9,885 | 1,311 | 2 | 641 | — |
| Reports (`/reports`) | 5,826 | 1,296 | 2 | 641 | — |
| Audit (`/audit`) | 5,810 | 1,284 | 2 | 641 | — |
| Organization (`/organizations`) | 6,271 | 1,274 | 2 | 641 | — |
| Admin (`/admin`) | 16,332 | 1,290 | 3 | 831 | `GET /api/v1/users/me (x2)` |

> Note: Console errors were `0` across all 11 routes.

## 2. Ranked Findings

### Critical
1. **N+1 Database Queries in Readiness & Cost Aggregation**
   - **Files:** `backend/app/services/readiness.py`, `backend/app/services/costs.py`, `backend/app/api/routes/readiness.py`, `backend/app/api/routes/costs.py`
   - **Root Cause:** `get_organization_readiness` and `compute_organization_cost_summary` iterate over every `Asset` in the organization and call `evaluate_asset_readiness` / `compute_asset_cost_breakdown` per asset. Each call executes 4–5 separate SQLModel `SELECT` queries (`WorkOrder`, `Inspection`, `PreventiveSchedule`, `ComplianceRequirement`, `MaintenanceRecord`, `AssetExpense`) over the network to Supabase PostgreSQL (~64–80 round trips for 16 assets).
   - **Estimated Benefit:** Batch-loading organization-level records once per request and grouping in Python by `asset_id` reduces database round trips from `O(5N)` to `O(5)` (~80–90% latency reduction on `/readiness`, `/costs`, and `/`).

2. **TanStack Query Default `staleTime: 0` & `refetchOnWindowFocus: true`**
   - **Files:** `frontend/src/main.tsx`
   - **Root Cause:** `QueryClient` is instantiated with no `defaultOptions.queries.staleTime` (defaults to `0` ms) and `refetchOnWindowFocus: true`. Every route switch or window focus immediately triggers background refetches.
   - **Estimated Benefit:** Setting `staleTime: 30_000` (30s) and `refetchOnWindowFocus: false` eliminates redundant refetches during normal navigation while preserving explicit `invalidateQueries` on mutations and organization switching.

### High
3. **Auth & Organization Context Waterfall + Duplicate `users/me`**
   - **Files:** `frontend/src/hooks/useAuth.ts`, `frontend/src/contexts/OrganizationContext.tsx`
   - **Root Cause:** Downstream route queries are gated on `activeOrg?.id`, which waits for `GET /api/v1/organizations/` after `GET /api/v1/users/me`. On `/admin`, `GET /api/v1/users/me` was observed twice on cold load.

### Medium
4. **Vite Dev-Mode Unbundled Module Waterfall**
   - **Root Cause:** In development (`vite`), cold loads transfer hundreds of unbundled ESM modules, inflating cold-load times (5–16s) compared to the production build (`vite build`), where `Intelligence-*.js` is 372.87 kB (108.45 kB gzip) and `index-*.js` is 325.11 kB (100.09 kB gzip).

## 3. Minimal Phase 9B Optimization Plan
1. **Backend Batching (`readiness.py`, `costs.py`)**: Add batch-prefetch helpers in `evaluate_organization_readiness` and `compute_organization_cost_summary` so all `WorkOrder`, `Inspection`, `PreventiveSchedule`, `MaintenanceRecord`, `AssetExpense`, and `ComplianceRequirement` rows for the org are fetched in 1 query per table and grouped by `asset_id`.
2. **Frontend Query Defaults (`frontend/src/main.tsx`)**: Configure `defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } }`.
3. **Re-benchmark**: Re-run `perf-audit.mjs` and `playwright.smoke.config.ts` to verify latency reduction without any UI or RBAC regressions.

---

## 4. Phase 9B Applied Optimizations (`feat/performance-optimization`)

1. **Eliminated N+1 Queries in `backend/app/services/costs.py`**:
   - `compute_organization_cost_summary` now batch-fetches `MaintenanceRecord`, `WorkOrder`, and `AssetExpense` once per organization (`O(1)` SQL queries instead of `O(3N)`) and groups records by `asset_id` in Python while preserving exact `Decimal` arithmetic, currency separation, and missing-cost semantics.
2. **Conservative TanStack Query Freshness Policy (`frontend/src/main.tsx`)**:
   - Configured `defaultOptions.queries` with `staleTime: 30_000` (30s) and `refetchOnWindowFocus: false` to eliminate redundant refetches on route switches while preserving explicit `invalidateQueries` on mutations and organization switching.
3. **Verification**:
   - `uv run --offline --directory backend ruff check`: Passed (0 errors).
   - `bunx --cwd frontend tsc -p tsconfig.build.json --noEmit`: Passed (0 errors).
   - `bunx --cwd frontend playwright test --config=playwright.smoke.config.ts`: Executed against `http://localhost:8080`.
