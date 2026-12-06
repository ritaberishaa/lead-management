# Lead Management API (backend)

ASP.NET Core Web API on .NET 10, with EF Core and SQLite. The [root README](../README.md) covers the whole project: architecture, API reference, business rules, performance and decisions.

## Run

```bash
dotnet run --project LeadManagement.Api
```

- API: http://localhost:5080. Swagger UI: http://localhost:5080/swagger. Health: http://localhost:5080/health
- The first start creates `leadmanagement.db` (next to the API project) by applying the migrations and seeding 3 advisors and 25 leads: the original 5 assignment leads plus 20 examples for paging, priority boundaries and follow-ups. Existing databases are left unchanged. `Seed:IncludeDemoLeads=false` selects only the original five when creating a fresh database. To start again from the seed, delete the file.
- Example requests: [`LeadManagement.Api/LeadManagement.Api.http`](LeadManagement.Api/LeadManagement.Api.http)

## Test

```bash
dotnet test
```

252 tests: unit tests for the business rules and validator, and integration tests that run the real API with `WebApplicationFactory` against in-memory SQLite, with the clock fixed at 4 December 2026. The integration tests cover the original and expanded seed datasets, repeat initialization, generated OpenAPI request contracts, status transitions (400), optimistic concurrency (409), the CHECK constraints, and the upgrade of a database created with the first migration.

## Migrations

```bash
dotnet tool restore
dotnet ef database update --project LeadManagement.Infrastructure --startup-project LeadManagement.Api
dotnet ef migrations add <Name> --project LeadManagement.Infrastructure --startup-project LeadManagement.Api --output-dir Persistence/Migrations
```

## Projects

| Project | Contents |
| --- | --- |
| `LeadManagement.Core` | Entities, business rules (`Rules/`), DTOs (`Contracts/`), service interfaces. No EF Core or ASP.NET dependency |
| `LeadManagement.Infrastructure` | `DbContext`, entity configurations and indexes, migrations, seed data, service implementations (the queries) |
| `LeadManagement.Api` | Controllers, request DTOs and validators, ProblemDetails error handling, OpenAPI, health check |
| `LeadManagement.Tests` | xUnit unit (`Unit/`) and integration (`Integration/`) tests |
| `benchmarks/` | SQL script that adds 100,000 leads for performance checks |
