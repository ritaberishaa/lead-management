using LeadManagement.Core.Entities;
using LeadManagement.Infrastructure.Services;

namespace LeadManagement.Tests.Unit;

/// <summary>
/// The duplicate rule exists twice in LeadQueries (as a filter and inside the response projection).
/// Both are evaluated here in memory over the same leads, so they cannot drift apart. In the API
/// the same expressions are translated to SQL (covered by the integration tests).
/// </summary>
public sealed class DuplicateRuleTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-12-04T12:00:00Z");

    [Fact]
    public void Empty_normalized_values_never_count_as_duplicates()
    {
        // The database refuses empty normalized values (CHECK constraints); the rule must not rely on that.
        Lead[] leads =
        [
            new() { Id = 1, Email = "", Phone = "n/a" },
            new() { Id = 2, Email = "   ", Phone = "" },
            new() { Id = 3, Email = "unique@email.com", Phone = "no digits" }
        ];

        Assert.Equal([], FlaggedByFilter(leads));
        Assert.Equal([], FlaggedByProjection(leads));
    }

    [Fact]
    public void Shared_email_or_phone_flags_every_lead_involved_but_never_a_lead_alone()
    {
        Lead[] leads =
        [
            new() { Id = 1, Email = "luan.gashi@email.com", Phone = "+383 44 123 456" },
            new() { Id = 2, Email = "LUAN.GASHI@email.com", Phone = "+383 44 000 001" }, // same email as 1
            new() { Id = 3, Email = "elira@email.com", Phone = "044/123/456" },          // same phone as 1
            new() { Id = 4, Email = "", Phone = "+383 45 999 111" },                     // empty email, unique phone
            new() { Id = 5, Email = "", Phone = "" }                                      // nothing to compare
        ];

        Assert.Equal([1, 2, 3], FlaggedByFilter(leads));
        Assert.Equal([1, 2, 3], FlaggedByProjection(leads));
    }

    private static int[] FlaggedByFilter(Lead[] leads)
    {
        var all = leads.AsQueryable();
        return all.Where(LeadQueries.HasPossibleDuplicate(all)).Select(lead => lead.Id).Order().ToArray();
    }

    private static int[] FlaggedByProjection(Lead[] leads)
    {
        var all = leads.AsQueryable();
        return all.SelectResponses(all, Now).Where(lead => lead.IsPossibleDuplicate).Select(lead => lead.Id).Order().ToArray();
    }
}
