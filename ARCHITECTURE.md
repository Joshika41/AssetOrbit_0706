# AssetOrbit — Architecture Blueprint

Practical, KISS-aligned modular monolith architecture extending the existing FastAPI + SQLModel + React + Supabase PostgreSQL foundation.

---

## 1. System Overview & Stack

- **Backend**: FastAPI + SQLModel + Alembic + `psycopg[binary]` + `uv` (Python 3.14)
- **Frontend**: React 19 + TypeScript + Vite + TanStack Router/Query/Table + Tailwind CSS + `@hey-api/openapi-ts` + Bun
- **Database**: Supabase PostgreSQL (app-enforced multi-tenant isolation via `organization_id`; Supabase Data API disabled)
- **Storage**: Private Supabase Storage bucket for future document uploads with backend-controlled authorization
- **Design System**: **Orbital Intelligence** (see [`DESIGN.md`](DESIGN.md))
- **Optional AI**: Gemini (advisory-only summaries/recommendations; core workflows never depend on it)

### Resolved Foundation Decisions
- **Supabase Data API**: Already disabled so all data access flows exclusively through FastAPI.
- **GitHub Auth & Workflow Permissions**: Resolved and ready for CI/CD and focused checkpoint commits.
- **Existing Contracts & Discovery**: Preserve existing authentication flows, generated OpenAPI client (`frontend/src/client/` via `scripts/generate-client.sh` / `openapi-ts`), and Alembic model/migration discovery (`app/models/__init__.py` re-exports).

---

## 2. Product Modules & Boundaries

| # | Module | Responsibilities | Dependencies |
|---|---|---|---|
| 1 | **Organization & Access Management** | Organizations, memberships, 5-role RBAC, auth/session | Core (`security.py`, `deps.py`) |
| 2 | **Asset Registry & Digital Asset Passport** | Asset CRUD, unique asset tags, specs, warranties, lifecycle state, timeline | Module 1 |
| 3 | **Lifecycle Operations & Maintenance** | Work orders, preventive schedules, inspections, transfers, retirement | Modules 1, 2 |
| 4 | **Compliance & Document Management** | Compliance requirements, certificates, secure file metadata & signed URLs | Modules 1, 2 |
| 5 | **Asset Intelligence & Readiness** | Deterministic rule-based readiness scoring (`Ready`, `Attention`, `Not Ready`) + evidence | Modules 2, 3, 4 |
| 6 | **Lifecycle Cost Intelligence** | Acquisition, maintenance, and operating cost aggregation; repair-vs-replace comparison | Modules 2, 3 |
| 7 | **Action Centre & Notifications** | Unified queue of overdue maintenance, expiring warranties/certs, readiness blockers | Modules 3, 4, 5 |
| 8 | **Analytics, Reports & Audit History** | Real-data KPIs, CSV/PDF-ready exports, immutable audit log | Modules 1–7 |

**Boundary Rule**: Modules communicate via service functions in `app/services/` or direct SQLModel queries scoped by `organization_id`. No cross-module circular imports; UI never bypasses backend RBAC.

---

## 3. Folder Structure (Extending Existing Template)

### Backend (`backend/app/`)
```text
app/
├── api/
│   ├── deps.py                 # SessionDep, CurrentUser, OrgContext, RoleChecker
│   ├── main.py                 # API v1 router aggregation
│   └── routes/                 # Thin HTTP handlers per module
│       ├── organizations.py
│       ├── assets.py
│       ├── maintenance.py
│       ├── documents.py
│       ├── readiness.py
│       ├── costs.py
│       ├── actions.py
│       └── audit.py
├── core/                       # Existing config, db, security
├── models/                     # SQLModel tables & schemas per domain
│   ├── __init__.py             # Re-exports all models for Alembic
│   ├── organization.py
│   ├── asset.py
│   ├── maintenance.py
│   ├── document.py
│   ├── readiness.py
│   └── audit.py
├── services/                   # Pure business logic (readiness rules, cost math, audit)
└── alembic/                    # Schema migrations
```

### Frontend (`frontend/src/`)
```text
src/
├── client/                     # Generated OpenAPI SDK (never hand-edit)
├── routes/_layout/             # TanStack file-based routes
│   ├── assets/                 # Registry + Digital Asset Passport ($assetId)
│   ├── maintenance/            # Work orders, inspections, transfers
│   ├── compliance/             # Documents & compliance tracking
│   ├── intelligence/           # Readiness & Lifecycle Cost views
│   ├── actions/                # Action Centre
│   └── reports/                # Analytics & Audit History
└── components/                 # Shared UI + domain components
```

