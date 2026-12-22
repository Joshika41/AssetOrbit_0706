---
name: AssetOrbit — Orbital Intelligence
description: Precision operational intelligence and digital asset lifecycle design system for light and dark environments.
colors:
  # Dark theme core ("Midnight Telemetry")
  midnight: "#090E1A"
  deep-space: "#141C2E"
  deep-space-elevated: "#1C2740"
  iris: "#818CF8"
  aurora: "#5EEAD4"
  titanium: "#F1F5F9"
  titanium-muted: "#94A3B8"
  orbital-line-dark: "#26334D"

  # Light theme core ("Porcelain Daylight")
  porcelain: "#F5F7FB"
  white: "#FFFFFF"
  porcelain-subtle: "#EBEEF5"
  indigo: "#4F46E5"
  deep-teal: "#0F766E"
  graphite: "#172033"
  graphite-muted: "#475569"
  orbital-line-light: "#DCE2EE"

  # Accessible semantic colors — Light theme
  ready-light: "#15803D"
  ready-bg-light: "#ECFDF3"
  ready-border-light: "#BBF7D0"
  attention-light: "#B45309"
  attention-bg-light: "#FFFBEB"
  attention-border-light: "#FDE68A"
  critical-light: "#B91C1C"
  critical-bg-light: "#FEF2F2"
  critical-border-light: "#FECACA"
  info-light: "#1D4ED8"
  info-bg-light: "#EFF6FF"
  info-border-light: "#BFDBFE"

  # Accessible semantic colors — Dark theme
  ready-dark: "#4ADE80"
  ready-bg-dark: "#0D2818"
  ready-border-dark: "#166534"
  attention-dark: "#FBBF24"
  attention-bg-dark: "#2A1F0A"
  attention-border-dark: "#92400E"
  critical-dark: "#F87171"
  critical-bg-dark: "#2C1215"
  critical-border-dark: "#991B1B"
  info-dark: "#60A5FA"
  info-bg-dark: "#0F213B"
  info-border-dark: "#1E40AF"

typography:
  display:
    fontFamily: "Manrope, Inter, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  page-title:
    fontFamily: "Manrope, Inter, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  section-title:
    fontFamily: "Manrope, Inter, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  card-title:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.005em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  body-sm:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0.02em"
  mono-id:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.01em"
    fontFeature: "\"tnum\" 1, \"zero\" 1"
  mono-kpi:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
    fontFeature: "\"tnum\" 1"

rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"

spacing:
  unit: "4px"
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"

components:
  button-primary-light:
    backgroundColor: "{colors.indigo}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-primary-dark:
    backgroundColor: "{colors.iris}"
    textColor: "{colors.midnight}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-secondary-light:
    backgroundColor: "{colors.white}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-secondary-dark:
    backgroundColor: "{colors.deep-space-elevated}"
    textColor: "{colors.titanium}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  input-light:
    backgroundColor: "{colors.white}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "36px"
  input-dark:
    backgroundColor: "{colors.midnight}"
    textColor: "{colors.titanium}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "36px"
  badge-status:
    rounded: "{rounded.full}"
    padding: "2px 10px"
    height: "22px"
  card-surface-light:
    backgroundColor: "{colors.white}"
    textColor: "{colors.graphite}"
    rounded: "{rounded.lg}"
    padding: "20px"
  card-surface-dark:
    backgroundColor: "{colors.deep-space}"
    textColor: "{colors.titanium}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: AssetOrbit — Orbital Intelligence

## Overview

**Creative North Star: "Precision Observatory"**

Orbital Intelligence replaces the earlier Emerald Enterprise concept with a quieter, sharper, instrument-grade visual language built for physical asset operations. Imagine a modern observatory control room crossed with a calibrated engineering passport: calm structural surfaces, razor-crisp hairline boundaries, disciplined tabular typography, and light that appears only to signify state, focus, or verified evidence.

AssetOrbit operates primarily in **Operate mode** (dashboards, registries, workflows, inspections, audits, settings), where scannability, trust, and speed outperform theatrical ornament. Atmospheric personality—such as **Silk Flow** and **Orbital Glass**—is reserved strictly for entry moments (login, onboarding), contextual overlays, and the flagship **Asset Orbit Explorer**. Core operational screens stay flat, quiet, legible, and completely usable with zero animation.

We explicitly reject generic AI-generated dashboard aesthetics: no neon-soaked dark cards, no gratuitous purple-to-pink gradients, no identical stacked glassmorphism widgets, no decorative charts without real backing records, and no display typography masquerading as dense UI labels.

