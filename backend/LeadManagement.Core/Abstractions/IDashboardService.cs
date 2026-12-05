using LeadManagement.Core.Contracts;

namespace LeadManagement.Core.Abstractions;

public interface IDashboardService
{
    Task<DashboardStatsResponse> GetStatsAsync(CancellationToken cancellationToken);
}