---

## 4. Relational Database & Multi-Tenant Isolation

### Core Entities (All tenant-scoped tables include `organization_id` FK → `organization.id`)
- **`organization`**: `id (UUID PK)`, `name`, `slug (unique)`, `created_at`
- **`organization_member`**: `id`, `organization_id (FK)`, `user_id (FK → user.id)`, `role (enum)`, `created_at`; `UNIQUE(organization_id, user_id)`
- **`asset`**: `id`, `organization_id (FK)`, `asset_tag`, `name`, `category`, `location`, `status (enum)`, `acquisition_date`, `acquisition_cost`, `expected_lifespan_months`, `warranty_expiry`, `assigned_to_user_id (nullable FK)`; `UNIQUE(organization_id, asset_tag)`
- **`maintenance_record`**: `id`, `organization_id (FK)`, `asset_id (FK)`, `type (preventive|corrective|inspection)`, `status (scheduled|in_progress|completed|cancelled)`, `scheduled_date`, `completed_date`, `cost`, `notes`, `performed_by_user_id`
- **`asset_transfer`**: `id`, `organization_id (FK)`, `asset_id (FK)`, `from_location`, `to_location`, `transferred_by_user_id`, `transferred_at`, `notes`
- **`document`**: `id`, `organization_id (FK)`, `asset_id (FK, nullable)`, `title`, `doc_type (warranty|certificate|manual|inspection|other)`, `storage_key`, `mime_type`, `size_bytes`, `expires_at`, `uploaded_by_user_id`
- **`readiness_rule`**: `id`, `organization_id (FK)`, `category (nullable)`, `rule_type`, `threshold_days`, `is_active`
- **`audit_log`**: `id`, `organization_id (FK)`, `actor_user_id (FK)`, `entity_type`, `entity_id`, `action`, `changes_json`, `created_at`

### Isolation Strategy
- **Verified Membership Context**: Every tenant-scoped endpoint depends on `OrgContext` derived strictly from `CurrentUser` + a verified `organization_member` record—never from an unverified client-supplied `organization_id`.
- **Defense in Depth**: Enforce cross-tenant isolation through all three layers:
  1. **Database constraints**: `organization_id` foreign keys on every tenant-scoped table, tenant-scoped unique constraints (e.g., `UNIQUE(organization_id, asset_tag)`), and composite keys where needed to prevent cross-tenant parent/child linking.
  2. **Service validation**: Inject and verify `organization_id` on every query, update, and delete inside `app/services/`.
  3. **Negative authorization tests**: Automated tests asserting that cross-tenant read, write, update, and delete attempts are rejected (`403`/`404`) without leaking record existence.
- **Data API Disabled**: Supabase Data API is disabled so all database access flows exclusively through FastAPI.

---

## 5. Role-Based Permissions (RBAC)

| Role | Scope |
|---|---|
| **Organization Admin** | Full org settings, member/role management, all asset/lifecycle/compliance/audit access |
| **Asset Manager** | Create/edit/transfer/retire assets, configure readiness rules, manage maintenance & docs |
| **Technician** | View assigned/org assets, log maintenance & inspections, upload inspection docs |
| **Department Manager** | View department/org assets, request transfers/maintenance, view readiness & cost reports |
| **Auditor / Viewer** | Read-only access to assets, passports, compliance docs, readiness evidence, and audit logs |

---

## 6. Lifecycle States & Workflows

- **Asset States**: `draft` → `active` ↔ `in_maintenance` → `retired` (terminal; read-only history preserved).
- **Maintenance & Inspections**: `scheduled` → `in_progress` → `completed` (or `cancelled`). Completing a record updates asset `status` back to `active` and writes an `audit_log` entry.
- **Transfers**: Atomic update of `asset.location` / `assigned_to_user_id` + `asset_transfer` record + `audit_log`.
- **Retirement**: Requires reason/notes, sets `status = retired`, records timestamp and actor in `audit_log`.

---

## 7. Deterministic Readiness & Lifecycle Cost Intelligence

- **Readiness Assessment (Rule-Based, Explainable)**:
  - Evaluates each asset against org `readiness_rule`s:
    1. Overdue preventive maintenance / inspection (`scheduled_date < today`) → **Not Ready**
    2. Missing or expired required compliance document (`expires_at < today`) → **Not Ready**
    3. Upcoming expiry/maintenance within `threshold_days` → **Attention**
    4. Otherwise → **Ready**
  - Returns `{ status, score, checks: [{ rule, passed, evidence, detail }] }`—every flag links directly to the underlying record.
