using LeadManagement.Core.Contracts;

namespace LeadManagement.Core.Abstractions;

public interface IAdvisorService
{
    Task<IReadOnlyList<AdvisorResponse>> GetAdvisorsAsync(CancellationToken cancellationToken);

    Task<bool> AdvisorExistsAsync(int advisorId, CancellationToken cancellationToken);

    Task<IReadOnlyList<AdvisorPerformanceResponse>> GetPerformanceAsync(CancellationToken cancellationToken);
}
