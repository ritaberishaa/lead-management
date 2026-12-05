# Leadline: Lead Management System

A full-stack application for managing sales leads: an **ASP.NET Core (.NET 10) REST API** with EF Core and SQLite, and an **Angular 21** web app. It searches, filters, sorts and pages leads, creates and edits them with validation, flags possible duplicates and overdue follow-ups, calculates lead priority, and reports dashboard statistics and advisor performance.

It covers two assignments:

- **Lead Management API** (.NET backend): all seven endpoints, the business rules in testable code, filtering, sorting and paging in SQL, ProblemDetails errors, OpenAPI, migrations and seed data.
- **Lead Management Dashboard** (Angular): dashboard, leads list, details/edit page and advisor performance, with a service layer that works against the real API **or** against in-browser mock data (no backend needed).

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
- The first start applies the EF Core migration and seeds the 3 advisors and 5 leads from the assignment. The database file is `leadmanagement.db` in the folder the API is started from (normally `backend/LeadManagement.Api`).
- `GET /health` reports whether the database is reachable.
- Configuration is in `appsettings.json`: the connection string (`ConnectionStrings:LeadManagement`) and the allowed CORS origin for the Angular dev server (`Cors:AllowedOrigins`).

To start again from the seed data, stop the API, delete `backend/LeadManagement.Api/leadmanagement.db`, and start it again.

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

The migration lives in `LeadManagement.Infrastructure/Persistence/Migrations`. Seeding only runs when the `Advisors` table is empty, so restarting the API never duplicates data.

## Frontend setup

```bash
cd frontend
npm ci          # installs the exact versions from package-lock.json
npm start       # http://localhost:4200, API mode
```

The dev server proxies every `/api` request to `http://localhost:5080` (`proxy.conf.json`), so the browser talks to one origin and no CORS setup is needed during development.

Other scripts: `npm run build` (production build into `dist/`), `npm run start:mock`, `npm run build:mock`, `npm test`, `npm run test:watch`.

> The `package-lock.json` was generated with npm 11 because npm 10.9 hits a known peer-dependency resolution bug ("Cannot read properties of null (reading 'edgesOut')") on a fresh install of this dependency set. `npm ci` with the committed lockfile works on npm 10 and 11.

## API mode and mock mode

The app talks to data through one abstract service, `LeadManagementApi`. Two implementations exist:

| Mode | Command | Data source |
| --- | --- | --- |
| API mode (default) | `npm start` | `HttpLeadManagementApi`: calls the .NET API through the proxy |
| Mock mode | `npm run start:mock` | `MockLeadManagementApi`: the assignment dataset in memory, no backend needed |

The mode is chosen at build time: the `mock` configurations in `angular.json` replace `environment.ts` with `environment.mock.ts`, and `provideLeadManagementApi()` registers the matching implementation. Components never know which one they use. The sidebar shows the active mode ("Live API" or "Mock data").

Mock mode applies the same business rules (duplicates, priority, overdue, conversion, advisor performance) and the same filtering, sorting and paging as the API, including the 400 and 404 errors, with a 250 ms delay so loading states are visible. Changes are kept in memory, so reloading the page restores the dataset.

## Running the tests

```bash
cd backend && dotnet test     # 119 tests: unit + integration (xUnit)
cd frontend && npm test       # 108 tests: unit + component (Vitest)
```

**Backend.** Unit tests cover phone and email normalization, the overdue rule with a `FakeTimeProvider` (including a check that the in-memory rule and the SQL expression agree), priority boundaries, conversion rate rounding, the entity keeping its normalized columns in sync, and the request validator. Integration tests start the real API with `WebApplicationFactory` on an in-memory SQLite database (running the real migration) with the clock fixed at 4 December 2026. They check:
- The assignment's expected results: totals, overdue count, 50% conversion, duplicates on leads 1 and 2, priorities, and advisor performance.
- Every filter and sort order, paging, and 400 responses for invalid parameters.
- Create and update: 201 with a `Location` header, duplicate flags updating after a write, a closed lead no longer overdue, and the 404 and validation responses.
- Error handling: an unhandled exception returns a 500 ProblemDetails without exception details, and unknown routes return a 404 ProblemDetails.

**Frontend.** Tests cover the business rules against the same expected results, mock-data parity with the API, URL ↔ query mapping, ProblemDetails parsing, form validators and mapping, and formatting helpers. Component tests on the leads page prove that a slow, older response can never overwrite newer results, that retry works, and that typing in search sends a single debounced request.