- **Lifecycle Cost Intelligence**:
  - `total_maintenance_cost = SUM(maintenance_record.cost)`
  - `total_cost_of_ownership = acquisition_cost + total_maintenance_cost`
  - **Repair vs. Replace**: Compares trailing 12-month maintenance cost + estimated repair against `acquisition_cost` (e.g., flags when cumulative maintenance > 50% of replacement cost or asset age > `expected_lifespan_months`).

---

## 8. API Conventions, Storage, Testing & Verification

- **API Conventions**: RESTful `/api/v1/...`, Pydantic v2 validation, standard `HTTPException` responses, cursor/offset pagination (`skip`, `limit`, `count`), automatic `audit_log` on mutations. Preserve existing authentication flows, generated API contracts (`frontend/src/client/` kept synced via `scripts/generate-client.sh` / `openapi-ts`, never hand-edited), and Alembic migration discovery (`app/models/__init__.py` re-exports all SQLModel tables).
- **Document Storage**: Use **private Supabase Storage** for future document uploads, referenced by `storage_key` in the `document` table. Enforce backend-controlled authorization on every upload, download, and delete—serve files only via short-lived backend-signed URLs or authorized streaming endpoints after verifying `OrgContext` and RBAC.
- **Development & Demo Strategy (Single Supabase Project)**: AssetOrbit uses the existing Supabase PostgreSQL project (`DATABASE_URL`) for development and demonstration, seeded idempotently via `backend/app/seed_demo.py` with identifiable synthetic business data (`northstar-facilities`, `meridian-campus`, `@assetorbit.demo` accounts). All persistence, authentication, authorization, and calculations remain genuine.
- **Isolated Test Database (Deferred for DB-Mutating Integration Tests)**: Never run destructive or database-wiping `pytest` fixtures against `DATABASE_URL`. `backend/tests/conftest.py` enforces a fail-fast `TEST_DATABASE_URL` guard; full DB-mutating integration tests are deferred until a genuinely separate PostgreSQL instance is provisioned.
- **Regression Verification**: Run targeted verification throughout implementation—`ruff`, `mypy`, `ty`, and `pytest` (including negative cross-tenant authorization tests) on the backend; `biome`, `tsc`, `vite build`, and targeted Playwright checks on the frontend. Keep generated OpenAPI contracts synced whenever backend schemas change.

---

## 9. Implementation Readiness & Delivery Scope

### Approved First Implementation Sequence
1. **Shared design tokens and reusable components** — Apply Orbital Intelligence tokens from [`DESIGN.md`](DESIGN.md) to `frontend/src/index.css` and build core reusable primitives (`Button`, `Input`, `Badge`, `Table`, `Card`, `Dialog`, `Skeleton`, `EmptyState`, status pills).
2. **Authentication experience and application shell** — Implement login/auth screens (with optional CSS-only Silk Flow fallback) and responsive sidebar/header shell preserving existing auth flows.
3. **Organization management and RBAC** — Organizations, memberships, verified `OrgContext`, 5-role RBAC, and negative cross-tenant authorization tests against the isolated PostgreSQL test database.
4. **Asset Registry and Digital Asset Passport** — Tenant-scoped Asset CRUD, unique tags, specs, warranties, lifecycle state, Digital Passport Reveal transition, and traceable timeline.
5. **Remaining modules following this blueprint** — Lifecycle Operations & Maintenance, Compliance & Private Storage Documents, Deterministic Readiness Engine & Action Centre, Lifecycle Cost Intelligence, Reports/Audit History, and optional advisory Gemini summaries.

### 8-Week Solo Developer Scope (MVP vs. Future)

- **MVP (Weeks 1–8)**:
  - W1–2: Org/RBAC + Asset Registry & Digital Asset Passport
  - W3–4: Maintenance, Inspections, Transfers, Retirement + Audit Log
  - W5: Compliance & Document Management
  - W6: Deterministic Readiness Engine + Action Centre
  - W7: Lifecycle Cost Intelligence + Real-Data Reports/Exports
  - W8: Optional Gemini advisory summaries, E2E verification, Polish
- **Future (Post-MVP)**: IoT telemetry, predictive ML, digital twins, multi-currency/ERP sync, native mobile apps.
