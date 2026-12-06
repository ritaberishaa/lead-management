# Leadline (frontend)

Angular 21 app for the Lead Management system: dashboard, leads list, lead details/edit and advisor performance. The [root README](../README.md) covers the whole project.

## Run

```bash
npm ci
npm start            # API mode: http://localhost:4200, /api is proxied to http://localhost:5080
npm run start:mock   # mock mode: in-browser data, no backend needed
```

## Test and build

```bash
npm test             # Vitest, single run (161 tests)
npm run test:watch
npm run e2e          # Playwright end-to-end tests against the real API and mock mode (35 tests)
npm run e2e:report   # opens the report of the last end-to-end run
npm run build        # production build in dist/ (API mode)
npm run build:mock   # production build with mock data
```

## Structure

```
src/app/
├── core/
│   ├── business/       lead-rules.ts: normalization, duplicates, overdue, priority, status transitions, conversion, statistics
│   │                   lead-validation.ts: the backend's validation rules, shared by the form and mock mode
│   ├── data/           LeadManagementApi (abstract) with HTTP and mock implementations, ApiError,
│   │                   URL <-> query mapping, CLOCK token, load-state helper
│   ├── models/         Lead, Advisor, dashboard types and label maps
│   └── notifications/  toast service
├── shared/             UI components (badges, pagination, empty/error states, ...) and formatting helpers
├── layout/             app shell: sidebar, mobile top bar and tab bar
└── features/
    ├── dashboard/      KPIs, status distribution, conversion, needs attention, advisor summary
    ├── leads/          list (search, filters, sorting, paging in the URL) and details/edit (reactive form)
    └── advisors/       advisor performance
```

End-to-end tests are in `e2e/`: `api/` runs against the real API (seed data, journeys, accessibility), and `mock/` runs against mock mode. `npm run e2e` starts the API and both app modes itself, on ports that differ from the development ones. The first run needs a browser: `npx playwright install chromium`.

Mock mode starts with the same 3 advisors and 25 leads as a fresh API database: the 5 original assignment leads plus 20 demo leads for paging and edge cases. Reloading restores this dataset.

## Conventions

- Standalone components with `OnPush` change detection, zoneless, strict TypeScript, and the modern control flow (`@if`, `@for`, `@switch`).
- Signals hold component state; RxJS handles async work (debounced search, `switchMap` cancellation).
- Components only talk to `LeadManagementApi`, so they work the same in API and mock mode.
- Styling: Tailwind CSS v4 utilities, with design tokens and a few component classes in `src/styles.css`.