**Key Characteristics:**
- **Dual-theme parity:** Equal craft in **Midnight Telemetry** (dark) and **Porcelain Daylight** (light)—never a quick CSS invert.
- **Evidence-first clarity:** Technical identifiers, readiness scores, dates, and financial figures sit in monospace tabular numerals with direct links to supporting records.
- **Restrained luminosity:** Brand accents (`Iris`/`Aurora` in dark, `Indigo`/`Deep Teal` in light) mark active state, primary actions, and directional focus—never large decorative fills.
- **Independent semantics:** `Ready`, `Attention`, `Not Ready`, and `Info` use dedicated, high-contrast semantic hues completely decoupled from brand accents.
- **Motion with purpose:** Native CSS transitions (150–250 ms) communicate state changes; essential workflows never depend on motion and honor `prefers-reduced-motion`.

---

## Colors

A dual-polarity neutral palette anchored by deep astronomical slate in dark mode and cool architectural porcelain in light mode, paired with high-precision indigo/teal accents and strictly separated semantic status colors.

### Dark Theme — "Midnight Telemetry"
- **Midnight** (`#090E1A`): Primary application canvas and deepest inset surface (inputs inside elevated cards).
- **Deep Space** (`#141C2E`): Primary structural surface for cards, tables, top bars, and sidebars.
- **Deep Space Elevated** (`#1C2740`): Hover rows, active navigation items, popovers, and secondary buttons.
- **Iris** (`#818CF8`): Primary brand accent for primary actions, active focus rings, and selected indicators. Always pair with **Midnight** (`#090E1A`) text when used as a solid button fill (6.8:1 contrast).
- **Aurora** (`#5EEAD4`): Secondary precision accent for verified readiness highlights, active orbital links, and subtle data emphasis. Never used as a large surface fill.
- **Titanium** (`#F1F5F9`): Primary readable text and icon color (17.6:1 on Midnight, 14.3:1 on Deep Space).
- **Titanium Muted** (`#94A3B8`): Secondary labels, table headers, timestamps, and metadata (7.0:1 on Midnight, 5.7:1 on Deep Space).
- **Orbital Line Dark** (`#26334D`): Hairline 1px borders and table dividers.

### Light Theme — "Porcelain Daylight"
- **Porcelain** (`#F5F7FB`): Primary application canvas providing subtle separation beneath crisp white work surfaces.
- **White** (`#FFFFFF`): Elevated primary surface for cards, tables, dialogs, and form controls.
- **Porcelain Subtle** (`#EBEEF5`): Sidebar rail tint, table header bands, disabled fills, and skeleton bases.
- **Indigo** (`#4F46E5`): Primary brand accent for primary actions, active nav borders, and focus rings. Always pair with **White** (`#FFFFFF`) text on solid fills (6.2:1 contrast).
- **Deep Teal** (`#0F766E`): Secondary precision accent for verified highlights, orbital connectors, and positive trend anchors (5.4:1 on White).
- **Graphite** (`#172033`): Primary readable text and headings (16.4:1 on White, 15.4:1 on Porcelain).
- **Graphite Muted** (`#475569`): Secondary labels, helper text, column headers, and metadata (7.5:1 on White, 7.0:1 on Porcelain).
- **Orbital Line Light** (`#DCE2EE`): Hairline 1px borders and dividers.

### Independent Semantic Colors (Status & Evidence)
Semantic status colors are strictly independent of brand colors so brand highlights are never confused with operational health.

| Semantic State | Role | Light (Text / Tint / Border) | Dark (Text / Tint / Border) | Required Icon Pair |
|---|---|---|---|---|
| **Ready / Success** | Passing rules, completed work, active valid cert | `#15803D` / `#ECFDF3` / `#BBF7D0` | `#4ADE80` / `#0D2818` / `#166534` | CheckCircle / Solid dot |
| **Attention / Warning** | Approaching expiry or due window (`threshold_days`) | `#B45309` / `#FFFBEB` / `#FDE68A` | `#FBBF24` / `#2A1F0A` / `#92400E` | AlertTriangle / Diamond |
| **Not Ready / Critical** | Overdue maintenance, expired/missing doc, destructive | `#B91C1C` / `#FEF2F2` / `#FECACA` | `#F87171` / `#2C1215` / `#991B1B` | XCircle / Octagon |
| **Info / Active** | Scheduled, in-progress, advisory AI note | `#1D4ED8` / `#EFF6FF` / `#BFDBFE` | `#60A5FA` / `#0F213B` / `#1E40AF` | Info / Clock |
| **Neutral / Retired** | Draft, cancelled, terminal retired asset | `#475569` / `#EBEEF5` / `#DCE2EE` | `#94A3B8` / `#1C2740` / `#26334D` | MinusCircle / Archive |

### Named Rules
**The Brand-vs-Status Separation Rule.** Never use `Iris`/`Indigo` to mean "warning" or "ready", and never use `Aurora`/`Deep Teal` as a stand-in for semantic **Ready** badges. Operational state always draws from the semantic table above.

