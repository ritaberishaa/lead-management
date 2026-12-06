using LeadManagement.Infrastructure.Persistence;

namespace LeadManagement.Api.Hosting;

// Registered before the web server so migrations and seeding finish before requests are accepted.
internal sealed class DatabaseInitializationService(IServiceProvider services, IConfiguration configuration) : IHostedService
{
    // The host links this token to startup cancellation and application shutdown.
    public Task StartAsync(CancellationToken cancellationToken) =>
        services.InitializeDatabaseAsync(cancellationToken, configuration.GetValue("Seed:IncludeDemoLeads", true));

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
