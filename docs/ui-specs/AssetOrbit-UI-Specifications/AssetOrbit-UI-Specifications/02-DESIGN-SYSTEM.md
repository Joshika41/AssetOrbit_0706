# AssetOrbit art direction and component system

## DS-01 — Identity
Creative brief: **Industrial precision + evidence intelligence + restrained cinematic depth.** Reference the existing AssetOrbit orbital emblem, locally bundled industrial images and clean enterprise interaction conventions; not a clone of any proprietary product. Visual focal points: authentic equipment images, meaningful metrics, operational exceptions and evidence. On any route, the most important action/result should be immediately recognizable. Avoid endless identical grids, neon spaceship UI, decorative orbital lifecycle wheels, noisy gradient glows, giant marketing hero, meaningless badges, generic dashboard placeholders, over-rounded controls, gratuitous decorative text.

## DS-02 — Exact tokens (map to current CSS variables/Tailwind semantic classes)
Do not create separate token names per route. Extend existing tokens, verify computed colors in browser, prefer semantic variables.

| Token | Dark | Light |
| --- | --- | --- |
| app/background | #080E1C | #F4F7FC |
| sidebar | #0B1425 | #0B1425 (brand navy remains intentional) |
| sidebar text/muted | #E8EEF8 / #A4B3C9 | same |
| surface | #111C30 | #FFFFFF |
| surface alternate | #172B43 | #EDF2F9 |
| raised surface | #1C2C45 | #FFFFFF |
| border | #263650 | #D9E2EF |
| text/foreground | #F1F5F9 | #152238 |
| muted text | #94A3B8 | #52637A |
| primary accent | #818CF8 | #5149D8 |
| text for primary button | #080E1C (on light violet) | #FFFFFF |
| interactive accent | #2DD4BF | #0F766E |
| focus ring | #A5B4FC | #5149D8 |
| success foreground | #6EE7A0 | #166534 |
| success surface | #102D24 | #ECFDF3 |
| warning foreground | #FBBF24 | #92400E |
| warning surface | #302411 | #FFFBEB |
| danger foreground | #FCA5A5 | #B91C1C |
| danger surface | #381D25 | #FEF2F2 |
| info foreground | #93C5FD | #1D4ED8 |
| info surface | #172C49 | #EFF6FF |
| muted state foreground | #CBD5E1 | #475569 |
| muted state surface | #253349 | #E2E8F0 |

Chart semantic palette: ready/valid/active chart green #36C98B (dark) / #16834D (light); warning amber #F6BA38 / #B77909; blocker/expired coral #F87171 / #C24141; insufficient evidence slate #94A3B8 / #64748B; draft/info violet #818CF8 / #6558D3; retired neutral #64748B / #94A3B8. Distinguish compliance missing vs expired by text/pattern or adjacent grouping, not identical unexplained swatch. Reuse one state-to-color mapping without conflating status meaning. Chart text must be readable, including tooltip/legend/axis; non-color cues. Adjust exact shades only when contrast requires; document reason. Test actual text background combinations (WCAG AA target 4.5:1 normal text, 3:1 large text and essential controls).

## DS-03 — Typography and spacing
Use existing local fonts: Manrope for H1/H2/display, Inter for body/controls, IBM Plex Mono for asset IDs and technical values only. Read current @font-face setup before changes; no external font CDN. H1 32px/1.16 desktop (36px max for hero, 26px mobile), 700–800; H2 20px/1.35 650–700; H3 16px/1.4 600–650; body 14px/1.5 desktop and mobile; caption 12px/1.45; button 13–14px/1.4 600; metric 32px/1.15 desktop, 28px mobile, tabular numerals; IDs 12px mono. Respect loaded font weights; don't force unsupported weight. Avoid all-caps headers except compact navigation groups; no sub-11px content. Headings sentence case, tracking -0.02em for large headings, avoid cramped long names.

Spacing scale 4/8/12/16/20/24/32/40/48. Page padding 24–32 desktop, 20 tablet, 16 mobile. Card gap 16, section gap 24, dense row 56–64, admin row 48–56, touch target at least 44px where practicable. Page title margin 4–8; card headings to content 12–16; body line lengths ~45–80 characters. Radius 8 controls, 12 panels, 14–16 hero/large image, pill only true chips/badges. Border 1px, avoid borders around every nested row. Elevation dark subtle shadow and surface contrast; light soft shadow (e.g. 0 8px 24px rgba(21,34,56,.06)). Focus outline 2px + offset. No text glow.

## DS-04 — Layout
12-column desktop grid with 16px gaps, minmax(0,1fr) to avoid overflow. At >=1280 full shell and composition; 1024–1279 8-column content / flexible two-column; 768–1023 2-column or stacked panels; <768 use mobile nav drawer, one-column content, compact tabs & filter sheets. Test 390px mobile and 1280px laptop; avoid fixed 1440px canvas. Table can scroll in its own region, but document must not overflow; sticky action columns only if readable. Use max content width about 1600px and left align, not tiny central cards on 1920px. Avoid fixed viewport heights except mobile drawer; let content flow. No forced "all charts above fold" at expense of clarity.