**The No-Color-Alone Rule.** Every status badge, readiness indicator, validation error, and chart series must pair color with a clear text label and distinct icon or shape so users with color vision deficiency read operational health instantaneously.

**The 60-30-10 Restraint Rule.** At least 60% of any viewport is quiet canvas (`Midnight`/`Porcelain`), ~30% is structural surface (`Deep Space`/`White` + hairline borders), and ≤10% carries accent or semantic color.

**The Design Interpretation Rule.** Design reference images communicate visual direction, information hierarchy, composition, atmosphere, and possible interactions. Never mechanically reproduce illustrations, diagrams, labels, widgets, or example data from reference screenshots. Every visual component must serve an identifiable user need—avoid duplicate navigation, redundant cards, decorative diagrams, and unnecessary empty space. Prioritise meaningful information visualization over visual ornamentation.

---

## Typography

Three tightly choreographed families serve distinct jobs without competing:
- **Manrope** (headings & brand expression): Geometric clarity with subtle humanist warmth—gives page headers, empty-state titles, and the Digital Asset Passport hero an authoritative identity.
- **Inter** (application content & controls): Neutral, ultra-legible sans built for dense tables, forms, buttons, menus, and long-session operations.
- **IBM Plex Mono** (identifiers & technical data): Distinguishes asset tags (`AST-2026-0042`), serial numbers, UUID prefixes, currency totals, cost ratios, and audit timestamps with crisp tabular alignment (`font-variant-numeric: tabular-nums slashed-zero`).

### Type Scale (Fixed `rem` — Operate Mode)
Product UI uses a fixed `rem` scale (ratio ~1.15–1.25) rather than fluid `clamp()` sizing so tables, sidebars, and headers remain predictable across desktop monitors.

| Role | Family | Weight | Size | Line Height | Tracking | Usage |
|---|---|---|---|---|---|---|
| **Display** | Manrope | 700 | `2rem` (32px) | `1.15` | `-0.025em` | Login hero, onboarding title |
| **Page Title** | Manrope | 700 | `1.5rem` (24px) | `1.25` | `-0.02em` | Route H1, Passport asset name |
| **Section Title** | Manrope | 600 | `1.125rem` (18px) | `1.35` | `-0.01em` | Major panel & drawer headings |
| **Card Title** | Inter | 600 | `0.9375rem` (15px) | `1.4` | `-0.005em` | Card headers, dialog titles |
| **Body** | Inter | 400 | `0.875rem` (14px) | `1.5` | `0em` | Standard copy, forms, descriptions |
| **Body Small** | Inter | 400 | `0.8125rem` (13px) | `1.45` | `0em` | Dense table cells, activity entries |
| **Label** | Inter | 600 | `0.75rem` (12px) | `1.35` | `0.02em` | Form labels, table headers, badges |
| **Micro** | Inter | 500 | `0.6875rem` (11px) | `1.3` | `0.03em` | Keyboard hints, timestamp captions |
| **Mono ID** | IBM Plex Mono | 500 | `0.8125rem` (13px) | `1.4` | `0.01em` | Asset tags, serials, doc IDs |
| **Mono KPI** | IBM Plex Mono | 600 | `1.5rem` (24px) | `1.2` | `-0.02em` | Primary KPI values, TCO figures |

### Named Rules
**The Mono-for-Evidence Rule.** Any unique identifier (`asset_tag`, `storage_key`, serial number), financial total, readiness score, or ISO timestamp must use `IBM Plex Mono` with `tabular-nums` so vertical columns scan instantaneously.

**The No-Display-in-Controls Rule.** Never use `Manrope` inside buttons, form labels, badges, navigation items, or dense table cells. `Inter` owns all operational chrome.

**The Prose Measure Rule.** Descriptive paragraphs, error explanations, and readiness evidence summaries cap at `65ch–72ch` width; data tables may span full available container width.

---

## Layout

A crisp 4px base grid governs all spacing, alignment, and component rhythm. Responsive behavior is structural (collapsing sidebars, switching multi-column grids, transforming tables into card lists), never shrunken typography.

### Spacing Scale
`4px` (tight icon gap) · `8px` (compact control gap) · `12px` (form label-to-input / row cell padding) · `16px` (standard inner padding) · `20px` (card padding) · `24px` (section gap) · `32px` (major page region gap) · `48px` (auth/empty-state breathing room).

