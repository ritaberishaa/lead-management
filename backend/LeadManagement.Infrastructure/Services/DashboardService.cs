using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using LeadManagement.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LeadManagement.Infrastructure.Services;

public sealed class DashboardService(LeadManagementDbContext dbContext, TimeProvider timeProvider) : IDashboardService
{
    public async Task<DashboardStatsResponse> GetStatsAsync(CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        var leads = dbContext.Leads.AsNoTracking();

        // One aggregate query: SELECT COUNT(*), COUNT(CASE WHEN Status = 'New' ...), ... FROM Leads.
        // Grouping by a constant puts every lead in a single group.
        var counts = await leads
            .GroupBy(_ => 1)
            .Select(group => new
            {
                Total = group.Count(),
                New = group.Count(lead => lead.Status == LeadStatus.New),
                InProgress = group.Count(lead => lead.Status == LeadStatus.InProgress),
                Won = group.Count(lead => lead.Status == LeadStatus.Won),
                Lost = group.Count(lead => lead.Status == LeadStatus.Lost),
                Unassigned = group.Count(lead => lead.AdvisorId == null)
            })
            .SingleOrDefaultAsync(cancellationToken);

        // Same expressions as the lead list filters, so the numbers always match the flags.
        var overdue = await leads.CountAsync(FollowUpRules.IsOverdueExpression(now), cancellationToken);
        var possibleDuplicates = await leads.CountAsync(LeadQueries.HasPossibleDuplicate(leads), cancellationToken);

        if (counts is null)
        {
            // No leads at all: an empty table has no group, so every figure is zero.
            return new DashboardStatsResponse(0, 0, 0, 0, 0, overdue, 0m, possibleDuplicates, 0);
        }

        return new DashboardStatsResponse(
            TotalLeads: counts.Total,
            NewLeads: counts.New,
            InProgressLeads: counts.InProgress,
            WonLeads: counts.Won,
            LostLeads: counts.Lost,
            OverdueFollowUps: overdue,
            ConversionRate: ConversionRate.Calculate(counts.Won, counts.Lost),
            PossibleDuplicates: possibleDuplicates,
            UnassignedLeads: counts.Unassigned);
    }
}
