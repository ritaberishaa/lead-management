using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using LeadManagement.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LeadManagement.Tests.Integration;

public sealed class DemoSeedDataTests : IAsyncLifetime
{
    private readonly LeadManagementApiFactory _factory = new() { IncludeDemoLeads = true };
    private readonly HttpClient _client;

    public DemoSeedDataTests() => _client = _factory.CreateClient();
    public Task InitializeAsync() => Task.CompletedTask;
    public async Task DisposeAsync() => await _factory.DisposeAsync();

    [Fact]
    public async Task Demo_dataset_has_two_default_pages_and_preserves_every_assignment_field()
    {
        var first = await _client.GetLeadsAsync();
        var second = await _client.GetLeadsAsync("?page=2");

        Assert.Equal((25, 20, 2), (first.TotalCount, first.PageSize, first.TotalPages));
        Assert.Equal(20, first.Items.Count);
        Assert.Equal([5, 2, 1, 4, 3], second.Items.Select(lead => lead.Id));
        Assert.Equal(Enumerable.Range(1, 25), first.Items.Concat(second.Items).Select(lead => lead.Id).Order());

        foreach (var expected in SeedData.CreateLeads())
        {
            var actual = second.Items.Single(lead => lead.Id == expected.Id);
            Assert.Equal((expected.FullName, expected.Email, expected.Phone, expected.Source, expected.Status,
                    expected.AdvisorId, expected.CreatedAt, expected.NextFollowUpAt, expected.Value),
                (actual.FullName, actual.Email, actual.Phone, actual.Source, actual.Status,
                    actual.AdvisorId, actual.CreatedAt, actual.NextFollowUpAt, actual.Value));
        }
    }

    [Fact]
    public async Task Demo_dashboard_and_advisor_aggregates_match_the_expanded_dataset()
    {
        Assert.Equal(new DashboardStatsResponse(25, 6, 7, 6, 6, 5, 50m, 2, 5), await _client.GetStatsAsync());
        var rows = await _client.GetJsonAsync<List<AdvisorPerformanceResponse>>("/api/advisors/performance");
        Assert.Equal(
            [
                new AdvisorPerformanceResponse(1, "Arben Krasniqi", 9, 2, 2, 50m, 12000m),
                new AdvisorPerformanceResponse(2, "Blerta Gashi", 4, 2, 0, 100m, 12200m),
                new AdvisorPerformanceResponse(3, "Dardan Berisha", 7, 1, 3, 25m, 1000m)
            ], rows);
    }

    [Theory]
    [InlineData(6, LeadPriority.High, false)]
    [InlineData(7, LeadPriority.Medium, false)]
    [InlineData(8, LeadPriority.Low, false)]
    [InlineData(9, LeadPriority.Low, false)]
    [InlineData(10, LeadPriority.Medium, true)]
    [InlineData(11, LeadPriority.High, false)]
    [InlineData(13, LeadPriority.Medium, true)]
    [InlineData(16, LeadPriority.Medium, false)] // closed, despite a past follow-up
    [InlineData(21, LeadPriority.Medium, false)]
    public async Task Demo_examples_cover_priority_boundaries_and_follow_up_rules(int id, LeadPriority priority, bool overdue)
    {
        var lead = await _client.GetJsonAsync<LeadResponse>($"/api/leads/{id}");
        Assert.Equal(priority, lead.Priority);
        Assert.Equal(overdue, lead.IsOverdue);
        Assert.False(lead.IsPossibleDuplicate);
    }

    [Fact]
    public async Task Initializing_again_does_not_duplicate_or_overwrite_existing_leads()
    {
        await _factory.UseDbContextAsync(async db =>
        {
            var lead = await db.Leads.SingleAsync(lead => lead.Id == 6);
            lead.FullName = "Edited after first startup";
            lead.Version++;
            await db.SaveChangesAsync();
        });

        await _factory.Services.InitializeDatabaseAsync(CancellationToken.None);

        var result = await _client.GetLeadsAsync("?pageSize=100");
        var edited = result.Items.Single(lead => lead.Id == 6);
        Assert.Equal(25, result.TotalCount);
        Assert.Equal("Edited after first startup", edited.FullName);
        Assert.Equal(2, edited.Version);
    }
}