### Responsive Breakpoints
| Token | Min Width | Layout Behavior |
|---|---|---|
| `base` | `0px` | Single-column stack; bottom-sheet/drawer nav; scrollable or stacked asset cards |
| `sm` | `640px` | 2-column compact KPI row; inline action bars wrap cleanly |
| `md` | `768px` | Tablet layout; collapsible icon rail or slide-over sidebar; 2-column Passport metadata |
| `lg` | `1024px` | Standard desktop shell: fixed `240px` sidebar + `56px` top bar + multi-column content |
| `xl` | `1280px` | Expanded analytical workspace (`max-width: 1440px` content container); side-by-side detail panes |
| `2xl` | `1536px` | Generous outer gutter; content remains capped at `1440px` (`100%` for dense registry tables when toggled) |

### Application Shell Proportions
- **Left Sidebar:** `240px` expanded / `64px` collapsed icon rail (keyboard-accessible tooltips on collapse).
- **Top Header Bar:** `56px` height, sticky, containing breadcrumbs/context title, organization switcher (derived from verified memberships), quick search trigger, theme toggle, and user menu.
- **Page Header Band:** Route title (`Manrope 24px`), concise single-line context or asset tag, and right-aligned primary action (max 1 solid primary button per view).
- **Content Padding:** `24px` horizontal/vertical on desktop (`lg+`), `16px` on tablet/mobile.

---

## Elevation & Depth

AssetOrbit uses **tonal surface layering + crisp 1px hairline borders** instead of heavy drop shadows. In dark mode, borders and subtle luminance steps carry depth; in light mode, clean white cards lift softly off the Porcelain canvas.

### Shadow Vocabulary
| Token | Light Mode Value | Dark Mode Value | Usage |
|---|---|---|---|
| `shadow-none` | `none` | `none` | Default cards, tables, sidebar (rely on 1px border) |
| `shadow-subtle` | `0 1px 2px rgba(23, 32, 51, 0.05)` | `0 1px 2px rgba(0, 0, 0, 0.35)` | Inputs, secondary buttons, sticky table header |
| `shadow-overlay` | `0 12px 32px -8px rgba(23, 32, 51, 0.14)` | `0 16px 40px -8px rgba(0, 0, 0, 0.55)` | Dialogs, command palette, popovers, dropdowns |
| `shadow-orbital-focus` | `0 0 0 3px rgba(79, 70, 229, 0.22)` | `0 0 0 3px rgba(129, 140, 248, 0.28)` | `:focus-visible` keyboard ring across interactive controls |

### Named Rules
**The Hairline-First Rule.** Separation between layout regions starts with a 1px solid border (`Orbital Line`) and a single tonal step. Reserve drop shadows exclusively for floating overlays (`dialog`, `popover`, `dropdown`, `toast`).

**The Selective Orbital Glass Rule.** Translucent frosted surfaces (`backdrop-filter: blur(12px)` at 78–86% opacity + 1px inner edge highlight) are permitted **only** on overlays, sticky context bars, and floating navigation—never on dense data tables, forms, or primary reading cards where contrast and GPU cost suffer.

---

## Shapes

Controlled precision geometry: neither brutalist squareness nor bubbly consumer roundness.

- **Extra Small (`4px`):** Checkboxes, inline code chips, compact table indicators.
- **Small (`6px`):** Menu items, compact icon buttons, tooltip shells.
- **Medium (`8px`):** Primary/secondary buttons, text inputs, selects, inline alerts.
- **Large (`12px`):** Cards, table wrappers, Digital Asset Passport summary bands, drawers.
- **Extra Large (`16px`):** Auth surface container, modal dialogs, Asset Orbit Explorer canvas.
- **Full (`9999px`):** Status pills, avatars, orbital nodes, unread dot indicators.

Borders are consistently `1px solid` (never thick decorative left stripes wider than `3px`). Focus rings use a clean `2px` offset or `3px` outer glow ring with ≥3:1 contrast against adjacent surfaces.

---

## Components

Every interactive component ships with complete states: **default, hover, focus-visible, active, disabled, loading, and error**. Built on the existing Radix UI + Tailwind v4 + `class-variance-authority` stack.

### 1. Buttons
- **Primary:** Solid `Indigo` (light) / `Iris` (dark) with high-contrast foreground text (`White` / `Midnight`). Radius `8px`, height `36px` (`32px` compact, `40px` large), padding `8px 16px`, `Inter 14px / 600`. Max **one** primary action per view or dialog.
- **Secondary:** Solid surface (`White` / `Deep Space Elevated`) with `1px` `Orbital Line` border. Used for supporting actions (`Export CSV`, `Cancel`, `Filter`).
- **Ghost:** Transparent fill, muted text turning primary on hover. Used for toolbar actions, icon triggers, and table row menus.
- **Destructive:** Semantic critical fill (`#B91C1C` light / `#F87171` dark with dark text) reserved for irreversible actions (`Retire Asset`, `Remove Member`). Always paired with a confirmation step describing the exact consequence.
- **Loading state:** Inline spinner replaces leading icon, button width remains locked (no layout shift), `aria-busy="true"`, disabled against double-submit.

