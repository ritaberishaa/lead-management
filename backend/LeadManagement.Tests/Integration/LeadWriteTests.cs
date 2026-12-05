using System.Net;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Tests.Integration;

/// <summary>Create/update behaviour. Every test gets a fresh API and database because it changes data.</summary>
public sealed class LeadWriteTests : IAsyncLifetime
{
    private readonly LeadManagementApiFactory _factory = new();
    private readonly HttpClient _client;

    public LeadWriteTests() => _client = _factory.CreateClient();

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync() => await _factory.DisposeAsync();

    private static object ValidLead(string email = "new.lead@email.com", string phone = "+383 49 555 666") => new
    {
        fullName = "New Lead",
        email,
        phone,
        source = "google",
        status = "new",
        advisorId = 2,
        nextFollowUpAt = (DateTimeOffset?)null,
        value = 1200.50m,
        version = 1 // required by PUT, ignored by POST
    };

    [Fact]
    public async Task Create_returns_201_with_location_and_ignores_client_supplied_id_and_createdAt()
    {
        var response = await _client.PostLeadAsync(new
        {
            id = 999,
            createdAt = "2000-01-01T00:00:00Z",
            fullName = "  Drita Hoxha  ",
            email = "drita@email.com",
            phone = "049 111 222",
            source = "referral",
            status = "in_progress",
            advisorId = 3,
            nextFollowUpAt = "2026-12-10T10:00:00+01:00",
            value = 8000
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var lead = await response.ReadAsync<LeadResponse>();
        Assert.Equal(6, lead.Id);
        Assert.Equal(new Uri($"http://localhost/api/leads/{lead.Id}"), response.Headers.Location);
        Assert.Equal(LeadManagementApiFactory.AssignmentDate, lead.CreatedAt);
        Assert.Equal("Drita Hoxha", lead.FullName);
        Assert.Equal("Dardan Berisha", lead.AdvisorName);
        Assert.Equal(DateTimeOffset.Parse("2026-12-10T09:00:00Z"), lead.NextFollowUpAt);
        Assert.Equal(TimeSpan.Zero, lead.NextFollowUpAt!.Value.Offset); // stored and returned in UTC
        Assert.Equal(LeadPriority.High, lead.Priority);
        Assert.False(lead.IsOverdue);
        Assert.False(lead.IsPossibleDuplicate);
    }

    [Fact]
    public async Task Duplicates_are_allowed_and_flag_both_the_new_and_the_existing_lead()
    {
        // Same phone as lead 3 ("+383 49 222 333"), written in the 00 international format.
        var response = await _client.PostLeadAsync(ValidLead(phone: "00383 49 222 333"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.True((await response.ReadAsync<LeadResponse>()).IsPossibleDuplicate);
        Assert.True((await _client.GetJsonAsync<LeadResponse>("/api/leads/3")).IsPossibleDuplicate);
        Assert.Equal(4, (await _client.GetStatsAsync()).PossibleDuplicates);
    }

    [Fact]
    public async Task Updating_contact_details_recomputes_duplicate_flags_on_every_affected_lead()
    {
        // Lead 2 duplicates lead 1 by email AND phone; change both.
        var response = await _client.PutLeadAsync(2, new
        {
            fullName = "Luan G.",
            email = "luan.g@other.com",
            phone = "+383 44 999 000",
            source = "facebook",
            status = "in_progress",
            advisorId = 1,
            nextFollowUpAt = "2026-05-13T09:00:00Z",
            value = 5200,
            version = 1
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False((await response.ReadAsync<LeadResponse>()).IsPossibleDuplicate);
        Assert.False((await _client.GetJsonAsync<LeadResponse>("/api/leads/1")).IsPossibleDuplicate);
        Assert.Equal(0, (await _client.GetStatsAsync()).PossibleDuplicates);
    }

    [Fact]
    public async Task Update_keeps_id_and_createdAt_and_closing_a_lead_clears_its_overdue_flag()
    {
        var response = await _client.PutLeadAsync(1, new
        {
            fullName = "Luan Gashi",
            email = "luan.gashi@email.com",
            phone = "+383 44 123 456",
            source = "website",
            status = "won",
            advisorId = 1,
            nextFollowUpAt = "2026-05-10T09:00:00Z",
            value = 3500,
            version = 1
        });

        var lead = await response.ReadAsync<LeadResponse>();
        Assert.Equal((1, DateTimeOffset.Parse("2026-05-01T10:30:00Z")), (lead.Id, lead.CreatedAt));
        Assert.Equal(LeadStatus.Won, lead.Status);
        Assert.False(lead.IsOverdue);

        var stats = await _client.GetStatsAsync();
        Assert.Equal((2, 2, 66.67m), (stats.OverdueFollowUps, stats.WonLeads, stats.ConversionRate));
    }

    [Fact]
    public async Task Follow_up_becomes_overdue_when_the_injected_clock_passes_it()
    {
        var response = await _client.PostLeadAsync(new
        {
            fullName = "Time Test",
            email = "time@email.com",
            phone = "+383 49 101 202",
            source = "website",
            status = "new",
            nextFollowUpAt = LeadManagementApiFactory.AssignmentDate.AddHours(1),
            value = 10
        });
        var created = await response.ReadAsync<LeadResponse>();
        Assert.False(created.IsOverdue);
        Assert.Equal(3, (await _client.GetStatsAsync()).OverdueFollowUps);

        _factory.Clock.Advance(TimeSpan.FromHours(2));

        Assert.True((await _client.GetJsonAsync<LeadResponse>($"/api/leads/{created.Id}")).IsOverdue);
        Assert.Equal(4, (await _client.GetStatsAsync()).OverdueFollowUps);
    }

    [Fact]
    public async Task Invalid_body_returns_400_with_an_error_for_each_invalid_field()
    {
        var response = await _client.PostLeadAsync(new
        {
            fullName = "Al",
            email = "not-an-email",
            phone = "12-34",
            advisorId = 99,
            value = -5
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.ReadAsync<ValidationProblemDetails>();
        Assert.Equal(
            ["advisorId", "email", "fullName", "phone", "source", "status", "value"],
            problem.Errors.Keys.Order());
        Assert.Equal(["Advisor 99 does not exist."], problem.Errors["advisorId"]);
    }

    [Theory]
    [InlineData("""{"fullName":"Test User","email":"a@b.co","phone":"044 111 222","source":"tiktok","status":"new","value":5}""", "source")]
    [InlineData("""{"fullName":"Test User","email":"a@b.co","phone":"044 111 222","source":1,"status":"new","value":5}""", "source")]
    [InlineData("""{"fullName":"Test User","email":"a@b.co","phone":"044 111 222","source":"google","status":"new","value":"abc"}""", "value")]
    public async Task Values_of_the_wrong_type_return_400_naming_the_field(string json, string field)
    {
        var response = await _client.PostAsync("/api/leads", new StringContent(json, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.ReadAsync<ValidationProblemDetails>();
        Assert.Equal([field], problem.Errors.Keys);
    }

    [Fact]
    public async Task Unknown_lead_returns_404_problem_details_for_get_and_put()
    {
        var get = await _client.GetAsync("/api/leads/999");
        var put = await _client.PutLeadAsync(999, ValidLead());

        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, put.StatusCode);
        Assert.Equal("Lead not found.", (await get.ReadAsync<ProblemDetails>()).Title);
        Assert.Equal("application/problem+json", put.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Advisor_without_leads_appears_in_performance_with_zeros()
    {
        await _factory.UseDbContextAsync(async db =>
        {
            db.Advisors.Add(new Advisor { FullName = "Vjosa Rexhepi" });
            await db.SaveChangesAsync();
        });

        var performance = await _client.GetJsonAsync<List<AdvisorPerformanceResponse>>("/api/advisors/performance");

        var newcomer = Assert.Single(performance, row => row.AdvisorName == "Vjosa Rexhepi");
        Assert.Equal((0, 0, 0, 0m, 0m), (newcomer.TotalLeads, newcomer.WonLeads, newcomer.LostLeads, newcomer.ConversionRate, newcomer.WonValue));
    }

    [Fact]
    public async Task Stats_are_zero_when_there_are_no_leads()
    {
        await _factory.UseDbContextAsync(async db =>
        {
            db.Leads.RemoveRange(db.Leads);
            await db.SaveChangesAsync();
        });

        var stats = await _client.GetStatsAsync();

        Assert.Equal(new DashboardStatsResponse(0, 0, 0, 0, 0, 0, 0m, 0, 0), stats);
        Assert.Empty((await _client.GetLeadsAsync()).Items);
    }
}
