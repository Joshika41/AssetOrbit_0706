# AssetOrbit — Functional & Security Acceptance Report

**Baseline Commit:** `e10a8e3` (UI freeze) / `429fcde` (QR verification docs pushed)<br>
**Branch:** `feat/immersive-product-experience`<br>
**Execution Date:** 2026-12-23<br>
**Isolation update** — The original run skipped writes. Stage 1 (9c79f99) migrated a temporary local PostgreSQL cluster and passed 95 tests. See [evidence](STAGE1_POSTGRES.md).

---

## 1. Execution Summary

| Category | Executed | Passed | Failed | Skipped / Blocked |
| --- | --- | --- | --- | --- |
| Backend non-mutating unit tests (`pytest tests/unit/ -v`) | **36** | **36** | 0 | 0 |
| Backend lint (`ruff check`) | **1 suite** | **PASS** | 0 | 0 |
| Backend type check (`mypy app`) | **42 files** | **PASS** | 0 | 0 (`Success: no issues found in 42 source files`) |
| Backend API/CRUD (Stage 1) | 59 | 59 | 0 | 0 |
| Frontend static/build (reused from `e10a8e3` / `7601454`) | Reused | **PASS** | 0 | 0 (`biome`, `tsc`, `vite build`) |
| Live Gemini OrbitBrief (reused prior evidence) | Reused | **PASS** | 0 | 0 (`gemini-3.5-flash-lite`, POST=1, 5.4s, 3 refs) |

---

## 2. Detailed Requirement Matrix

| Workflow / Requirement | Expected Behavior | Actual Result | Method | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Work order valid & invalid transitions | Valid state flow allowed; invalid jumps rejected; reopen requires reason | Valid/invalid transitions and reopen reason enforcement verified | Unit test | **PASS** | `tests/unit/test_lifecycle_unit.py` |
| Preventive maintenance due intervals | Deterministic next due date computation | Verified across interval types | Unit test | **PASS** | `tests/unit/test_lifecycle_unit.py` |
| Readiness deterministic rules | Retired=`not_applicable`, unassessed=`insufficient_evidence`, blockers/warnings drive `not_ready`/`attention_required`/`ready` | All 8 readiness policy rules passed | Unit test | **PASS** | `tests/unit/test_readiness_unit.py` |
| Compliance evaluation & file safety | Valid/expiring/expired/missing states; PDF validation; org-scoped storage key without path traversal | State matrix, valid PDF/spoofed rejection, and org-scoped key passed | Unit test | **PASS** | `tests/unit/test_compliance_unit.py` |
| Lifecycle cost math & Repair-vs-Replace | Exact Decimal math, null acquisition ≠ 0, currency separation, sunk costs excluded | All 4 cost calculation rules passed | Unit test | **PASS** | `tests/unit/test_costs_unit.py` |
| CSV/PDF report exports | CSV formula-injection neutralization and valid PDF generation | Passed | Unit test | **PASS** | `tests/unit/test_reporting_audit_brief_unit.py` |
| RBAC & org context isolation (unit) | Signup cannot grant superuser; unauthorized roles blocked (`technician`, `dept_manager`, `auditor`); missing/non-member org returns 404 | All 14 RBAC & slug tests passed | Unit test | **PASS** | `tests/unit/test_org_rbac_unit.py` |
| Auditor UI write restrictions | `Save scenario` hidden on `/costs`; `/admin` redirects back to `/` | Verified in live browser (`auditorSaveButtonVisible: false`, `auditorAdminRedirected: true`) | Live Playwright | **PASS** | Prior Batch C check |
| AI safety & fallback | Rejects non-demo org, allowlists fields (no PII), falls back to `rule_based`, zero auto calls | Passed unit test + live Playwright (`orbitBriefPosts: 0` on navigation) | Unit + Playwright | **PASS** | `tests/unit/test_reporting_audit_brief_unit.py`, prior live checks |
| QR laptop webcam scan (`QR-05`) | Phone-displayed QR scanned via laptop webcam → Passport | User confirmed successful scan and navigation | Manual test | **MANUALLY VERIFIED** | Recorded in `STATUS.md` (`429fcde`) |
| QR printed-label scan (`QR-06`) | Scan printed label on physical asset | Not yet performed | Manual | **PENDING** | Retained per scope |
| QR smartphone scan (`QR-07`) | Smartphone camera scan & hardware demo | Deferred | Manual | **DEFERRED** | Laptop-first review scope |
| Full DB-mutating E2E (asset, work order, transfer, document and audit persistence) | Isolated end-to-end verification | Stage 1 API/CRUD coverage only | Partial | **PENDING** | Separate lifecycle checks required |
| Live SEM (`EDU-LAB-001`), live Pump anatomy & superuser `/admin` screenshot | Rendered against live seeded orgs/superuser | Not captured in this read-only Auditor pass | Visual | **BLOCKED** | Requires authorized superuser & Meridian Campus sessions |

---

## 3. Remaining Blockers & Recommended Next Actions
1. Complete the outstanding lifecycle E2E matrix using isolated PostgreSQL. The integration runner is available.
2. **Capture live superuser `/admin` & Meridian Campus `EDU-LAB-001` / Pump screenshots (P2):** Requires authorized credentials outside the Auditor demo account.
3. **Physical printed-label QR scan (`QR-06`, P2):** Print a label from Passport and scan once with the laptop webcam.

## 4. Files Changed During the Original Acceptance Pass
- `docs/review/FUNCTIONAL_ACCEPTANCE.md` (new report)
- `docs/ui-specs/STATUS.md` (updated test evidence note)
- **Zero** application source, backend, database, env, or dependency changes.

## 5. Stage 2 follow-up

The [OrbitGraph review](ORBITGRAPH.md) records 37 unit and 60 API/CRUD passes on disposable PostgreSQL, plus a passing Chromium smoke test. Manager relationship changes persisted across reload and removal was verified. These checks cover dependency management only. The pending lifecycle, hardware and privileged screenshot items above remain open.