### 2. Form Controls (Input, Select, Textarea, Date)
- Height `36px`, radius `8px`, `1px` `Orbital Line` border, label positioned strictly above control (never placeholder-only).
- Helper text in `12px` muted below; validation error in semantic **Critical** color with icon and `aria-describedby` link.
- Focus uses `shadow-orbital-focus` ring. Read-only fields (e.g., retired asset specs or immutable `asset_tag`) display subtle tinted surface and `IBM Plex Mono` value with a lock/read-only cue.

### 3. Status Badges & Readiness Pills
- Pill shape (`9999px`), `22px` height, `2px 10px` padding, `12px / 600` label + leading `12px` icon or `6px` geometric indicator.
- Always map to the independent semantic palette (`Ready`, `Attention`, `Not Ready`, `In Maintenance`, `Retired`, `Scheduled`, `Completed`).
- Clicking a readiness pill reveals the deterministic rule evidence behind that status.

### 4. Data Tables (`@tanstack/react-table`)
- Enclosed in `12px` bordered container; zero outer drop shadow.
- Sticky header row (`40px` height, `12px / 600` uppercase-subtle or title case muted label, `Orbital Line` bottom border).
- Row height `44px` standard (`36px` compact density toggle, `52px` comfortable for touch).
- Identifiers (`asset_tag`), numeric costs, counts, and dates use `IBM Plex Mono` with `tabular-nums`; numeric columns right-align.
- Row hover shifts gently to `Porcelain Subtle` / `Deep Space Elevated`. Keyboard focus moves cleanly across interactive row actions.

### 5. Cards & Metric Tiles
- Flat tonal surface (`White` / `Deep Space`), `12px` radius, `1px` border, `20px` padding.
- **Metric tiles** show: concise label, primary `IBM Plex Mono` value from real backend data, and a single contextual delta or evidence link (e.g., "3 overdue inspections"). Never add decorative sparklines with fabricated series.

### 6. Dialogs, Drawers & Overlays
- Prefer **inline expansion** or **side drawers** (`480px–600px` wide) for inspection logs, transfer forms, and readiness evidence so users keep list context.
- Reserve centered modals (`max-width: 520px`, `16px` radius) for focused confirmations (retirement reason, delete member) or short creation forms.
- Overlays render via Radix portals so they are never clipped by `overflow: hidden` ancestors. `Esc` closes cleanly; focus traps inside and returns to trigger on close.

### 7. Navigation & Organization Switcher
- Active sidebar link uses tinted accent pill + `2px` leading accent bar (`Indigo` / `Iris`).
- Top bar organization switcher displays the active organization derived strictly from verified membership records and indicates current user role (`Admin`, `Asset Manager`, `Technician`, `Dept Manager`, `Auditor`).

### 8. Notifications / Toasts (`sonner`)
- Positioned bottom-right (desktop) or top-center (mobile). Concise action-oriented copy ("Work order completed — Asset AST-0042 returned to Active"). Success toasts may trigger a subtle **Orbital Ripple** ring on the icon; errors persist until dismissed.

---

## Motion & Signature Experiences

Motion in AssetOrbit serves orientation, confirmation, and spatial understanding—never blocking workflows or delaying first paint. Standard UI transitions run **150 ms–250 ms** with crisp deceleration (`cubic-bezier(0.22, 1, 0.36, 1)`).

### Signature Visual Experiences (All Native CSS / React / Lightweight SVG)

