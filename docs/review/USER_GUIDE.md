# AssetOrbit — Role-Based User Guide & Demo Walkthrough

> Workflow verification distinguishes **LIVE VERIFIED** (exercised against `http://localhost:8080` in browser/Playwright), **FIXTURE VERIFIED** (isolated intercepted API), and **SOURCE INSPECTED** (confirmed in UI/route code without mutating the demo database).

## Quick Navigation
- **App URL:** `http://localhost:8080`
- **Global QR Action:** **Scan Asset** button in the top bar (all authenticated routes)
- **Theme Toggle:** Top-bar toggle or `/settings` → **Appearance**

---

## 1. Organization Administrator (`admin`) — *SOURCE INSPECTED*
1. **Configure Structure:** Open **Organization** (`/organizations`) → **General** (update name/description), **Sites** (create/manage sites), **Departments** (associate departments with sites).
2. **Manage Members & Roles:** Switch to **Members & Roles** → add existing users with explicit role (`admin`, `asset_manager`, `department_manager`, `technician`, `auditor`) and department scope where supported.
3. **Govern Assets & Approvals:** Register assets (`/assets`), add compliance requirements (`/compliance` → **Add requirement**), verify/reject uploaded compliance documents, approve/reject transfers (`/transfers`), verify resolved work orders (`/maintenance`), and save Repair-vs-Replace cost scenarios (`/costs`).
4. **Effect Elsewhere:** Structural changes immediately scope selectors across Maintenance, Transfers, and Compliance; role changes control visible write actions while backend RBAC remains authoritative.

## 2. Asset Manager (`asset_manager`) — *SOURCE INSPECTED*
1. **Daily triage** starts on **Readiness**. Review **Focus today**, then open **Full queue**. Search by issue or asset and combine priority, issue, finding and overdue filters. Expand **Why this priority?** and use **View evidence** to reach the highlighted source. **Simulate impact** appears for supported interventions. Closing the simulation leaves recorded data untouched. See the [priority rules and demo](INTELLIGENT_ACTION_CENTRE.md).
2. **Asset Stewardship:** Open **Assets** (`/assets`) → switch Gallery/Table views → register or edit an asset → open its **Digital Asset Passport** (`/assets/$assetId`) → print its QR label (`Print label`).
3. **Compliance & Costs:** Review expiring/missing requirements on `/compliance`, upload/renew documents inside Passport, compare and **Save scenario** on `/costs`.
4. **Effect Elsewhere:** Completing PMs, verifying documents, or creating WOs invalidates Readiness, Action Centre, Overview, and Audit caches.

## 3. Maintenance Technician (`technician`) — *SOURCE INSPECTED*
1. **Find Work:** Open **Maintenance** (`/maintenance`) → **Work orders** tab (open critical items are sorted first) → filter by priority/status or search WO # / asset code.
2. **Execute Workflow:** Expand **Details** → transition state strictly as permitted (`Start` → `Hold`/`Resume` → `Resolve`). Technicians cannot jump straight to `Verify` (requires Admin/Asset Manager).
3. **Preventive & Inspections:** Switch to **Preventive schedules** → click **Complete occurrence**; or **Inspections** → mark `Pass`/`Fail` → click **Convert to WO** for failed items.
4. **Transfer Receipt:** On **Transfers** (`/transfers`), click **Confirm receipt** for `approved` requests.
5. **Effect Elsewhere:** Updating WOs/PMs/inspections feeds back into Readiness blockers, Audit trail, and Passport History.

## 4. Department Manager (`department_manager`) — *SOURCE INSPECTED*
1. **Scope Review:** Use **Overview** (`/`) and **Readiness** (`/readiness`) to monitor assets assigned to the department.
2. **Transfers:** Open **Transfers** (`/transfers`) → submit a relocation request (inline preview warns if destination equals current site) or **Approve**/**Reject** pending requests.
3. **Financial Planning:** Open **Costs** (`/costs`) → run **Repair-vs-Replace** comparisons (`Save scenario` is restricted to Admin/Asset Manager).

## 5. Auditor / Viewer (`auditor`) — *LIVE VERIFIED (Marcus Chen, Northstar Facilities)*
1. **Readiness investigation** starts with the current findings under **Intelligent Action Centre**. Expand a finding and choose **Open OrbitBrief** to select the asset. **Ask OrbitBrief** requests an advisory explicitly. Counts vary with current records and deadlines.
2. **Operational & Compliance Review:** Inspect **Maintenance** (`/maintenance`), **Transfers** (`/transfers` — shows `Read-only record`), and **Compliance** (`/compliance` — no verify/reject/add controls visible).
3. **Costs Verification:** Open **Costs** (`/costs`) → review separated **Acquisition (`$1,391,800.00`)** vs **Non-acquisition (`$1,025.00`)** breakdown → confirm `Save scenario` is hidden and displays `Read-only role`.
4. **Governance & Exports:** Open **Reports** (`/reports`) → choose from 4 grouped report domains → export CSV/PDF. Open **Audit** (`/audit`) → filter by event type → follow mono asset code links to Passports.
5. **Boundary Check:** Navigating to `/admin` redirects cleanly back to `/` (verified live).

---

## 6. Physical QR-to-Passport-to-Intelligence Demo Journey
1. **Label Preparation:** Open `AST-CNC-001` Passport → click **Print label** (uses `VITE_PUBLIC_APP_URL` when deployed over HTTPS; falls back to current origin).
2. **Scan Initiation:** Click **Scan Asset** in the top bar (works on desktop and `390×844` mobile).
   - *Verified via Upload & Code:* Uploading a generated QR PNG (`jsQR`) or typing `AST-CNC-001` resolves through authorized APIs and opens `/assets/f39326bb-1342-445a-b543-8d1c5bf462a9`.
   - *Security Verified:* Foreign URLs (`https://evil.example/...`), unsafe schemes (`javascript:alert(1)`), and unknown codes (`NOPE-999`) are rejected inline with zero redirects. Unauthenticated scans redirect to `/login?redirect=/assets/<id>` preserving target safely.
   - *Manually Verified (2026-12-23):* Phone-displayed AssetOrbit QR code scanned through the laptop webcam navigated cleanly to the Digital Asset Passport. Printed-label scanning on a physical asset remains `PENDING`; smartphone camera scanning remains `DEFERRED`.
3. **Inspect Passport & Intelligence:** Review **Identity & Specs**, switch to **3D Anatomy** (layered 2.5D CNC: `Assemble` → `50% Mid` → `Explode` → select `04 Automatic tool changer`), then inspect **Readiness** and click **Generate OrbitBrief**.
4. **Verify Cross-Module Evidence:** Follow an OrbitBrief evidence link (`Open`) directly to `/maintenance` or `/compliance` to see the exact source record behind the verdict.
