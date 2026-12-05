using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;

namespace LeadManagement.Tests.Integration;

/// <summary>
/// Verifies the expected results for the assignment dataset on 2026-12-04.
/// Read-only, so all tests share one API instance.
/// </summary>
public sealed class SeedDataTests(LeadManagementApiFactory factory) : IClassFixture<LeadManagementApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Dashboard_stats_match_the_assignment_dataset()
    {
        var stats = await _client.GetStatsAsync();

        Assert.Equal(
            new DashboardStatsResponse(
                TotalLeads: 5, NewLeads: 1, InProgressLeads: 2, WonLeads: 1, LostLeads: 1,
                OverdueFollowUps: 3, ConversionRate: 50m, PossibleDuplicates: 2, UnassignedLeads: 1),
            stats);
    }

    [Theory]
    [InlineData(1, LeadPriority.Medium, true, true)]
    [InlineData(2, LeadPriority.High, true, true)]
    [InlineData(3, LeadPriority.Medium, false, false)]
    [InlineData(4, LeadPriority.Low, false, false)]
    [InlineData(5, LeadPriority.Medium, true, false)]
    public async Task Each_lead_has_the_expected_computed_fields(int id, LeadPriority priority, bool isOverdue, bool isPossibleDuplicate)
    {
        var lead = await _client.GetJsonAsync<LeadResponse>($"/api/leads/{id}");

        Assert.Equal(priority, lead.Priority);
        Assert.Equal(isOverdue, lead.IsOverdue);
        Assert.Equal(isPossibleDuplicate, lead.IsPossibleDuplicate);
    }

    [Fact]
    public async Task Advisor_performance_matches_the_assignment_dataset_and_excludes_unassigned_leads()
    {
        var performance = await _client.GetJsonAsync<List<AdvisorPerformanceResponse>>("/api/advisors/performance");

        Assert.Equal(
            [
                new AdvisorPerformanceResponse(1, "Arben Krasniqi", 2, 0, 0, 0m, 0m),
                new AdvisorPerformanceResponse(2, "Blerta Gashi", 1, 1, 0, 100m, 7200m),
                new AdvisorPerformanceResponse(3, "Dardan Berisha", 1, 0, 1, 0m, 0m)
            ],
            performance);
        Assert.Equal(4, performance.Sum(row => row.TotalLeads)); // lead 5 is unassigned
    }

    [Fact]
    public async Task Enums_use_the_frontend_wire_format()
    {
        var json = await _client.GetStringAsync("/api/leads/2");

        Assert.Contains("\"status\":\"in_progress\"", json);
        Assert.Contains("\"source\":\"facebook\"", json);
        Assert.Contains("\"priority\":\"high\"", json);
    }

    [Fact]
    public async Task Duplicate_flag_covers_the_whole_dataset_not_just_the_current_page()
    {
        // One lead per page: lead 1 and lead 2 never appear on the same page.
        var flagged = new List<int>();
        for (var page = 1; page <= 5; page++)
        {
            var result = await _client.GetLeadsAsync($"?pageSize=1&page={page}");
            flagged.AddRange(result.Items.Where(lead => lead.IsPossibleDuplicate).Select(lead => lead.Id));
        }

        Assert.Equal([1, 2], flagged.Order());
    }

    [Fact]
    public async Task Dashboard_counts_use_the_same_rules_as_the_lead_flags()
    {
        var stats = await _client.GetStatsAsync();
        var leads = (await _client.GetLeadsAsync("?pageSize=100")).Items;

        Assert.Equal(stats.OverdueFollowUps, leads.Count(lead => lead.IsOverdue));
        Assert.Equal(stats.PossibleDuplicates, leads.Count(lead => lead.IsPossibleDuplicate));
        Assert.Equal(stats.OverdueFollowUps, (await _client.GetLeadsAsync("?overdue=true")).TotalCount);
        Assert.Equal(stats.PossibleDuplicates, (await _client.GetLeadsAsync("?duplicates=true")).TotalCount);
    }

    [Fact]
    public async Task Advisors_are_listed()
    {
        var advisors = await _client.GetJsonAsync<List<AdvisorResponse>>("/api/advisors");

        Assert.Equal(["Arben Krasniqi", "Blerta Gashi", "Dardan Berisha"], advisors.Select(advisor => advisor.FullName));
    }
}