## DS-05 — Reusable component contracts
Reuse/refactor current `components/Common`, `components/Orbital/Intelligence`, `StatusBadge`, `StateFeedback`, `DataTable`, `ui` rather than duplicate.

| Primitive | Required visual composition / API intent |
| --- | --- |
| PageHeader | breadcrumb in global shell (don't duplicate); title + brief useful context + primary action; optional meaningful image; wrap actions on mobile |
| MetricCard | 40px icon tile, label, 28–32px value, one meaningful qualifier, optional interactive navigation + aria label; no trend if unavailable; loading/error independent |
| ChartPanel | heading, optional scoped control, meaningful graph 200–280px typical height, legend/accessible values, custom tooltip, empty state, link; responsive width, no giant unused padding |
| StatusBadge | icon plus readable label, semantic fill, aria text, separate maps for state/criticality |
| FilterBar | search, relevant selects, applied-chip summary only when active, clear/reset, result count; mobile filter sheet; 44px targets |
| EvidenceRow | record name + source type, date/status, reference/asset ID, accessible next action; no fake avatar |
| ActionRow | severity icon, asset, concise title, due date if recorded, next action, clear link; status and priority independent |
| AssetVisual | authorized image or locally sourced representative image, 4:3 or 16:10, consistent crop, fallback icon if no illustration; informative alt, never fake OEM photo |
| Timeline | event icon/date + title/details/actor only if available; chronological grouping; accessible list, not decorative orbit |
| DataTable | semantic table, consistent density, sticky headings when useful, pagination, sort, visible active filters, empty/errors; responsive scroll region |
| DetailDrawer/Modal | single contextual task; focus trap, Escape, accessible label; preserve real route for linking; forms require confirmation only when destructive |
| LoadingPanel | skeleton approximates final layout, status accessible, background stale data separate from initial load; bounded retry |
| Empty/Error | distinguish no data vs no matches vs unauthorized vs unavailable; real primary action and retry, no fake counts |

Each page spec defines its own arrangement; do not put every element inside identical cards. Reuse composed components, not 20 abstractions for one variant.

## DS-06 — Imagery & assets
Existing assets from last snapshot: `frontend/src/assets/industrial-overview.webp`, `equipment-categories.webp`, `orbital-login-artwork.webp`, local fonts. Use actual local paths verified on repo. Equipment category montage can be cropped as labelled category illustration; do not repeat one microscope picture for every distinct lab machine and imply identity. Prefer distinct category/type images when licensed/original and available. If Antigravity has an actual image-generation capability, generate original representative imagery per equipment archetype with consistent camera, slate/steel studio, realistic proportions; optimize and place local assets with source/license inventory. If unavailable, reuse appropriate existing image or icon; don't invent source, scrape arbitrary images, or download unlicensed OEM models. No client API keys for image generation. Hero image 1200–1600px wide, WebP/AVIF goal <250KB; thumbnails ~400–640px, goal <100KB; lazy-load below fold and reserve width/height. Never expose actual private equipment photos via public bucket or use them as public hero.

## DS-07 — Motion
Use existing Motion / CSS transforms; no extra animation library by default.

| Interaction | Duration | Motion |
| --- | --- | --- |
| Pointer/focus/button feedback | 120–180ms | border/color; optional 2px card lift for actual links |
| Sidebar expand/collapse | 180–220ms | width/opacity; no jump on reload |
| Page reveal | 180–240ms | opacity + translateY 6–8px; no loading delay |
| Tab/sheet/drawer | 220–350ms | short directional motion, maintain focus |
| Chart entry | 250–450ms | count/segment once when real data arrives; no infinite looping |
| Assemble/explode | 300–650ms | synchronized part displacement; interruptible, reversible |
| Brand formation | 1.2–2s | separation + assembly + rotation/lighting; never gate sign in; Replay/Skip |

Use ease-out [0.22,1,0.36,1] for entry, ease-in-out for reversible, no excessive bounce. Reduced-motion: immediate or simple opacity; disable animated counters, CSS scroll motion, brand sequence and expensive 3D auto-spin. GPU-friendly transforms/opacity; no full-screen continuous blur or scroll hijacking. Idle rendering stops. Do not animate every table row on every data refetch.

## DS-08 — Information copy & accessibility
Use plain terms: "Readiness blockers" not "critical blockers" unless backend severity truly critical. "Generate OrbitBrief" not "Ask AI anything". Display name/state/source/date not filler taglines or decorative numbering. Use buttons for actions, links for routes, accessible names for icon-only buttons, keyboard operability (Tab/Enter/Space/Escape), focus return after modal and visible active state; use captions on charts instead of relying on hover. Respect zoom 200%, mobile touch, screen reader status updates, reduced motion. Never expose raw stack traces. Do not make decorative artwork interactive. Form label persists when filled, clear error next to field, disable while submitting, toast for confirmed success only.
