using LeadManagement.Core.Abstractions;
using LeadManagement.Infrastructure.Persistence;
using LeadManagement.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace LeadManagement.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, string connectionString)
    {
        services.AddDbContext<LeadManagementDbContext>(options => options.UseSqlite(connectionString));

        // Scoped: one instance per HTTP request, sharing that request's DbContext.
        services.AddScoped<ILeadService, LeadService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IAdvisorService, AdvisorService>();

        return services;
    }
}
