using LeadManagement.Infrastructure;
using LeadManagement.Infrastructure.Persistence;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace LeadManagement.Tests.Integration;

/// <summary>
/// A database created by the first version (InitialCreate only) is upgraded on start-up without
/// losing data, and existing names become searchable with Unicode case rules.
/// </summary>
public sealed class MigrationUpgradeTests : IAsyncLifetime
{
    private readonly string _connectionString = $"Data Source=upgrade-{Guid.NewGuid():N};Mode=Memory;Cache=Shared";
    private readonly SqliteConnection _keepAlive;
    private readonly ServiceProvider _services;

    public MigrationUpgradeTests()
    {
        _keepAlive = new SqliteConnection(_connectionString);
        _services = new ServiceCollection().AddLogging().AddInfrastructure(_connectionString).BuildServiceProvider();
    }

    public async Task InitializeAsync() => await _keepAlive.OpenAsync();

    public async Task DisposeAsync()
    {
        await _services.DisposeAsync();
        await _keepAlive.DisposeAsync();
    }

    [Fact]
    public async Task Upgrading_a_first_version_database_keeps_its_leads_and_backfills_the_new_columns()
    {
        await using (var scope = _services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<LeadManagementDbContext>();
            await db.GetService<IMigrator>().MigrateAsync("20261204190620_InitialCreate");
            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO "Advisors" ("Id", "FullName") VALUES (1, 'Arben Krasniqi');
                INSERT INTO "Leads" ("Id", "FullName", "Email", "Phone", "Source", "Status", "AdvisorId",
                    "CreatedAt", "NextFollowUpAt", "Value", "NormalizedEmail", "NormalizedPhone")
                VALUES (1, 'ËLIRA ÇEKU', 'elira@email.com', '+383 44 700 001', 'Website', 'New', 1,
                    '2026-05-01T10:30:00.0000000Z', NULL, 350000, 'elira@email.com', '38344700001');
                """);
        }

        await _services.InitializeDatabaseAsync(CancellationToken.None);

        await using (var scope = _services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<LeadManagementDbContext>();
            Assert.Empty(await db.Database.GetPendingMigrationsAsync());

            var lead = await db.Leads.AsNoTracking().SingleAsync(); // the seed did not run: data existed
            Assert.Equal(("ËLIRA ÇEKU", "ëlira çeku", 1, 3500m), (lead.FullName, lead.NormalizedFullName, lead.Version, lead.Value));
        }
    }
}