## Project architecture

```
lead-management/
├── backend/
│   ├── LeadManagement.Core/            Domain: entities, business rules, DTOs, service interfaces (no EF, no ASP.NET)
│   ├── LeadManagement.Infrastructure/  EF Core: DbContext, configurations, migration, seed data, service implementations
│   ├── LeadManagement.Api/             HTTP: controllers, request DTOs, validators, error handling, OpenAPI, .http file
│   ├── LeadManagement.Tests/           xUnit unit and integration tests
│   └── benchmarks/                     SQL script that adds 100,000 leads for the scalability check
├── frontend/src/app/
│   ├── core/          models, business rules, data access (API + mock), notifications
│   ├── shared/        presentational UI components and formatting helpers
│   ├── layout/        app shell: sidebar, mobile top bar and tab bar
│   └── features/      dashboard, leads (list + details/edit), advisors
└── docs/screenshots/
```

**Backend layering.** `Api → Infrastructure → Core`. Controllers handle HTTP only: binding, validation, status codes. Services in Infrastructure build the EF Core queries. Core holds the rules as plain static functions (`ContactNormalizer`, `FollowUpRules`, `LeadPriorityCalculator`, `ConversionRate`) that unit tests call directly, with no web server or database. EF entities never leave the service layer: endpoints return response DTOs (`LeadResponse`, `PagedResponse<T>`, …) and accept a request DTO (`SaveLeadRequest`).

**Frontend structure.** Feature folders with lazy-loaded routes. Components read data through the `LeadManagementApi` service. Page state lives in Signals, requests are RxJS streams, and the leads list keeps its search, filters, sorting and page in the URL.

## Technical decisions

The main decisions and the reasons for them:

- **Controllers instead of Minimal APIs.** Three small resource controllers keep routes, OpenAPI attributes and response types together. With `[ApiController]` they also give consistent 400 responses.
- **Three projects, not more.** Core, Infrastructure and Api separate rules, data access and HTTP without the ceremony of CQRS or MediatR. Repositories were left out on purpose: the DbContext already is a unit of work, and the services are the testable boundary.
- **Rules as pure functions.** Every rule is a static function that receives its inputs. The current time comes from the injected `TimeProvider`, never from `DateTime.Now`. Where a rule must also run inside SQL (overdue, duplicates), an expression-tree version exists, and a test keeps both versions in agreement.
- **Computed fields at read time.** `priority`, `isOverdue` and `isPossibleDuplicate` are calculated on every read, not stored. They can never be stale after an update, the passing of time, or another lead changing. Indexed normalized columns keep the duplicate check fast.
- **SQLite storage formats.** SQLite has no native `DateTimeOffset` or `decimal`. Dates are stored as UTC ISO-8601 text, which sorts and compares correctly as text, and money as integer cents, which sorts exactly. This keeps sorting, filtering and sums inside SQL, verified against a real database.
- **Unassigned leads are excluded from advisor performance.** They belong to no advisor. The dashboard reports them separately (`unassignedLeads`) and the UI notes the exclusion.
- **Extra list filters.** Beyond the required ones, the API offers `unassigned`, `overdue` and `duplicates` filters and a `nextFollowUpAt` sort, because the UI needs "show me what needs attention" views.
- **Frontend state without a store library.** Signals hold UI state, RxJS handles async work (debounce, `switchMap` cancellation), and the URL is the source of truth for list filters. NgRx would be overkill here.
- **Tailwind CSS instead of SCSS.** The brief suggested SCSS, but Tailwind v4 does not support Sass preprocessing. The project uses plain CSS with Tailwind utilities, plus a few component classes in `styles.css`, for a consistent custom design system without a UI library.

## API documentation

Interactive documentation: **http://localhost:5080/swagger**. The OpenAPI document is at `/openapi/v1.json`, with every endpoint, parameter, response type and error response, generated from XML comments. Example requests for every endpoint and error case are in [`backend/LeadManagement.Api/LeadManagement.Api.http`](backend/LeadManagement.Api/LeadManagement.Api.http), usable from VS Code (REST Client), Visual Studio or Rider.

