using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using LeadManagement.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace LeadManagement.Infrastructure.Services;

public sealed class LeadService(
    LeadManagementDbContext dbContext,
    TimeProvider timeProvider,
    ILogger<LeadService> logger) : ILeadService
{
    public async Task<PagedResponse<LeadResponse>> GetLeadsAsync(LeadQuery query, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        var allLeads = dbContext.Leads.AsNoTracking();

        // Still an IQueryable: nothing has been executed yet.
        var filtered = allLeads.ApplyFilters(query, allLeads, now);

        // Query 1: SELECT COUNT(*) with the same WHERE clause.
        var totalCount = await filtered.CountAsync(cancellationToken);

        // long arithmetic: page and pageSize are both valid ints, but their product may not be
        // (page=2147483647 would overflow to a negative offset and return the first page).
        var skip = (long)(query.Page - 1) * query.PageSize;
        if (skip >= totalCount)
        {
            // Past the last page (or no matches at all): skip the second round-trip.
            return PagedResponse<LeadResponse>.Create([], query.Page, query.PageSize, totalCount);
        }

        // Query 2: WHERE + ORDER BY + LIMIT/OFFSET, projected to only the needed columns.
        var items = await filtered
            .ApplySorting(query)
            .Skip((int)skip) // safe: skip < totalCount, which is an int
            .Take(query.PageSize)
            .SelectResponses(allLeads, now)
            .ToListAsync(cancellationToken);

        return PagedResponse<LeadResponse>.Create(items, query.Page, query.PageSize, totalCount);
    }

    public Task<LeadResponse?> GetLeadAsync(int id, CancellationToken cancellationToken)
    {
        var allLeads = dbContext.Leads.AsNoTracking();

        return allLeads
            .Where(lead => lead.Id == id)
            .SelectResponses(allLeads, timeProvider.GetUtcNow())
            .SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<LeadResponse> CreateLeadAsync(LeadInput input, CancellationToken cancellationToken)
    {
        var lead = new Lead { CreatedAt = timeProvider.GetUtcNow() };
        Apply(input, lead);

        dbContext.Leads.Add(lead);
        await dbContext.SaveChangesAsync(cancellationToken);
        logger.LogInformation("Created lead {LeadId}.", lead.Id);

        // Re-read through the shared projection so the response carries the advisor name and
        // freshly computed flags (the new lead may itself be a duplicate of an existing one).
        return await GetLeadAsync(lead.Id, cancellationToken)
               ?? throw new InvalidOperationException($"Lead {lead.Id} was not found right after it was created.");
    }

    public async Task<UpdateLeadResult> UpdateLeadAsync(
        int id,
        LeadInput input,
        int expectedVersion,
        CancellationToken cancellationToken)
    {
        var lead = await dbContext.Leads.SingleOrDefaultAsync(existing => existing.Id == id, cancellationToken);
        if (lead is null)
        {
            return new UpdateLeadResult.NotFound();
        }

        if (lead.Version != expectedVersion)
        {
            logger.LogInformation(
                "Rejected update of lead {LeadId}: client version {ExpectedVersion}, current version {CurrentVersion}.",
                id, expectedVersion, lead.Version);
            return new UpdateLeadResult.VersionConflict(lead.Version);
        }

        if (!LeadStatusTransitionRules.CanTransition(lead.Status, input.Status))
        {
            return new UpdateLeadResult.InvalidStatusTransition(LeadStatusTransitionRules.ClosedLeadCannotBecomeNew);
        }

        Apply(input, lead);
        lead.Version++;

        try
        {
            // Version is a concurrency token: EF Core adds "AND Version = <version read above>" to the
            // UPDATE. If another request saved in between, no row matches and EF Core throws.
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            var currentVersion = await dbContext.Leads.AsNoTracking()
                .Where(existing => existing.Id == id)
                .Select(existing => (int?)existing.Version)
                .SingleOrDefaultAsync(cancellationToken);

            logger.LogInformation("Rejected update of lead {LeadId}: it was saved by another request at the same time.", id);
            return currentVersion is { } version
                ? new UpdateLeadResult.VersionConflict(version)
                : new UpdateLeadResult.NotFound();
        }

        logger.LogInformation("Updated lead {LeadId} to version {Version}.", id, lead.Version);
        var updated = await GetLeadAsync(id, cancellationToken)
                      ?? throw new InvalidOperationException($"Lead {id} was not found right after it was updated.");
        return new UpdateLeadResult.Updated(updated);
    }

    /// <summary>
    /// Copies client-editable fields onto the entity. Id, CreatedAt and Version are never taken from the client.
    /// Setting Email/Phone also refreshes the normalized columns used for duplicate detection.
    /// </summary>
    private static void Apply(LeadInput input, Lead lead)
    {
        lead.FullName = input.FullName.Trim();
        lead.Email = input.Email.Trim();
        lead.Phone = input.Phone.Trim();
        lead.Source = input.Source;
        lead.Status = input.Status;
        lead.AdvisorId = input.AdvisorId;
        lead.NextFollowUpAt = input.NextFollowUpAt?.ToUniversalTime();
        lead.Value = input.Value;
    }
}
