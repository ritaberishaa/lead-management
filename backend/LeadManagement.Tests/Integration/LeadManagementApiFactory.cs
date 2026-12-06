using System.Text.Json;
using LeadManagement.Api.Serialization;
using LeadManagement.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Time.Testing;

namespace LeadManagement.Tests.Integration;

/// <summary>
/// Runs the real API (routing, validation, EF Core, migrations, seeding) in memory against
/// its own SQLite database, with the clock frozen at the assignment date.
/// </summary>
public sealed class LeadManagementApiFactory : WebApplicationFactory<Program>
{
    public static readonly DateTimeOffset AssignmentDate = DateTimeOffset.Parse("2026-12-04T12:00:00Z");

    public static readonly JsonSerializerOptions Json = CreateJsonOptions();

    // A named in-memory SQLite database exists for as long as at least one connection to it is open.
    private readonly string _connectionString = $"Data Source=lead-tests-{Guid.NewGuid():N};Mode=Memory;Cache=Shared";
    private readonly SqliteConnection _keepAliveConnection;

    public LeadManagementApiFactory()
    {
        _keepAliveConnection = new SqliteConnection(_connectionString);
        _keepAliveConnection.Open();
    }

    public FakeTimeProvider Clock { get; } = new(AssignmentDate);

    // Most contract tests verify the original five rows; demo-data tests opt in explicitly.
    public bool IncludeDemoLeads { get; init; }

    public async Task UseDbContextAsync(Func<LeadManagementDbContext, Task> action)
    {
        await using var scope = Services.CreateAsyncScope();
        await action(scope.ServiceProvider.GetRequiredService<LeadManagementDbContext>());
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:LeadManagement", _connectionString);
        builder.UseSetting("Seed:IncludeDemoLeads", IncludeDemoLeads.ToString());
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);
        });
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await _keepAliveConnection.DisposeAsync();
    }

    private static JsonSerializerOptions CreateJsonOptions()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        ApiJson.Configure(options);
        return options;
    }
}