| Method | Route | Purpose | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/api/dashboard/stats` | Dashboard statistics | 200 | |
| GET | `/api/leads` | Search, filter, sort and page leads | 200 | 400 |
| GET | `/api/leads/{id}` | One lead with computed fields | 200 | 404 |
| POST | `/api/leads` | Create a lead | 201 + `Location` | 400 |
| PUT | `/api/leads/{id}` | Update a lead | 200 | 400, 404 |
| GET | `/api/advisors` | Advisors, ordered by name | 200 | |
| GET | `/api/advisors/performance` | Performance per advisor | 200 | |
| GET | `/health` | Database health check | 200 / 503 | |

**`GET /api/leads` query parameters**

| Parameter | Values | Default |
| --- | --- | --- |
| `search` | Case-insensitive match on name, email or phone. A term with 3+ digits also matches the normalized phone, so `044 123` finds `+383 44 123 456`. Max 100 characters. | |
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
      "id": 5, "fullName": "Arta Morina", "email": "arta@email.com", "phone": "+383 48 777 888",
      "source": "website", "status": "in_progress", "advisorId": null, "advisorName": null,
      "createdAt": "2026-05-05T16:45:00+00:00", "nextFollowUpAt": "2026-05-09T11:00:00+00:00",
      "value": 1500, "priority": "medium", "isOverdue": true, "isPossibleDuplicate": false
    }
  ],
  "page": 1, "pageSize": 1, "totalCount": 5, "totalPages": 5
}
```

**Create and update body (`POST`, `PUT`).** The server sets `id` and `createdAt`, and ignores any values for them in the body.

| Field | Rule |
| --- | --- |
| `fullName` | Required, 3 to 200 characters (trimmed) |
| `email` | Required, valid format (`name@domain.tld`), max 254 characters |
| `phone` | Required, max 50 characters, at least 6 digits after normalization |
| `source` | Required: `website`, `facebook`, `google` or `referral` |
| `status` | Required: `new`, `in_progress`, `won` or `lost` |
| `advisorId` | Optional. If set, the advisor must exist |
| `nextFollowUpAt` | Optional ISO-8601 date-time. Stored in UTC |
| `value` | Required, 0 to 999,999,999.99, at most 2 decimals |

Enums are serialized as the lower-case strings the frontend contract uses. Dates are ISO-8601 with an offset.

## Business logic: where each rule lives

| Rule | Backend | Frontend |
| --- | --- | --- |
| Email and phone normalization | [`Core/Rules/ContactNormalizer.cs`](backend/LeadManagement.Core/Rules/ContactNormalizer.cs). [`Core/Entities/Lead.cs`](backend/LeadManagement.Core/Entities/Lead.cs) updates `NormalizedEmail` and `NormalizedPhone` whenever `Email` or `Phone` is set | `normalizeEmail`, `normalizePhone` in [`core/business/lead-rules.ts`](frontend/src/app/core/business/lead-rules.ts) |
| Duplicate detection | `HasPossibleDuplicate` and the projection in [`Infrastructure/Services/LeadQueries.cs`](backend/LeadManagement.Infrastructure/Services/LeadQueries.cs) (correlated `EXISTS` on the indexed normalized columns); counted in `DashboardService` | `findPossibleDuplicateIds` (mock mode); the badge in `shared/ui/flag-badge.ts` |
| Overdue follow-ups | [`Core/Rules/FollowUpRules.cs`](backend/LeadManagement.Core/Rules/FollowUpRules.cs): `IsOverdue` for each lead, and `IsOverdueExpression` for the SQL filter and the dashboard count. "Now" comes from `TimeProvider` | `isOverdue(lead, now)`. "Now" comes from the injectable `CLOCK` token |
| Priority | [`Core/Rules/LeadPriorityCalculator.cs`](backend/LeadManagement.Core/Rules/LeadPriorityCalculator.cs) | `calculatePriority` |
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

**Expected results for the seed data on 4 December 2026, all verified by tests and in the UI**

- 5 leads in total: 1 new, 2 in progress, 1 won, 1 lost.
- 3 overdue follow-ups (leads 1, 2 and 5), a 50% conversion rate, and 2 possible duplicates (leads 1 and 2).
- Priorities for leads 1 to 5: medium, high, medium, low, medium.
- Advisor performance:
  - Arben Krasniqi: 2 leads, 0 won, 0 lost, 0%, €0.
  - Blerta Gashi: 1 lead, 1 won, 0 lost, 100%, €7,200.
  - Dardan Berisha: 1 lead, 0 won, 1 lost, 0%, €0.
