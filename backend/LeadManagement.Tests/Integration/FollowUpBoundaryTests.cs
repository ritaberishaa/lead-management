using System.Net;
using LeadManagement.Core.Contracts;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Tests.Integration;

/// <summary>
/// Overdue boundaries, time zones and date precision, end to end. Each lead is checked twice:
/// the isOverdue flag (C# rule) and the overdue filter (the same rule translated to SQL, which
/// compares the stored UTC text), so the two can never disagree at the edges.
/// The clock is frozen at 2026-12-04T12:00:00Z.
/// </summary>
public sealed class FollowUpBoundaryTests : IAsyncLifetime
{
    private readonly LeadManagementApiFactory _factory = new();
    private readonly HttpClient _client;

    public FollowUpBoundaryTests() => _client = _factory.CreateClient();

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync() => await _factory.DisposeAsync();

    [Theory]
    [InlineData("2026-12-04T11:59:59Z", "new", true)]                 // 1 second ago
    [InlineData("2026-12-04T11:59:59.9999999Z", "new", true)]         // 100 ns ago
    [InlineData("2026-12-04T12:00:00Z", "new", false)]                // exactly now: not yet overdue
    [InlineData("2026-12-04T12:00:00.0000001Z", "in_progress", false)] // 100 ns from now
    [InlineData("2026-12-04T12:00:01Z", "new", false)]                // 1 second from now
    [InlineData("2026-12-04T13:00:00+01:00", "new", false)]           // now, written in UTC+1
    [InlineData("2026-12-04T12:59:59+01:00", "new", true)]            // 1 second ago, in UTC+1
    [InlineData("2026-12-04T06:59:59-05:00", "new", true)]            // 1 second ago, in UTC-5
    [InlineData("2026-12-05T00:30:00+14:00", "new", true)]            // "tomorrow" locally, but 10:30Z today
    [InlineData("2026-01-01T09:00:00Z", "won", false)]                // closed leads are never overdue
    [InlineData("2026-01-01T09:00:00Z", "lost", false)]
    [InlineData(null, "new", false)]                                  // no follow-up
    public async Task Overdue_flag_and_overdue_filter_agree_at_the_boundaries(string? followUp, string status, bool expectedOverdue)
    {
        var created = await CreateAsync(followUp, status);

        Assert.Equal(expectedOverdue, created.IsOverdue);
        var overdueIds = (await _client.GetLeadsAsync("?overdue=true&pageSize=100")).Items.Select(lead => lead.Id);
        Assert.Equal(expectedOverdue, overdueIds.Contains(created.Id));
    }

    [Fact]
    public async Task Follow_up_is_stored_in_utc_with_full_precision()
    {
        var created = await CreateAsync("2026-12-10T10:15:30.1234567+01:00", "new");

        var reloaded = await _client.GetJsonAsync<LeadResponse>($"/api/leads/{created.Id}");
        Assert.Equal(DateTimeOffset.Parse("2026-12-10T09:15:30.1234567Z"), reloaded.NextFollowUpAt);
        Assert.Equal(TimeSpan.Zero, reloaded.NextFollowUpAt!.Value.Offset);
    }

    [Theory]
    [InlineData("\"2026-12-05T10:00:00\"")]     // no offset: would depend on the server's time zone
    [InlineData("\"2026-12-05\"")]              // date only
    [InlineData("\"2026-02-30T10:00:00Z\"")]    // no such day
    [InlineData("\"2026-12-05T25:00:00Z\"")]    // no such hour
    [InlineData("\"next tuesday\"")]
    [InlineData("1733400000")]                  // a number is not a date
    public async Task Follow_up_without_a_valid_date_and_offset_returns_400(string followUpJson)
    {
        var json = $$"""{"fullName":"Date Test","email":"date@email.com","phone":"044 111 222","source":"google","status":"new","value":5,"nextFollowUpAt":{{followUpJson}}}""";

        var response = await _client.PostAsync("/api/leads", new StringContent(json, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.ReadAsync<ValidationProblemDetails>();
        Assert.Equal(["nextFollowUpAt"], problem.Errors.Keys);
    }

    private async Task<LeadResponse> CreateAsync(string? followUp, string status)
    {
        var response = await _client.PostLeadAsync(new
        {
            fullName = "Boundary Test",
            email = $"boundary-{Guid.NewGuid():N}@email.com",
            phone = "+383 44 800 900",
            source = "website",
            status,
            nextFollowUpAt = followUp,
            value = 100
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await response.ReadAsync<LeadResponse>();
    }
}
