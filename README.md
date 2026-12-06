# Leadline: Lead Management System

A full-stack application for managing sales leads: an **ASP.NET Core (.NET 10) REST API** with EF Core and SQLite, and an **Angular 21** web app. It searches, filters, sorts and pages leads, creates and edits them with validation, flags possible duplicates and overdue follow-ups, calculates lead priority, and reports dashboard statistics and advisor performance.

It covers two assignments:

- **Lead Management API** (.NET backend): all seven endpoints, the business rules in testable code, filtering, sorting and paging in SQL, ProblemDetails errors, OpenAPI, migrations and seed data.
- **Lead Management Dashboard** (Angular): dashboard, leads list, a lead dialog for viewing, editing and creating leads, and advisor performance, with a service layer that works against the real API **or** against in-browser mock data (no backend needed).

![Dashboard](docs/screenshots/dashboard.png)

## Contents

- [Quick start](#quick-start)
- [Technology stack](#technology-stack)
- [Prerequisites](#prerequisites)
- [Backend setup](#backend-setup)
- [Database and migrations](#database-and-migrations)
- [Frontend setup](#frontend-setup)
- [API mode and mock mode](#api-mode-and-mock-mode)
- [Running the tests](#running-the-tests)
- [Project architecture](#project-architecture)
- [Technical decisions](#technical-decisions)
- [API documentation](#api-documentation)
- [Business logic: where each rule lives](#business-logic-where-each-rule-lives)
- [Duplicate detection at 100,000 leads](#duplicate-detection-at-100000-leads)
- [Database indexing strategy](#database-indexing-strategy)
- [Error handling](#error-handling)
- [Screenshots](#screenshots)
- [Known limitations and future improvements](#known-limitations-and-future-improvements)

## Quick start

Two terminals, from the repository root:

```bash
# Terminal 1: API on http://localhost:5080 (creates and seeds the SQLite database on first run)
cd backend
dotnet run --project LeadManagement.Api

# Terminal 2: web app on http://localhost:4200 (proxies /api to the API)
cd frontend
npm ci
npm start
```

Open http://localhost:4200. Swagger UI is at http://localhost:5080/swagger.

To try only the frontend, with no backend: `cd frontend && npm ci && npm run start:mock`.

## Technology stack

| Area | Choice |
| --- | --- |
| API | .NET 10 (LTS), ASP.NET Core Web API with controllers, C# with nullable reference types |
| Data access | Entity Framework Core 10, SQLite, code-first migrations |
| Validation | FluentValidation, returning RFC 9457 ProblemDetails |
| API docs | Built-in OpenAPI document (`Microsoft.AspNetCore.OpenApi`) shown in Swagger UI, plus a `.http` file |
| Backend tests | xUnit, `WebApplicationFactory` integration tests, `FakeTimeProvider` |
| Frontend | Angular 21: standalone components, zoneless change detection, Signals, RxJS, Reactive Forms, Router |
| Styling | Tailwind CSS v4 with a small set of design tokens (no component library), Lucide icons, Inter font |
| Frontend tests | Vitest (Angular's unit-test builder) with jsdom |
| End-to-end tests | Playwright (Chromium) against the real API, with axe-core accessibility scans |

## Prerequisites

- **.NET 10 SDK** (10.0.100 or later). Check with `dotnet --version`.
- **Node.js 20.19+, 22.12+ or 24+** with npm. Developed with Node 22.15 and npm 10.9.
- Optional: the `sqlite3` command-line tool to inspect the database or run the 100k-lead benchmark.

No database server, Docker or secrets are needed. The SQLite database file is created automatically.

## Backend setup

```bash
cd backend
dotnet restore
dotnet run --project LeadManagement.Api
```

- The API listens on **http://localhost:5080**. `/` redirects to Swagger UI at `/swagger`.
- The first start applies the EF Core migrations and seeds the 3 advisors and 5 leads from the assignment, plus 20 demo leads: **25 leads in total**. The database file is `leadmanagement.db` in the folder the API is started from (normally `backend/LeadManagement.Api`).
- `GET /health` reports whether the database is reachable.
- Configuration is in `appsettings.json`: the connection string (`ConnectionStrings:LeadManagement`) and the allowed CORS origin for the Angular dev server (`Cors:AllowedOrigins`).

To start again from the seed data, stop the API, delete `backend/LeadManagement.Api/leadmanagement.db`, and start it again.

The original rows (IDs 1–5) are unchanged. Demo rows (IDs 6–25) cover every status and source, assigned and unassigned leads, values at the priority boundaries (0, 999.99, 1,000, 4,999.99 and 5,000), and past, future or missing follow-ups. With the default page size of 20, they fill two pages. Mock mode starts with the same 25 rows.

Seeding runs only on the first start of an empty database; restarting never duplicates rows or overwrites edits. To run only the five assignment leads in a separate fresh database:

```bash
Seed__IncludeDemoLeads=false ConnectionStrings__LeadManagement="Data Source=assignment-only.db" dotnet run --project backend/LeadManagement.Api
```

## Database and migrations

The API applies pending migrations and seeds the database on startup (`DatabaseInitializer`), so no manual step is needed. To manage migrations yourself, use the `dotnet-ef` tool (pinned as a local tool in `backend/dotnet-tools.json`):

```bash
cd backend
dotnet tool restore

# Apply migrations without starting the API (creates the schema; seed data is added when the API starts)
dotnet ef database update --project LeadManagement.Infrastructure --startup-project LeadManagement.Api

# After changing the model: add a migration
dotnet ef migrations add <Name> --project LeadManagement.Infrastructure --startup-project LeadManagement.Api --output-dir Persistence/Migrations
```

The migrations live in `LeadManagement.Infrastructure/Persistence/Migrations`. Seeding only runs when the `Advisors` table is empty, so restarting the API never duplicates data.

The second migration adds the `NormalizedFullName` and `Version` columns and the CHECK constraints. SQLite cannot add a CHECK constraint to an existing table, so the migration rebuilds the `Leads` table. A database created before it is upgraded on the next start. The migration fills `NormalizedFullName` with SQLite's `lower()`, which only lowercases A-Z, so a one-time step right after it recomputes the column for existing rows with .NET's Unicode rules.

## Frontend setup

```bash
cd frontend
npm ci          # installs the exact versions from package-lock.json
npm start       # http://localhost:4200, API mode
```

The dev server proxies every `/api` request to `http://localhost:5080` (`proxy.conf.json`), so the browser talks to one origin and no CORS setup is needed during development.

Other scripts: `npm run build` (production build into `dist/`), `npm run start:mock`, `npm run build:mock`, `npm test`, `npm run test:watch`, `npm run e2e`, `npm run e2e:report`.

> The `package-lock.json` was generated with npm 11 because npm 10.9 hits a known peer-dependency resolution bug ("Cannot read properties of null (reading 'edgesOut')") on a fresh install of this dependency set. `npm ci` with the committed lockfile works on npm 10 and 11.

## API mode and mock mode

The app talks to data through one abstract service, `LeadManagementApi`. Two implementations exist:

| Mode | Command | Data source |
| --- | --- | --- |
| API mode (default) | `npm start` | `HttpLeadManagementApi`: calls the .NET API through the proxy |
| Mock mode | `npm run start:mock` | `MockLeadManagementApi`: the assignment dataset in memory, no backend needed |

The mode is chosen at build time: the `mock` configuration in `angular.json` replaces `environment.ts` with `environment.mock.ts`, and `provideLeadManagementApi()` registers the matching implementation. It is combined with `development` for `npm run start:mock` and with `production` for `npm run build:mock`, sharing the same build settings and production budgets as API mode. Components never know which one they use. In mock mode the top bar shows a "Mock data" badge.

Mock mode applies the same business rules (duplicates, priority, overdue, conversion, advisor performance) and the same validation, search, filtering, sorting and paging as the API, including the 400, 404 and 409 errors with the backend's messages, with a 250 ms delay so loading states are visible. Changes are kept in memory, so reloading the page restores the dataset.

## Running the tests

```bash
cd backend && dotnet test     # unit + integration (xUnit)
cd frontend && npm test       # unit + component (Vitest)
cd frontend && npm run e2e    # end-to-end in a real browser (Playwright)
```

**Backend.** Unit tests cover email, phone and name normalization, the duplicate rule (empty values never match), the overdue rule with a `FakeTimeProvider` (including a check that the in-memory rule and the SQL expression agree), priority boundaries, conversion rate rounding, `totalPages`, the entity keeping its normalized columns in sync, and the request validator. Integration tests start the real API with `WebApplicationFactory` on an in-memory SQLite database (running the real migrations) with the clock fixed at 4 December 2026. They check:
- The assignment's expected results: totals, overdue count, 50% conversion, duplicates on leads 1 and 2, priorities, and advisor performance.
- The expanded default dataset: all original fields preserved, two pages, priority and follow-up examples, updated aggregates, and repeat initialization preserving edits without duplicating rows. Original-dataset tests explicitly disable demo leads.
- Every filter and sort order, paging (including a page far past the end), case-insensitive search with letters such as `Ë` and `Ç`, and 400 responses for invalid parameters.
- Create and update: 201 with a `Location` header, duplicate flags updating after a write, a closed lead no longer overdue, the 404 and validation responses, and follow-up dates stored in UTC with full precision. A date without a UTC offset is rejected.
- Overdue boundaries: a follow-up exactly now, and just before or after it, give the same answer in the `isOverdue` flag and in the SQL filter.
- Optimistic concurrency: every update increases the version, and an update based on a stale version returns 409 and changes nothing, including two saves at the same moment.
- Status transitions: Won/Lost cannot return to New (400 on `status`, with all fields and the version preserved); same-status edits and reopening as InProgress remain allowed. A stale version still returns 409 first.
- The database: CHECK constraints reject invalid rows written around the API, and a database created with the first migration is upgraded without losing leads.
- Error handling: an unhandled exception returns a 500 ProblemDetails without exception details, also in Development. Unknown routes (404), a wrong method (405), a body that is not JSON (415) and an unreadable body (400) all return ProblemDetails too.

**Frontend.** Tests cover the business rules against the same expected results, mock-data parity with the API (validation, search and version conflicts), URL ↔ query mapping, ProblemDetails parsing, form validators and mapping, and formatting helpers, including follow-up dates across a daylight-saving change. Component tests on the leads page prove that a slow, older response can never overwrite newer results, that retry works, and that typing in search sends a single debounced request. Component tests on the lead dialog cover the 409 conflict message, closing after a save (back to the list with its filters, keeping the toast), a create that finishes after the user has left, and a failed advisor list. The dropdown component has its own tests: mouse and keyboard choice, disabled options, and Escape closing only its list.

**End-to-end.** `npm run e2e` starts everything it needs: the API on port 5180 with a new SQLite database seeded with the five assignment leads and twenty demo leads, the app in API mode on port 4280, and the app in mock mode on port 4281. The normal development ports are not used, so a running setup is not affected. The tests check:
- The untouched seed data: dashboard, search, filters, sorting, details, deep links, and back/forward navigation.
- Journeys that create and edit their own leads: form and server validation, duplicate flags after create and edit, rejected closed-to-New transitions and reopening as InProgress, a version conflict, paging, an unreachable API with retry, the unsaved-changes prompt, and the phone layout.
- Accessibility: axe-core scans (WCAG A and AA rules, up to WCAG 2.2) of every page on desktop and phone, and a keyboard-only test.
- Mock mode, without a backend.

The first run needs a browser for Playwright: `npx playwright install chromium`.

Each end-to-end run also saves an HTML report in `frontend/playwright-report/`. After the tests finish, run `npm run e2e:report` from `frontend` to open the results. The report is excluded from Git.

## Project architecture

```
lead-management/
├── .editorconfig / .prettierrc         Shared editor and formatting conventions
├── .gitignore                         Shared ignore rules for backend, frontend and local files
├── README.md                          Setup, architecture, API reference and project decisions
├── backend/
│   ├── LeadManagement.Core/            Domain: entities, business rules, DTOs, service interfaces (no EF, no ASP.NET)
│   ├── LeadManagement.Infrastructure/  EF Core: DbContext, configurations, migrations, seed data, service implementations
│   ├── LeadManagement.Api/             HTTP: controllers, request DTOs, validators, error handling, OpenAPI, .http file
│   ├── LeadManagement.Tests/           xUnit unit and integration tests
│   └── benchmarks/                     SQL script that adds 100,000 leads for the scalability check
├── frontend/src/app/
│   ├── core/          models, business rules, data access (API + mock), notifications
│   ├── shared/        presentational UI components and formatting helpers
│   ├── layout/        app shell: top bar with the main navigation
│   └── features/      dashboard, leads (list + lead dialog), advisors
├── frontend/e2e/      Playwright configuration and tests: seed data, journeys, accessibility, mock mode
└── docs/screenshots/
```

**Backend layering.** `Api → Infrastructure → Core`. Controllers handle HTTP only: binding, validation, status codes. Services in Infrastructure build the EF Core queries. Core holds the rules as plain static functions (`ContactNormalizer`, `FollowUpRules`, `LeadPriorityCalculator`, `ConversionRate`) that unit tests call directly, with no web server or database. EF entities never leave the service layer: endpoints return response DTOs (`LeadResponse`, `PagedResponse<T>`, …) and accept a request DTO (`SaveLeadRequest`).

**Frontend structure.** Feature folders with lazy-loaded routes. Standalone components use `OnPush` change detection, strict TypeScript and Angular's modern control flow (`@if`, `@for`, `@switch`). Components read data through the `LeadManagementApi` service. Page state lives in Signals, requests are RxJS streams, and the leads list keeps its search, filters, sorting and page in the URL.

The repository uses one root `.gitignore` and this README for both applications. Runtime settings stay with the application they configure; TypeScript keeps separate configurations for the app, unit tests and end-to-end tests.

Shared formatting conventions live at the repository root in `.editorconfig` and `.prettierrc`. VS Code preferences in `.vscode/` stay local and are excluded from Git. Installs, builds and tests generate folders such as `node_modules`, `.angular`, `dist`, test reports, `bin` and `obj`; these are also excluded from Git. The Playwright configuration lives beside its tests in `frontend/e2e/playwright.config.ts`; `npm run e2e` selects it automatically.

## Technical decisions

The main decisions and the reasons for them:

- **Controllers instead of Minimal APIs.** Three small resource controllers keep routes, OpenAPI attributes and response types together. With `[ApiController]` they also give consistent 400 responses.
- **Three projects, not more.** Core, Infrastructure and Api separate rules, data access and HTTP without the ceremony of CQRS or MediatR. Repositories were left out on purpose: the DbContext already is a unit of work, and the services are the testable boundary.
- **Rules as pure functions.** Every rule is a static function that receives its inputs. The current time comes from the injected `TimeProvider`, never from `DateTime.Now`. Where a rule must also run inside SQL (overdue, duplicates), an expression-tree version exists, and a test keeps both versions in agreement.
- **Computed fields at read time.** `priority`, `isOverdue` and `isPossibleDuplicate` are calculated on every read, not stored. They can never be stale after an update, the passing of time, or another lead changing. Indexed normalized columns keep the duplicate check fast.
- **SQLite storage formats.** SQLite has no native `DateTimeOffset` or `decimal`. Dates are stored as UTC ISO-8601 text, which sorts and compares correctly as text, and money as integer cents, which sorts exactly. This keeps sorting, filtering and sums inside SQL, verified against a real database.
- **Unassigned leads are excluded from advisor performance.** They belong to no advisor. The dashboard reports them separately (`unassignedLeads`) and the UI notes the exclusion.
- **Extra list filters.** Beyond the required ones, the API offers `unassigned`, `overdue` and `duplicates` filters and a `nextFollowUpAt` sort, because the UI needs "show me what needs attention" views.
- **Optimistic concurrency with a version number.** Without it, the last save would silently overwrite someone else's changes. EF Core adds `WHERE Version = <version read>` to the `UPDATE`, so two saves at the same moment are also caught. The version travels in the JSON body and response, and a stale one returns 409.
- **Status transitions.** A `won` or `lost` lead cannot return to `new`. Reopening as `in_progress`, correcting the closing status, and editing a lead without changing its status remain allowed. A forbidden transition returns 400 with a field-level `status` error and leaves every field and the version unchanged. The version check runs first, so stale updates still return 409. The form disables New for a saved closed lead; mock mode applies the same rule.
- **Dates must carry a UTC offset.** A date without one would be read in the server's time zone, so the stored moment would depend on where the server runs.
- **Search on normalized names.** SQLite's `LIKE` ignores case only for A-Z. Names are also stored in a `NormalizedFullName` column (Unicode lowercase), and the search term is normalized the same way, so `ËLIRA` finds `Ëlira` and `ÇEKU` finds `Çeku`. It is still one SQL query, with no rows loaded into memory.
- **Frontend state without a store library.** Signals hold UI state, RxJS handles async work (debounce, `switchMap` cancellation), and the URL is the source of truth for list filters. NgRx would be overkill here.
- **Own dropdown instead of the native `<select>`.** Inside the lead dialog, Safari's native select did not open reliably. The app uses one small `app-select` component for every filter and form field: an ARIA select-only combobox whose list opens in the browser's top layer, so the dialog never clips it. It works with Reactive Forms and the keyboard, and the unit, end-to-end and axe tests cover it.
- **Tailwind CSS for the custom UI.** The assignment allows a custom UI. The project uses plain CSS with Tailwind utilities, plus a few shared component classes in `styles.css`.

## API documentation

Interactive documentation: **http://localhost:5080/swagger**. The OpenAPI document is at `/openapi/v1.json`, generated from controller metadata and XML comments, with explicit documentation for the `/health` check. Example requests for every endpoint and error case are in [`backend/LeadManagement.Api/LeadManagement.Api.http`](backend/LeadManagement.Api/LeadManagement.Api.http), usable from VS Code (REST Client), Visual Studio or Rider.

| Method | Route | Purpose | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/api/dashboard/stats` | Dashboard statistics | 200 | |
| GET | `/api/leads` | Search, filter, sort and page leads | 200 | 400 |
| GET | `/api/leads/{id}` | One lead with computed fields | 200 | 404 |
| POST | `/api/leads` | Create a lead | 201 + `Location` | 400 |
| PUT | `/api/leads/{id}` | Update a lead | 200 | 400, 404, 409 |
| GET | `/api/advisors` | Advisors, ordered by name | 200 | |
| GET | `/api/advisors/performance` | Performance per advisor | 200 | |
| GET | `/health` | Database health check (`text/plain`: `Healthy` or `Unhealthy`) | 200 | 503 |

**`GET /api/leads` query parameters**

| Parameter | Values | Default |
| --- | --- | --- |
| `search` | Case-insensitive match on name, email or phone, also for letters such as `Ë` and `Ç`. A term with 3+ digits also matches the normalized phone, so `044 123` finds `+383 44 123 456`. Max 100 characters. | |
| `status` | `new`, `in_progress`, `won`, `lost` | |
| `source` | `website`, `facebook`, `google`, `referral` | |
| `advisorId` | Advisor id (positive integer) | |
| `unassigned` | `true` for leads without an advisor (cannot be combined with `advisorId`) | `false` |
| `overdue` | `true` for overdue follow-ups only | `false` |
| `duplicates` | `true` for possible duplicates only | `false` |
| `sortBy` | `createdAt`, `value`, `nextFollowUpAt` (leads without a follow-up last) | `createdAt` |
| `sortDirection` | `asc`, `desc` | `desc` |
| `page` | 1 or more | `1` |
| `pageSize` | 1 to 100 | `20` |

Results are ordered by the sort field, then by id, so paging is stable. A page past the end returns an empty `items` array.

```json
// GET /api/leads?pageSize=1
{
  "items": [
    {
      "id": 25, "fullName": "Gentiana Ismaili", "email": "demo.25@example.com", "phone": "+383 44 800 025",
      "source": "referral", "status": "lost", "advisorId": 1, "advisorName": "Arben Krasniqi",
      "createdAt": "2026-05-25T08:00:00+00:00", "nextFollowUpAt": null,
      "value": 3500, "version": 1, "priority": "medium", "isOverdue": false, "isPossibleDuplicate": false
    }
  ],
  "page": 1, "pageSize": 1, "totalCount": 25, "totalPages": 25
}
```

**Create and update body (`POST`, `PUT`).** The server sets `id` and `createdAt`, and ignores any values for them in the body.

| Field | Rule |
| --- | --- |
| `fullName` | Required, at least 3 characters after trimming; at most 200 characters before trimming |
| `email` | Required, valid format (`name@domain.tld`), max 254 characters |
| `phone` | Required, max 50 characters, at least 6 digits after normalization |
| `source` | Required: `website`, `facebook`, `google` or `referral` |
| `status` | Required: `new`, `in_progress`, `won` or `lost`. On update, `won`/`lost` cannot return to `new`; reopen as `in_progress` instead |
| `advisorId` | Optional. If set, the advisor must exist |
| `nextFollowUpAt` | Optional ISO-8601 date-time with a UTC offset (`2026-12-05T09:00:00Z` or `...+01:00`). A date without an offset is rejected. Stored in UTC |
| `value` | Required, 0 to 999,999,999.99, at most 2 decimals |
| `version` | `PUT` only, required: the `version` of the lead as it was read. Ignored by `POST` |

Enums are serialized as the lower-case strings the frontend contract uses. Dates are ISO-8601 with an offset.

**Concurrent edits and the PUT contract.** The assignment permits optional optimistic concurrency, so this implementation extends the minimum update contract with a required `version`. Making it optional would let clients bypass the check and overwrite another user's changes. Read the lead first with `GET /api/leads/{id}`, then send its `version` with the editable fields in `PUT`. A missing or non-positive version returns 400. `POST` does not require a version and ignores a supplied one. OpenAPI publishes separate `CreateLeadRequest` and `UpdateLeadRequest` schemas so this difference is visible to reviewers and generated clients.

Every lead starts at version 1, and every successful update increments it. If the lead was saved again since the client's GET, nothing is changed and the API returns 409:

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.10",
  "title": "The lead was changed by someone else.",
  "status": 409,
  "detail": "Lead 5 was saved after you loaded it (your version 1, current version 2). Load the lead again and reapply your changes.",
  "traceId": "00-…"
}
```

## Business logic: where each rule lives

| Rule | Backend | Frontend |
| --- | --- | --- |
| Email and phone normalization | [`Core/Rules/ContactNormalizer.cs`](backend/LeadManagement.Core/Rules/ContactNormalizer.cs). [`Core/Entities/Lead.cs`](backend/LeadManagement.Core/Entities/Lead.cs) updates `NormalizedEmail` and `NormalizedPhone` whenever `Email` or `Phone` is set | `normalizeEmail`, `normalizePhone` in [`core/business/lead-rules.ts`](frontend/src/app/core/business/lead-rules.ts) |
| Duplicate detection | `HasPossibleDuplicate` and the projection in [`Infrastructure/Services/LeadQueries.cs`](backend/LeadManagement.Infrastructure/Services/LeadQueries.cs) (correlated `EXISTS` on the indexed normalized columns); counted in `DashboardService` | `findPossibleDuplicateIds` (mock mode); the badge in `shared/ui/flag-badge.ts` |
| Overdue follow-ups | [`Core/Rules/FollowUpRules.cs`](backend/LeadManagement.Core/Rules/FollowUpRules.cs): `IsOverdue` for each lead, and `IsOverdueExpression` for the SQL filter and the dashboard count. "Now" comes from `TimeProvider` | `isOverdue(lead, now)`. "Now" comes from the injectable `CLOCK` token |
| Priority | [`Core/Rules/LeadPriorityCalculator.cs`](backend/LeadManagement.Core/Rules/LeadPriorityCalculator.cs) | `calculatePriority` |
| Status transitions | [`Core/Rules/LeadStatusTransitionRules.cs`](backend/LeadManagement.Core/Rules/LeadStatusTransitionRules.cs); checked before modifying the stored lead | `canTransitionLeadStatus` in mock mode and the status selector |
| Conversion rate | [`Core/Rules/ConversionRate.cs`](backend/LeadManagement.Core/Rules/ConversionRate.cs): 0 when nothing is closed, rounded to 2 decimals | `calculateConversionRate` |
| Dashboard statistics | [`Infrastructure/Services/DashboardService.cs`](backend/LeadManagement.Infrastructure/Services/DashboardService.cs): one conditional-count query plus the overdue and duplicate counts | `calculateDashboardStats` (mock mode) |
| Advisor performance | [`Infrastructure/Services/AdvisorService.cs`](backend/LeadManagement.Infrastructure/Services/AdvisorService.cs): aggregate subqueries per advisor | `calculateAdvisorPerformance` (mock mode) |
| Input validation | [`Api/Validation/SaveLeadRequestValidator.cs`](backend/LeadManagement.Api/Validation/SaveLeadRequestValidator.cs), [`LeadQueryParametersValidator.cs`](backend/LeadManagement.Api/Validation/LeadQueryParametersValidator.cs) | Same rules and messages in [`features/leads/lead-form.ts`](frontend/src/app/features/leads/lead-form.ts) |

In API mode the frontend displays what the API calculates. The TypeScript rules power mock mode, and their tests check them against the same expected results as the backend.

**Rules as implemented**

- **Duplicates.** Two leads are possible duplicates when they share a normalized email (trimmed, lower-case) or a normalized phone. Phone normalization keeps digits only, drops an international `00` prefix (a `+` is already gone), and replaces a single leading `0` with `383`. `+383 44 123 456`, `00383 44 123 456`, `044-123-456` and `044/123/456` all become `38344123456`. A lead never matches itself, and empty values never match.
- **Overdue.** `nextFollowUpAt` is set and earlier than now, and the status is neither won nor lost.
- **Priority** (rules in order). High: value ≥ 5,000 and status new or in_progress. Medium: value ≥ 1,000. Low: anything else. A won lead worth 7,200 is therefore medium.
- **Conversion rate.** won ÷ (won + lost) × 100, rounded to two decimals. 0 when no lead is closed.

**Expected results for the original five assignment leads on 4 December 2026 (`Seed:IncludeDemoLeads=false`), verified by tests**

- 5 leads in total: 1 new, 2 in progress, 1 won, 1 lost.
- 3 overdue follow-ups (leads 1, 2 and 5), a 50% conversion rate, and 2 possible duplicates (leads 1 and 2).
- Priorities for leads 1 to 5: medium, high, medium, low, medium.
- Advisor performance:
  - Arben Krasniqi: 2 leads, 0 won, 0 lost, 0%, €0.
  - Blerta Gashi: 1 lead, 1 won, 0 lost, 100%, €7,200.
  - Dardan Berisha: 1 lead, 0 won, 1 lost, 0%, €0.
- Lead 5 is unassigned and is not counted for any advisor.

**Default dataset with all 25 leads, on the same date (also valid on 6 December 2026)**

- 6 new, 7 in progress, 6 won and 6 lost; 5 overdue follow-ups, 5 unassigned leads, 50% conversion and the same 2 possible duplicates (IDs 1 and 2).
- 20 items on page 1, and the original 5 leads on page 2 with the default newest-first order.

| Advisor | Total | Won | Lost | Conversion | Won value |
| --- | --- | --- | --- | --- | --- |
| Arben Krasniqi | 9 | 2 | 2 | 50% | €12,000 |
| Blerta Gashi | 4 | 2 | 0 | 100% | €12,200 |
| Dardan Berisha | 7 | 1 | 3 | 25% | €1,000 |

## Duplicate detection at 100,000 leads

**Approach.** Each lead stores two extra indexed columns, `NormalizedEmail` and `NormalizedPhone`. The entity updates them whenever `Email` or `Phone` is set, so they can never drift from the real values. The duplicate flag is not stored: each query computes it with two correlated `EXISTS` subqueries ("is there another lead with this normalized email / phone?"). SQLite answers each one with a covering index seek:

```
SCAN l
|--CORRELATED SCALAR SUBQUERY 1
|  `--SEARCH l0 USING COVERING INDEX IX_Leads_NormalizedEmail (NormalizedEmail=?)
`--CORRELATED SCALAR SUBQUERY 2
   `--SEARCH l1 USING COVERING INDEX IX_Leads_NormalizedPhone (NormalizedPhone=?)
```

**Cost.**
- **List page.** The check runs only for the rows returned, at most 100: up to 200 index lookups of O(log n). The cost barely depends on table size.
- **Dashboard count and the `duplicates=true` filter.** These must check every lead: n × 2 index lookups, O(n log n), done entirely inside the database without loading leads into the API.
- **After a create or update.** No flags need updating anywhere. The next read computes the correct state for both the edited lead and its former or new duplicates.

**Measured.** [`backend/benchmarks/seed-100k-leads.sql`](backend/benchmarks/seed-100k-leads.sql) adds 100,000 leads (about 6,000 of them duplicates) to the seeded database. These are median times over 7 requests, measured end to end through the HTTP API on an Apple M4 laptop:

| Request | Time |
| --- | --- |
| `GET /api/leads` (first page, default sort) | 1.4 ms |
| `GET /api/leads?sortBy=value&sortDirection=desc` | 1.3 ms |
| `GET /api/leads?page=5000` (deep page) | 3.1 ms |
| `GET /api/leads/{id}` | 0.9 ms |
| `GET /api/leads?duplicates=true` (checks all 100k leads) | 48 ms |
| `GET /api/leads?search=lead4242` (substring search, also on the phone, full scan) | 41 ms |
| `GET /api/leads?search=ÇEKU` (Unicode search, 10,000 matches, full scan) | 14 ms |
| `GET /api/dashboard/stats` (all counts, incl. duplicates over 100k) | 75 ms |
| `GET /api/advisors/performance` | 2.7 ms |

To reproduce (stop the regular API first; both use port 5080):

```bash
cd backend/LeadManagement.Api
ConnectionStrings__LeadManagement="Data Source=benchmark.db" dotnet run   # creates and seeds benchmark.db; stop with Ctrl+C
sqlite3 benchmark.db < ../benchmarks/seed-100k-leads.sql
ConnectionStrings__LeadManagement="Data Source=benchmark.db" dotnet run
curl -s -o /dev/null -w "%{time_total}s\n" http://localhost:5080/api/dashboard/stats
```

The first request after startup includes warm-up, so repeat a request a few times and look at the later timings.

**Beyond this scale.** The list stays fast because it only checks one page. The whole-table duplicate count grows linearly. Past a few million rows, keep a precomputed duplicate group per lead, updated in the same transaction as each write. Duplicate counts would then become an indexed lookup instead of a check across the whole table.

## Database indexing strategy

| Index | Used by |
| --- | --- |
| `NormalizedEmail`, `NormalizedPhone` | Duplicate `EXISTS` lookups (covering indexes) |
| `(AdvisorId, Status, Value)` | Advisor performance: counts and won-value sum per advisor read only the index. Also serves as the foreign-key index and the advisor filter |
| `CreatedAt` | Default sort (newest first) and paging |
| `Value` | Sort by value |
| `NextFollowUpAt` | Overdue range filter and count, sort by follow-up |
| `Status` | Status filter and status counts |

Indexes match the actual `WHERE` and `ORDER BY` clauses, checked with `EXPLAIN QUERY PLAN` on the 100k dataset. Before the composite index, advisor performance took 47 ms on 100k leads. With it, the query takes 2 ms.

Text search uses `LIKE '%term%'` on the normalized name and email and on the phone, which no B-tree index can serve, so it scans (41 ms at 100k). That is acceptable at this size. For larger data, the next step is SQLite FTS5 or a trigram index (`pg_trgm` in PostgreSQL).

## Error handling

The API returns every error as RFC 9457 ProblemDetails (`application/problem+json`), with a `traceId`:

- **400, validation.** FluentValidation runs explicitly in the controllers and returns field-level errors keyed by camelCase field name. Invalid query parameters work the same way. JSON that cannot be read, such as a wrong type or an unknown enum value, is also reported by field, with a neutral message that does not leak parser internals.
- **404.** An unknown lead returns "Lead not found." with the id in `detail`. Unknown routes, a wrong method (405) and a body that is not JSON (415) also return ProblemDetails, through `UseStatusCodePages`.
- **409.** An update based on a stale `version` returns "The lead was changed by someone else." and changes nothing (see [Concurrent edits](#api-documentation)).
- **500.** A global `IExceptionHandler` logs the exception and returns a generic ProblemDetails, with no exception message or stack trace. A request cancelled by the client is logged as such, not reported as a server error.

```json
// POST /api/leads with an invalid body
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.1",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "fullName": ["Full name must be at least 3 characters."],
    "email": ["Email must be a valid email address."],
    "phone": ["Phone must contain at least 6 digits."],
    "value": ["Value must be 0 or greater."],
    "advisorId": ["Advisor 9 does not exist."]
  },
  "traceId": "00-…"
}
```

**In the frontend**, every failed request becomes one `ApiError` type, with `isNotFound`, `isValidationError` and `isUnreachable` checks:
- Pages show loading skeletons, empty states (with a "Reset filters" action when filters match nothing) and error states with a **Try again** button.
- When the API is not running, the error state explains how to start it, or to use mock mode.
- The form validates before sending. If the server still rejects a field, its message appears under that field and focus moves to the first invalid input.
- If someone else saved the lead in the meantime (409), the form says so, keeps the user's edits on screen, and offers "Discard my changes and load the latest version".
- A successful save closes the dialog and shows a toast. Closing or leaving with unsaved changes asks for confirmation in the app's own dialog.

## Screenshots

All screenshots are of the running application in API mode, with the default seed data (25 leads).

| Leads list | Overdue filter, sorted by follow-up |
| --- | --- |
| ![Leads list](docs/screenshots/leads.png) | ![Filtered leads](docs/screenshots/leads-filtered.png) |
| **Lead details: flags and priority explained** | **Validation, as in the backend** |
| ![Lead details](docs/screenshots/lead-details.png) | ![Validation errors](docs/screenshots/new-lead-validation.png) |
| **Saved: the dialog closes, the list shows the change** | **Advisor performance** |
| ![Lead saved](docs/screenshots/lead-saved.png) | ![Advisors](docs/screenshots/advisors.png) |

| Mobile dashboard | Mobile leads | Mobile filters | Mobile lead details |
| --- | --- | --- | --- |
| ![](docs/screenshots/mobile-dashboard.png) | ![](docs/screenshots/mobile-leads.png) | ![](docs/screenshots/mobile-filters.png) | ![](docs/screenshots/mobile-lead-details.png) |

Also: [tablet layout](docs/screenshots/tablet-leads.png) and [Swagger UI](docs/screenshots/swagger.png).

## Known limitations and future improvements

**Known limitations**

- **SQLite.** It is perfect for a zero-setup review, but it allows one writer at a time. Production would use PostgreSQL or SQL Server. EF Core makes the switch a provider change and a new migration. The two storage converters would no longer be needed.
- **Search ignores case but not accents.** `çeku` finds `Çeku`, but `ceku` does not. Accent-insensitive search would need a second normalized column without diacritics, or a database collation that ignores them.
- **Offset paging.** Deep pages are still fast at 100k (3.1 ms for page 5,000). For much larger tables, keyset pagination would keep every page constant-time.
- **No authentication or authorization.** This is out of scope for the assignment.
- **The phone minimum counts digits after normalization**, as specified. A local number gains the `383` prefix first, so `044 12` counts as 7 digits.
- **A phone number without an international prefix is read as a Kosovo number.** The assignment's examples need this: a leading `0` becomes `383`, so `044-123-456` matches `+383 44 123 456`. A foreign local number such as `030 1234567` (Berlin) is therefore read as a Kosovo one; written as `+49 30 1234567` or `0049 30 1234567` it is kept as it is. Two rare formats do not match: a trunk zero written after the country code (`+383 (0)44 123 456`) and a number with neither prefix (`44 123 456`). Supporting the first would change the stored `NormalizedPhone` values, so existing rows would need a one-time recalculation.
- **Unknown enum values in a request body.** If the JSON cannot be read (for example `"source": "tiktok"`), ASP.NET Core reports that field before the other validation rules run, so a client fixes that first and then sees any remaining errors.
- **Mock mode is in memory.** Reloading the page restores the original dataset.
- **Dev-tooling audit findings.** `npm audit` reports 11 advisories (10 moderate, 1 high) in packages used only by the Angular CLI build tooling (`tar`, `glob`, `minimatch`). `npm audit --omit=dev` reports 0 for the shipped app. The backend has no vulnerable packages (`dotnet list package --vulnerable`).

**Possible improvements**

- Full-text search (FTS5 / `pg_trgm`), keyset pagination, and stored duplicate groups for multi-million-row tables.
- An audit history of lead changes.
- Bulk actions and saved views in the leads list, and charts of the pipeline over time.
- Docker Compose for one-command startup.
- Authentication and per-advisor permissions.