- Lead 5 is unassigned and is not counted for any advisor.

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
| `GET /api/leads` (first page, default sort) | 1.6 ms |
| `GET /api/leads?sortBy=value&sortDirection=desc` | 1.5 ms |
| `GET /api/leads?page=5000` (deep page) | 3.8 ms |
| `GET /api/leads/{id}` | 1.2 ms |
| `GET /api/leads?duplicates=true` (checks all 100k leads) | 44 ms |
| `GET /api/leads?search=lead4242` (substring search, full scan) | 42 ms |
| `GET /api/dashboard/stats` (all counts, incl. duplicates over 100k) | 70 ms |
| `GET /api/advisors/performance` | 3.0 ms |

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

Text search uses `LIKE '%term%'`, which no B-tree index can serve, so it scans (42 ms at 100k). That is acceptable at this size. For larger data, the next step is SQLite FTS5 or a trigram index (`pg_trgm` in PostgreSQL).

## Error handling

The API returns every error as RFC 9457 ProblemDetails (`application/problem+json`), with a `traceId`:

- **400, validation.** FluentValidation runs explicitly in the controllers and returns field-level errors keyed by camelCase field name. Invalid query parameters work the same way. JSON that cannot be read, such as a wrong type or an unknown enum value, is also reported by field, with a neutral message that does not leak parser internals.
- **404.** An unknown lead returns "Lead not found." with the id in `detail`. Unknown routes also return ProblemDetails, through `UseStatusCodePages`.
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
- Successful saves show a toast, and leaving the form with unsaved changes asks for confirmation.

## Screenshots

All screenshots are of the running application in API mode, with the seed data.

| Leads list | Overdue filter, sorted by follow-up |
| --- | --- |
| ![Leads list](docs/screenshots/leads.png) | ![Filtered leads](docs/screenshots/leads-filtered.png) |
| **Lead details: flags and priority explained** | **Validation, as in the backend** |
| ![Lead details](docs/screenshots/lead-details.png) | ![Validation errors](docs/screenshots/new-lead-validation.png) |
| **Saved, with success message** | **Advisor performance** |
| ![Lead saved](docs/screenshots/lead-saved.png) | ![Advisors](docs/screenshots/advisors.png) |

| Mobile dashboard | Mobile leads | Mobile filters | Mobile lead details |
| --- | --- | --- | --- |
| ![](docs/screenshots/mobile-dashboard.png) | ![](docs/screenshots/mobile-leads.png) | ![](docs/screenshots/mobile-filters.png) | ![](docs/screenshots/mobile-lead-details.png) |

Also: [tablet layout](docs/screenshots/tablet-leads.png) and [Swagger UI](docs/screenshots/swagger.png).

## Known limitations and future improvements

**Known limitations**

- **SQLite.** It is perfect for a zero-setup review, but it allows one writer at a time. Production would use PostgreSQL or SQL Server. EF Core makes the switch a provider change and a new migration. The two storage converters would no longer be needed.
- **Case-insensitive search is ASCII-only.** SQLite `LIKE` ignores case for ASCII letters only, so `Ë` does not match `ë`. PostgreSQL `ILIKE` or a case-insensitive collation would fix this.
- **Offset paging.** Deep pages are still fast at 100k (3.8 ms for page 5,000). For much larger tables, keyset pagination would keep every page constant-time.
- **Last write wins.** There is no optimistic concurrency yet. A `RowVersion` column with `If-Match`/ETag headers would detect concurrent edits.
- **No status transition rules.** For example, a won lead can be moved back to new. This was optional in the brief and is left open.
- **No authentication or authorization.** This is out of scope for the assignment.
- **The phone minimum counts digits after normalization**, as specified. A local number gains the `383` prefix first, so `044 12` counts as 7 digits.
- **Unknown enum values in a request body.** If the JSON cannot be read (for example `"source": "tiktok"`), ASP.NET Core reports that field before the other validation rules run, so a client fixes that first and then sees any remaining errors.
- **Mock mode is in memory.** Reloading the page restores the original dataset.
- **Dev-tooling audit findings.** `npm audit` reports 11 advisories (10 moderate, 1 high) in packages used only by the Angular CLI build tooling (`tar`, `glob`, `minimatch`). `npm audit --omit=dev` reports 0 for the shipped app. The backend has no vulnerable packages (`dotnet list package --vulnerable`).

**Possible improvements**

- Full-text search (FTS5 / `pg_trgm`), keyset pagination, and stored duplicate groups for multi-million-row tables.
- Optimistic concurrency, status transition rules, and an audit history of lead changes.
- Bulk actions and saved views in the leads list, and charts of the pipeline over time.
- End-to-end tests in CI (the flows were checked manually in a real browser with Playwright scripts during development), plus Docker Compose for one-command startup.
- Authentication and per-advisor permissions.