| # | Experience | Where It Appears | Implementation Approach | Budget & Reduced-Motion Fallback |
|---|---|---|---|---|
| 1 | **Silk Flow** | Login & onboarding backgrounds only | Layered CSS radial gradients with slow `background-position` / `transform` drift (low opacity ≤12% in light, ≤18% in dark) | 18–24 s gentle loop; `prefers-reduced-motion: reduce` freezes as a static architectural gradient |
| 2 | **Orbital Glass** | Contextual overlays, command palette, sticky Passport context bar | Native `backdrop-filter: blur(12px)` over semi-opaque surface tokens + subtle `1px` specular border | Never on dense tables; fallback to solid `Deep Space` / `White` if blur unsupported |
| 3 | **Flashlight Spotlight** | Primary feature cards on onboarding & Asset Orbit Explorer nodes | Lightweight pointer-position CSS custom properties (`--mx`, `--my`) updating a restrained radial border/surface sheen | Only active on `@media (hover: hover) and (pointer: fine)`; disabled on reduced motion & touch |
| 4 | **Orbital Ripple** | Meaningful success feedback (asset registered, work order completed, transfer confirmed) | Single expanding CSS border/ring pulse (`@keyframes`, 420 ms, `opacity: 0.45 → 0`) around the check icon or confirmation anchor | Fires once per real backend success response; skipped under `prefers-reduced-motion` |
| 5 | **Digital Passport Reveal** | Opening an Asset Passport (`$assetId`) | Coordinated `220 ms` cross-fade + subtle `8px` vertical settle (`opacity` + `transform` only) revealing header, readiness badge, and metadata | Content is immediately interactive; reduced-motion switches to instant render |
| 6 | **Silky Scroll** | Below-the-fold sections in Passport timeline, reports, and onboarding | Lightweight `IntersectionObserver` toggle applying `opacity` + `10px` translate reveal (180 ms) once per element | Never hides critical above-the-fold data; if JS/observer inactive or reduced-motion set, content stays `opacity: 1` |
| 7 | **Asset Orbit Explorer** | Digital Asset Passport interactive view | Accessible lightweight **SVG orbital diagram** with central asset identity node linked to 6 orbiting domain nodes: **Identity, Maintenance, Compliance, History, Costs, Readiness** | Keyboard-tabbable `<button>`/`<a>` nodes with `aria-label`, focus ring, and exact live count/status; includes a synchronized list/tab fallback view |

---

## Module & Surface Guidance

1. **Login & Authentication:** Split layout on desktop (calm **Silk Flow** brand panel with positioning line *"Every asset has a story. Every decision has evidence."* on the left; crisp solid auth form card on the right). Full-width centered card on mobile. Preserves existing FastAPI auth flows, clear error feedback, and keyboard tab order.
2. **Application Navigation & Shell:** Fixed `240px` collapsible sidebar grouping modules logically (`Overview`, `Assets`, `Lifecycle` → Maintenance/Compliance, `Intelligence` → Readiness/Costs/Action Centre, `Reports & Audit`, `Organization`). Clear role indicator and org switcher in top bar.
3. **Operational Dashboard:** Purposeful **Operate** layout—no decorative wall of identical cards. Top summary strip with real backend KPIs (Total Assets, Ready / Attention / Not Ready counts, Open Maintenance, Overdue Actions). Below: two-column asymmetric layout pairing prioritized **Action Centre Queue** (left) with **Readiness Breakdown & Recent Lifecycle Activity** (right). Real data only; honest zero-states before records exist.
4. **Asset Registry:** High-efficiency `@tanstack/react-table` with search, multi-facet filters (Status, Readiness, Category, Location), saved density toggle, column sorting, pagination, and quick-view row actions. Primary button: `Register Asset`. Clear `IBM Plex Mono` `asset_tag` linking to the Digital Asset Passport.
5. **Digital Asset Passport (`/assets/$assetId`):** Flagship surface with **Digital Passport Reveal**. Header band displays asset name (`Manrope`), immutable `asset_tag` (`IBM Plex Mono`), lifecycle state pill, and clickable readiness status pill. Sub-navigation switches seamlessly between **Overview / Asset Orbit Explorer**, **Specs & Warranty**, **Maintenance**, **Compliance Docs**, **Lifecycle Timeline**, **Costs**, and **Readiness Evidence**.
6. **Maintenance & Inspections:** Clean queue + filterable schedule (`scheduled`, `in_progress`, `completed`, `cancelled`). Preventive vs. corrective vs. inspection clearly tagged. Slide-over drawer for logging completion, cost, and notes; completing maintenance triggers **Orbital Ripple** confirmation and refreshes asset status.
7. **Compliance & Documents:** Tracks required compliance items and expiry windows (`expires_at`). Document rows display title, `doc_type`, `mime_type`, file size (`IBM Plex Mono`), expiry countdown badge, and authorized download/preview action backed by private Supabase Storage signed URLs. Clearly flags missing or expired required documents.
8. **Lifecycle Timeline:** Chronological vertical spine connecting acquisition, transfers (`from_location` → `to_location`), maintenance completions, document uploads, readiness changes, and retirement. Filterable by event type; each node links directly to its audit/source record.
9. **Readiness Intelligence:** Transparent, rule-based explainability view. Every asset readiness verdict (`Ready`, `Attention`, `Not Ready`) lists individual evaluated checks (`{ rule, passed, evidence, detail }`). Users see *why* an asset scored the way it did, with zero opaque black-box scores.
10. **Cost Intelligence:** Clean acquisition vs. maintenance aggregation showing `total_maintenance_cost`, `total_cost_of_ownership`, and **Repair vs. Replace** comparison indicators (highlighting when maintenance crosses configured cost/lifespan thresholds). Uses `IBM Plex Mono` right-aligned figures and restrained semantic thresholds.
11. **Action Centre:** Unified operational triage queue ordered by urgency: overdue maintenance/inspections first, then expired/missing compliance docs, then upcoming `threshold_days` warnings. Each item presents one direct action (`Log Maintenance`, `Upload Certificate`, `Inspect Passport`).
12. **Reports & Analytics:** Real-data KPIs, honest empty states when insufficient history exists, clean SVG charts using accessible semantic + accent colors with tabular data tables alongside every chart, plus CSV/PDF-ready export triggers and immutable Audit History viewer.
13. **Organization Settings:** Scoped to Organization Admins (read-only notice for other roles). Tabs for Organization Profile, Members & 5-Role RBAC assignments, Readiness Rule Thresholds (`threshold_days`, active toggles), and Audit Log overview.
14. **Tables, Forms, Dialogs & Notifications:** Strictly follow the Component rules above—unified control height (`36px`), consistent label placement, inline validation, portal-based overlays, and concise actionable toasts.
15. **Loading, Empty, Error & Success States:**
    - **Loading:** Geometry-matched skeleton rows/cards with gentle shimmer (static under reduced motion)—never centered full-page spinners inside content areas.
    - **Empty:** Teaches the next real step (e.g., *"No assets registered yet — Register your first asset to generate its Digital Asset Passport and begin tracking readiness."*) with a single primary CTA when permitted by role.
    - **Error:** Clear cause + actionable recovery (`Retry`, `Contact Admin`) with error reference; never leak stack traces or raw SQL errors.
    - **Success:** Concise confirmation toast + optional subtle **Orbital Ripple** tied to confirmed backend mutations.
