using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using LeadManagement.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LeadManagement.Infrastructure.Services;

public sealed class AdvisorService(LeadManagementDbContext dbContext) : IAdvisorService
{
    public async Task<IReadOnlyList<AdvisorResponse>> GetAdvisorsAsync(CancellationToken cancellationToken) =>
        await dbContext.Advisors
            .AsNoTracking()
            .OrderBy(advisor => advisor.FullName)
            .ThenBy(advisor => advisor.Id)
            .Select(advisor => new AdvisorResponse(advisor.Id, advisor.FullName))
            .ToListAsync(cancellationToken);

    public Task<bool> AdvisorExistsAsync(int advisorId, CancellationToken cancellationToken) =>
        dbContext.Advisors.AnyAsync(advisor => advisor.Id == advisorId, cancellationToken);

    /// <summary>
    /// One row per advisor, starting from the Advisors table so advisors without leads still
    /// appear (with zeros). Counts and the won-value sum are correlated aggregate sub-queries
    /// executed by the database; only one small row per advisor comes back.
    /// Unassigned leads belong to no advisor and are therefore not counted here
    /// (the dashboard reports them separately as UnassignedLeads).
    /// </summary>
    public async Task<IReadOnlyList<AdvisorPerformanceResponse>> GetPerformanceAsync(CancellationToken cancellationToken)
    {
        var rows = await dbContext.Advisors
            .AsNoTracking()
            .OrderBy(advisor => advisor.FullName)
            .ThenBy(advisor => advisor.Id)
            .Select(advisor => new
            {
                advisor.Id,
                advisor.FullName,
                TotalLeads = advisor.Leads.Count,
                WonLeads = advisor.Leads.Count(lead => lead.Status == LeadStatus.Won),
                LostLeads = advisor.Leads.Count(lead => lead.Status == LeadStatus.Lost),
                WonValue = advisor.Leads.Where(lead => lead.Status == LeadStatus.Won).Sum(lead => lead.Value)
            })
            .ToListAsync(cancellationToken);

        return rows
            .Select(row => new AdvisorPerformanceResponse(
                row.Id,
                row.FullName,
                row.TotalLeads,
                row.WonLeads,
                row.LostLeads,
                ConversionRate.Calculate(row.WonLeads, row.LostLeads),
                row.WonValue))
            .ToList();
    }
}
