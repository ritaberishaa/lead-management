using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace LeadManagement.Infrastructure.Persistence;

public static class DatabaseInitializer
{
    private const string NormalizedFullNameMigration = "AddSearchNameVersionAndCheckConstraints";

    /// <summary>
    /// Applies pending EF Core migrations, then seeds the assignment dataset and optional demo leads if the database
    /// has no advisors yet (i.e. on first run only; existing data is never overwritten).
    /// </summary>
    public static async Task InitializeDatabaseAsync(this IServiceProvider services, CancellationToken cancellationToken,
        bool includeDemoLeads = true)
    {
        await using var scope = services.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<LeadManagementDbContext>();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger(nameof(DatabaseInitializer));

        var pendingMigrations = (await dbContext.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
        await dbContext.Database.MigrateAsync(cancellationToken);

        if (pendingMigrations.Any(id => id.EndsWith($"_{NormalizedFullNameMigration}", StringComparison.Ordinal)))
        {
            await NormalizeExistingNamesAsync(dbContext, logger, cancellationToken);
        }

        if (await dbContext.Advisors.AnyAsync(cancellationToken))
        {
            return;
        }

        dbContext.Advisors.AddRange(SeedData.CreateAdvisors());
        dbContext.Leads.AddRange(SeedData.CreateLeads());
        if (includeDemoLeads)
        {
            dbContext.Leads.AddRange(SeedData.CreateDemoLeads());
        }
        await dbContext.SaveChangesAsync(cancellationToken);

        logger.LogInformation("Seeded the database with 3 advisors and {LeadCount} leads.", includeDemoLeads ? 25 : 5);
    }

    /// <summary>
    /// One-time data fix for databases created before NormalizedFullName existed. The migration
    /// fills the column with SQLite's lower(), which only lowercases A-Z; this recomputes it with
    /// .NET's Unicode rules (the FullName setter does that). Runs only right after that migration
    /// was applied, so a normal start does no extra work. On a new database there are no leads yet.
    /// </summary>
    private static async Task NormalizeExistingNamesAsync(
        LeadManagementDbContext dbContext,
        ILogger logger,
        CancellationToken cancellationToken)
    {
        var leads = await dbContext.Leads.ToListAsync(cancellationToken);
        foreach (var lead in leads)
        {
            lead.FullName = lead.FullName; // the setter recomputes NormalizedFullName
        }

        var updated = await dbContext.SaveChangesAsync(cancellationToken);
        if (updated > 0)
        {
            logger.LogInformation("Recomputed the search name of {Count} existing leads.", updated);
        }
    }
}