16. **Mobile & Tablet Experiences:** Field-ready touch targets (`≥44px` on touch breakpoints), slide-over navigation drawer, horizontal scroll fallback or stacked card view for Asset Registry tables, camera/file-picker friendly document upload trigger, and single-column Passport metadata stacking cleanly.

---

## Engineering & Accessibility Constraints

- **Stack preservation:** Implement strictly within existing React 19, TypeScript, Vite, Tailwind CSS v4 (`@theme inline` in `frontend/src/index.css`), Radix UI primitives, `lucide-react`, TanStack Router/Query/Table, `sonner`, and `class-variance-authority`.
- **Zero unapproved dependencies:** Prioritize native CSS, React, Tailwind utilities, and lightweight inline SVG. Do **not** add animation libraries (e.g., Framer Motion, GSAP), WebGL/Three.js, or external UI component kits without demonstrated need and explicit approval.
- **WCAG 2.2 AA target:** Minimum `4.5:1` contrast for normal text, `3:1` for large text, icons, and focus indicators; visible `:focus-visible` rings everywhere; semantic HTML landmarks; full keyboard operation including **Asset Orbit Explorer**; `aria-live` polite announcements for async updates and toasts.
- **Reduced motion & fallbacks:** Wrap all non-essential animations inside `@media (prefers-reduced-motion: no-preference)`. Provide static visual fallbacks for Silk Flow, blur fallbacks for Orbital Glass, and a structured tab/list view alongside the Asset Orbit Explorer SVG.
- **Non-blocking workflows:** Animations never gate clicks, delay route content, or hide data behind scroll observers if observers fail.
- **Real data integrity:** Never render placeholder metrics, fabricated sparklines, or mock operational scores in application screens. Always show explicit empty states until real backend records exist.
- **Tailwind v4 Mapping Strategy:** Map Orbital Intelligence variables directly into `:root` (light theme) and `.dark` (dark theme) inside `frontend/src/index.css`, extending the existing `@theme inline` block rather than replacing utility contracts or breaking shadcn/Radix conventions.

---

## Do's and Don'ts

### Do:
- **Do** use `Manrope` for headings and brand expression, `Inter` for operational UI, and `IBM Plex Mono` (`tabular-nums`) for all asset tags, costs, scores, and timestamps.
- **Do** maintain strict contrast parity in both **Midnight Telemetry** (`#090E1A` / `#141C2E` / `#F1F5F9`) and **Porcelain Daylight** (`#F5F7FB` / `#FFFFFF` / `#172033`).
- **Do** pair every semantic status color (`Ready`, `Attention`, `Not Ready`, `Info`) with a text label and distinct icon/shape.
- **Do** trace every readiness badge and warning directly to supporting backend records and deterministic rules.
- **Do** provide keyboard-accessible list/tab navigation alongside the **Asset Orbit Explorer** SVG visualization.
- **Do** keep routine transitions snappy (`150–250 ms`) and guard decorative motion with `prefers-reduced-motion`.
- **Do** use skeleton loaders matching content geometry and instructive empty states with role-appropriate actions.

