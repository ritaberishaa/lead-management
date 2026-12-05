using LeadManagement.Core.Contracts;

namespace LeadManagement.Core.Abstractions;

public interface ILeadService
{
    Task<PagedResponse<LeadResponse>> GetLeadsAsync(LeadQuery query, CancellationToken cancellationToken);

    /// <returns>The lead, or null when no lead has the given id.</returns>
    Task<LeadResponse?> GetLeadAsync(int id, CancellationToken cancellationToken);

    Task<LeadResponse> CreateLeadAsync(LeadInput input, CancellationToken cancellationToken);

    /// <param name="expectedVersion">The version the client read. A different current version is a conflict.</param>
    Task<UpdateLeadResult> UpdateLeadAsync(int id, LeadInput input, int expectedVersion, CancellationToken cancellationToken);
}
