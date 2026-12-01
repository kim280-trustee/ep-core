# E&P Learning UI Standard

## Purpose

This document defines the shared visual and interaction standard for E&P Learning. It applies to the teacher, student, parent, and school-administration portals.

## Visual foundation

- Use a calm, light workspace background with white content surfaces.
- Use slate/navy for primary text and navigation, blue for primary actions and focus, and restrained semantic colours for status.
- Use consistent spacing, rounded corners, subtle borders, and low-contrast shadows.
- Keep headings, supporting descriptions, labels, and metadata visually distinct.
- Keep page content readable and avoid full-width text blocks on large displays.

## Page structure

1. Page header: eyebrow/context, one clear page title, short description, and related actions.
2. Main content: grouped into panels with clear section headings.
3. Data and actions: tables, filters, forms, cards, and status labels use consistent shared patterns.
4. Responsive behaviour: controls wrap or stack on narrow screens; no horizontal overflow for ordinary page content.

## Shared components

Import from `@/features/learning-shared/components/ui`:

- `LearningPageHeader` for page title, context, description, and actions.
- `LearningPanel` for grouped content with an optional header and description.
- `LearningField` for a consistent label, control, and optional hint.
- `LearningStatCard` for dashboard metrics.
- `LearningStatusBadge` for neutral and semantic status indicators.

The components are presentation-only. They must not own application state, permissions, data fetching, validation, or persistence.

## Form and accessibility rules

- Use visible labels for every form control; placeholder text is not a label.
- Keep controls at least 44px high where practical.
- Preserve native keyboard interaction and visible focus indicators.
- Use semantic headings in order and meaningful button labels.
- Do not communicate status by colour alone.
- Respect reduced-motion preferences.

## Implementation boundaries

- Reuse existing business logic, services, repositories, route guards, permissions, and database policies.
- Do not change learning workflows or data contracts as part of visual standardization.
- Do not redesign frozen EP Core infrastructure or the parked Smart POS.
- Prefer incremental adoption of shared components over broad mechanical rewrites of feature pages.
