# Global app shell, navigation, authentication and brand

## SH-01 — Desktop shell composition
Target screenshot 1440×900 (CSS pixels, browser content only):
```text
| 248 sidebar         | header 64: toggle / breadcrumbs                appearance |
| AssetOrbit logo     |----------------------------------------------------------|
| workspace switcher  | 24–32px content padding; route-specific title/action       |
| INTELLIGENCE        |                                                          |
| Overview            | route panels in a responsive grid                         |
| Readiness           |                                                          |
| Costs               |                                                          |
| OPERATIONS          |                                                          |
| Assets              |                                                          |
| Maintenance         |                                                          |
| Transfers           |                                                          |
| Compliance          |                                                          |
| GOVERNANCE          |                                                          |
| Reports / Audit     |                                                          |
| Organization/Admin  |                                                          |
|---------------------|----------------------------------------------------------|
| Appearance/Account  | footer only at content end                               |
```
- Keep sidebar brand navy in both themes (intentional contrast); light workspace is bright porcelain, not dark tint. Sidebar background #0B1425, divider #263650. Logo icon 28–32px + wordmark 20px; use existing Logo component. No stretched or re-drawn icon asset.
- Sidebar expanded ~248px; collapsed ~64px. Header 64px. Workspace selector 44–52px below logo with actual organization name and role, chevrons and accessible menu. Long names ellipsize with tooltip; do not truncate role silently.
- Group captions 11–12px uppercase letter spacing .08em, restrained tint; rows 38–42px with 18–20px icon and 14px label. 8px horizontal inset, 4px gap. Active route: 3px violet/teal edge, soft blue-violet surface, readable white text. Inactive muted readable; hover surface, focus ring. Never highlight unrelated group. Assets highlighted on passport. Current route via aria-current.
- Navigation scrolls independently; footer/account remains reachable at 768px laptop height. Collapsed rail centers icons and shows keyboard-accessible tooltips; group labels collapse without losing order. Persist preference across reload via existing sidebar mechanism; don't create competing provider. Expand/collapse trigger visible header and/or rail and keyboard operable.
- Header: real breadcrumbs, not duplicate title; asset detail breadcrumb Overview > Assets > Passport (or asset name). Link intermediate valid routes. Account and Appearance one discoverable control each; if existing sidebar appearance duplicates top toggle, consolidate without losing access. No fake global search, notification bell or command palette. No meaningless status pill. Superuser/admin UI only according to existing authorization.
- Footer compact; no repeat of copy everywhere; content must reflow. Existing devtools only in dev/test if enabled; don't ship overlay, don't hide actual errors.

## SH-02 — Mobile and accessibility
At <768px sidebar is an accessible Radix/sheet drawer, top trigger and compact wordmark; top header 56px. Open from keyboard and touch, Escape closes, focus returns; page route closes drawer. Theme toggle and workspace switcher remain reachable. No 64px permanent rail stealing mobile width. 390px width: no document horizontal scroll, forms and buttons wrap, dropdowns fit viewport and long org names ellipsize. At 200% zoom route actions and table controls still reachable. No animation that shifts focus or scroll position unexpectedly.

## SH-03 — Workspace switching and session correctness
Use existing OrganizationContext/useAuth, active membership and org APIs. Menu shows actual authorized orgs (e.g. Meridian and Northstar only where user has membership; don't hardcode). Active org checkmark, current role, optional create organization only if authorized. Loading, no memberships, failed load, switched organization, revoked access all explicit. Switching invalidates scoped state, clears selection/results/doc/photo URLs that belonged to previous org; no flash of old metrics, AI response or records; fallback safe route if opened asset inaccessible in new org. Preserve current active org persistence scoped to user; verify sign-out/sign-in cache behavior. Avoid unnecessary mutation of auth code; fix verified gaps narrowly with tests. Keep QR relative redirect through sign-in, prevent unsafe external redirects. Platform admin is separate from organization role.

## AU-01 — Login signature experience
Existing source hints: `components/Common/AuthLayout.tsx`, `routes/login.tsx`, `components/Immersive/BrandFormation.tsx`, `orbital-login-artwork.webp`. Reuse actual form logic. At 1440×900 use 55–60% left cinematic image stage, 40–45% right calm form panel. Left: logo at upper left 32–40px padding, original metallic orbital artwork or verified animation centered around 45% vertical, bottom one tagline ("Every asset has a story. Every decision has evidence."). Stage lighting: deep navy, soft teal/violet edge reflection and metallic focal image, no stock astronaut/galaxy or excessive text. If WebGL unusable, static polished image or independent CSS/2D animated visual (see 11-D). Do not ship blank area or old image while claiming 3D is active. Replay and Skip labelled only if actual animation; never block login. At 1280×800 whole form visible without mandatory scroll.
Right: Appearance upper right, 360–420px form width centered, H1 32px, short sign-in guidance, 48px email/password controls, persistent labels, show/hide password with aria label, forgot password, primary sign-in, existing signup link if permitted. Submit using existing login/access-token flow, prevent double submits, real invalid creds error + retry; no raw exception or password in logs/screenshot. Loading button while pending; form works with no GPU, AI, Motion or images. Do not hardcode demo credentials or automatic login in production. If user enters follow-up route via QR, honor safe redirect.
Light form: #FFFFFF or #F4F7FC, foreground #152238, violet button; retain cinematic dark left stage as intentional contrast. Mobile: logo compact, form first, optional restrained static banner (no heavy scene); 16–24px padding, input font >=16px if mobile zoom concern. Login errors, autofill, password managers and keyboard intact.

## AU-02 — Signup / recovery / reset / account-related routes
Reuse AuthLayout, one clear heading and concise instructions specific to action. Existing email/password validation, recovery and reset token flows remain. Don't expose whether email exists if backend deliberately hides it. Respect current auth security and restrictions; never add silent bypass or fake social auth. Keep link back to login/sign-in. Theme, focus order, success/error and submit behavior consistent. Account/settings details in 10. Not-found/403 route: clear message, "Back to Overview" or "Sign in" when appropriate; no private asset info in error. Unauthenticated screens cannot render private content behind overlays.

## Acceptance
SH-01 to 03: actual screenshots 1440×900 and 1280×800 both themes; 64px collapsed rail and persisted reload; mobile drawer screenshot and keyboard. Switch real authorized orgs and check names, counts, route and cache; do not create membership to force test. AU-01/AU-02: normal login and correct error, redirect from signed-out asset, reduced motion, no WebGL, mobile, theme persistence. Record whether true animation is actually present.