### Don't:
- **Don't** reuse brand accents (`Iris`/`Indigo` or `Aurora`/`Deep Teal`) as semantic status colors for errors, warnings, or readiness verdicts.
- **Don't** apply **Orbital Glass** blur across dense tables, forms, or reading surfaces—reserve it for overlays and contextual navigation.
- **Don't** use **Silk Flow** backgrounds inside core operational dashboards, registries, or tables.
- **Don't** introduce generic AI-dashboard clichés (glowing neon borders, rainbow gradients, identical card walls, fabricated telemetry charts).
- **Don't** install animation libraries, WebGL packages, or external UI frameworks without explicit approval.
- **Don't** gate core workflows behind animations, transitions, or optional generative AI features.
- **Don't** rely exclusively on frontend role checks—always pair UI affordances with backend RBAC enforcement.

---

## Implementation Sequence

Aligned with [`ARCHITECTURE.md`](ARCHITECTURE.md) §9:

1. **Shared design tokens and reusable components:** Load `Manrope`, `Inter`, and `IBM Plex Mono`; apply Orbital Intelligence CSS custom properties to `frontend/src/index.css`; standardize buttons, inputs, cards, badges, tables, dialogs, skeletons, and empty/error states.
2. **Authentication experience and application shell:** Refine login/auth screens (with CSS-only **Silk Flow** fallback) and responsive sidebar/header shell preserving existing auth flows.
3. **Organization management and RBAC:** Organization switcher, membership management, 5-role RBAC UI aligned with backend `OrgContext`, and negative cross-tenant authorization tests against the isolated PostgreSQL test database.
4. **Asset Registry and Digital Asset Passport:** Asset CRUD table, Digital Asset Passport route (`/assets/$assetId`), **Digital Passport Reveal**, and accessible SVG **Asset Orbit Explorer**.
5. **Remaining modules following `ARCHITECTURE.md`:** Maintenance & Inspections, Compliance & Private Storage Documents, Readiness Intelligence & Action Centre, Lifecycle Cost Intelligence, Reports & Audit History, and optional advisory AI summaries.


---

## Addendum — Titanium Holographic Edition (Final Visual Identity)

**Creative Direction:** Midnight Navy × Titanium Teal × Liquid Titanium × Holographic Illumination.  
**Visual Regression Baseline:** `14db4a3` / `2ee7553`.

| Material Token | Hex | Purpose |
| --- | --- | --- |
| Midnight Navy | `#0B1424` | Primary dark application foundation |
| Luminous Titanium Teal | `#20C7B5` | Dominant luminous teal credential surface (`linear-gradient(145deg, #32D5C1 0%, #20C7B5 48%, #13A99F 100%)`) |
| Illuminated Teal | `#32D5C1` | Bright luminous teal highlight |
| Deep Saturated Teal | `#13A99F` | Lower saturated teal stop |
| Deep Petrol | `#124B50` | Shaded teal surfaces, active nav depth, light primary action |
| Holographic Teal | `#59BDB5` | Luminous details, active outlines, reflective highlights |
| Brushed Titanium | `#B9C7D1` | Cool metallic reflections |
| Soft Platinum | `#E6EEF2` | Narrow specular highlights and light surfaces |
| Graphite | `#172638` | Structural dark surfaces |
| Polished Steel | `#788C99` | Metallic midtones |

- **Display Typography:** **Space Grotesk** (variable `400–700`, locally bundled OFL WOFF2) for display headings, login heading (`36–40px`), tagline (`30–34px`), and page headings (`-0.025em` to `-0.03em` tracking). **Inter** remains for body/controls/nav; **IBM Plex Mono** remains for asset IDs and technical metadata.

- **Material Distribution (Dark):** ~65% navy/graphite/neutral, ~30% teal/teal-tinted surfaces, ~5% liquid-metal reflective detailing.
- **Liquid Titanium System:** Multi-stop metallic CSS/SVG gradients (`--ao-liquid-titanium`, `--ao-liquid-edge`) applied selectively to sculptural orbital rings, `.ao-passport` top edge, `.ao-titanium-edge` flagship panels (e.g., `OrbitBriefPanel`), and `.ao-topbar` hairline. Never applied across readable text or QR code modules/quiet zones.
- **Holographic Preservation:** Coexists with liquid titanium; represents intelligence, selection, and digital state without overriding independent semantic status colors (`ready` green, `attention` amber, `critical` coral, `neutral` slate).
- **Light Theme Parity:** Porcelain daylight surfaces retained with Deep Petrol (`#124B50`) primary actions and Brushed Titanium edges for crisp contrast.
- **Motion & Accessibility:** Existing continuous independent orbital cycles (`16s`/`22s`/`28s`) and interactive 2.5D layered anatomy (`Anatomy` tab) preserved with pause toggle, `visibilitychange` suspend, and `prefers-reduced-motion` support.
