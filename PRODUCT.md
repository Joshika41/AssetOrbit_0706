# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Asset Managers and Operations Managers responsible for managing physical assets throughout their lifecycle across educational institutions, manufacturing, healthcare, IT infrastructure, and facilities management.
- **Secondary users:** Organization Administrators, Maintenance Technicians, Department Managers, and Auditors.
- **Core jobs:** Register and track assets, manage maintenance and inspections, monitor compliance, assess operational readiness, evaluate lifecycle costs, and take informed actions through a unified platform.

## Product Purpose

AssetOrbit is a unified digital asset lifecycle and operational intelligence platform that enables organizations to understand, manage, and optimize their physical assets throughout their entire lifecycle—from acquisition and deployment to maintenance and retirement.

The platform is built around three interconnected pillars:
1. **Digital Asset Passport:** A permanent digital identity with complete, traceable asset history.
2. **Asset Intelligence & Readiness:** Explainable, rule-based readiness assessments, compliance monitoring, risk identification, and actionable recommendations.
3. **Unified Asset Lifecycle:** Integrated maintenance, inspections, documentation, warranties, transfers, lifecycle costs, and retirement management.

## Positioning

- **Core positioning:** The intelligence layer for your organization's physical assets.
- **Brand promise:** Every asset has a story. Every decision has evidence.
- **Differentiator:** Transforms fragmented asset records into explainable, evidence-backed operational intelligence—improving accountability, asset reliability, resource utilization, and decision-making without relying on opaque AI dependencies for core functionality.

## Operating Context

- Multi-sector physical asset operations (educational institutions, manufacturing, healthcare, IT infrastructure, facilities management).
- Workflows span desktop, tablet, and mobile devices across office, operations, and field environments.
- Requires light and dark themes, keyboard navigation, and clear loading, empty, error, success, and confirmation states.

## Capabilities and Constraints

- **Technology stack:** Preserve the existing React, TypeScript, FastAPI, SQLModel, and Supabase PostgreSQL stack in a modular monolith architecture (KISS principle).
- **Security & isolation:** Preserve authentication, role-based authorization, organization-level data isolation, and secure data handling.
- **Data integrity:** Use real application data rather than fabricated metrics or misleading visualizations; keep readiness assessments, risk indicators, and recommendations explainable and traceable to supporting records.
- **AI boundary:** Keep generative AI optional and advisory rather than a dependency for core functionality.
- **Non-regression:** UI improvements must not introduce regressions in existing workflows, API contracts, or business logic.
- **Visual identity:** Finalized as **Orbital Intelligence** (see [`DESIGN.md`](DESIGN.md))—dual-theme **Midnight Telemetry** (dark) and **Porcelain Daylight** (light) with `Manrope`, `Inter`, and `IBM Plex Mono` typography.

## Brand Commitments

- **Name:** AssetOrbit
- **Brand promise:** Every asset has a story. Every decision has evidence.
- **Tone & qualities:** Intelligence, reliability, precision, transparency, and operational confidence.
- **Experience standard:** Premium, modern enterprise SaaS—avoiding generic AI-generated aesthetics, excessive gradients, decorative clutter, unnecessary animations, and repetitive card-based layouts.

## Evidence on Hand

- Existing FastAPI + React + SQLModel + Supabase PostgreSQL foundation running locally.
- No customer testimonials, case studies, or production asset datasets are present in the repository yet (do not fabricate).

## Product Principles

1. **Evidence over guesswork:** Every readiness assessment, risk indicator, and recommendation must be explainable and traceable to supporting records.
2. **Unified lifecycle continuity:** Preserve the three core pillars—Digital Asset Passport, Asset Intelligence & Readiness, and Unified Asset Lifecycle—with consistent terminology across all modules.
3. **Operational clarity:** Prioritize clear information hierarchy, efficient workflows, progressive disclosure, and real data over decorative clutter.
4. **Accessible by default:** Design for WCAG 2.2 AA, keyboard navigation, light/dark themes, reduced-motion preferences, and never communicate critical information through color alone.
5. **Engineering simplicity:** Follow KISS, reuse existing components and infrastructure, and protect API contracts and security boundaries.

## Accessibility & Inclusion

- Target **WCAG 2.2 AA** accessibility standards.
- Support light and dark themes with appropriate contrast, readable typography, and visible focus indicators.
- Support keyboard navigation, accessible forms, meaningful labels, and `prefers-reduced-motion`.
- Never communicate critical information through color alone.
- Provide responsive layouts across desktop, tablet, and mobile devices.
