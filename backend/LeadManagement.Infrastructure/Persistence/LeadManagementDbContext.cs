using LeadManagement.Core.Entities;
using LeadManagement.Infrastructure.Persistence.Converters;
using Microsoft.EntityFrameworkCore;

namespace LeadManagement.Infrastructure.Persistence;

public sealed class LeadManagementDbContext(DbContextOptions<LeadManagementDbContext> options) : DbContext(options)
{
    public DbSet<Lead> Leads => Set<Lead>();
    public DbSet<Advisor> Advisors => Set<Advisor>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(LeadManagementDbContext).Assembly);

    /// <summary>
    /// SQLite has no native date or decimal type. With EF Core's default mapping, comparing or
    /// ordering DateTimeOffset values cannot be translated to SQL at all, and decimal ordering/SUM
    /// go through culture-sensitive .NET callbacks that cannot use indexes. These converters store
    /// both as types SQLite compares natively, so filters, ORDER BY and SUM run in the database.
    /// </summary>
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTimeOffset>().HaveConversion<UtcDateTimeOffsetToStringConverter>();
        configurationBuilder.Properties<decimal>().HaveConversion<DecimalToCentsConverter>();
    }
}
