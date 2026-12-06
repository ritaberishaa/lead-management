using System.Net;
using LeadManagement.Api.Contracts;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Tests.Integration;

public sealed class StatusTransitionTests : IAsyncLifetime
{
    private readonly LeadManagementApiFactory _factory = new();
    private readonly HttpClient _client;

    public StatusTransitionTests() => _client = _factory.CreateClient();
    public Task InitializeAsync() => Task.CompletedTask;
    public async Task DisposeAsync() => await _factory.DisposeAsync();

    [Theory]
    [InlineData(3)] // Won
    [InlineData(4)] // Lost
    public async Task Closed_to_new_returns_a_field_error_and_changes_nothing(int id)
    {
        var before = await _client.GetJsonAsync<LeadResponse>($"/api/leads/{id}");
        var statsBefore = await _client.GetStatsAsync();
        var request = Update(before, LeadStatus.New) with
        {
            FullName = "This edit must not be saved",
            Email = "changed@example.com",
            Value = 1234m
        };

        var response = await _client.PutLeadAsync(id, request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.ReadAsync<ValidationProblemDetails>();
        Assert.Single(problem.Errors);
        Assert.Equal([LeadStatusTransitionRules.ClosedLeadCannotBecomeNew], problem.Errors["status"]);
        Assert.True(problem.Extensions.ContainsKey("traceId"));
        Assert.Equal(before, await _client.GetJsonAsync<LeadResponse>($"/api/leads/{id}"));
        Assert.Equal(statsBefore, await _client.GetStatsAsync());
    }

    [Theory]
    [InlineData(3, LeadStatus.Won)]
    [InlineData(4, LeadStatus.Lost)]
    [InlineData(3, LeadStatus.InProgress)]
    [InlineData(4, LeadStatus.InProgress)]
    [InlineData(2, LeadStatus.New)]
    [InlineData(1, LeadStatus.Won)]
    [InlineData(3, LeadStatus.Lost)]
    [InlineData(4, LeadStatus.Won)]
    public async Task Other_transitions_and_same_status_edits_remain_allowed(int id, LeadStatus status)
    {
        var before = await _client.GetJsonAsync<LeadResponse>($"/api/leads/{id}");
        var request = Update(before, status) with { FullName = before.FullName + " edited" };

        var response = await _client.PutLeadAsync(id, request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var saved = await response.ReadAsync<LeadResponse>();
        Assert.Equal(status, saved.Status);
        Assert.Equal(request.FullName, saved.FullName);
        Assert.Equal(before.Version + 1, saved.Version);
        Assert.Equal(before.CreatedAt, saved.CreatedAt);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(4)]
    public async Task Version_conflict_is_reported_before_the_status_transition(int id)
    {
        var before = await _client.GetJsonAsync<LeadResponse>($"/api/leads/{id}");
        var response = await _client.PutLeadAsync(id, Update(before, LeadStatus.New) with { Version = before.Version + 1 });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(before, await _client.GetJsonAsync<LeadResponse>($"/api/leads/{id}"));
    }

    private static SaveLeadRequest Update(LeadResponse lead, LeadStatus status) => new()
    {
        FullName = lead.FullName,
        Email = lead.Email,
        Phone = lead.Phone,
        Source = lead.Source,
        Status = status,
        AdvisorId = lead.AdvisorId,
        NextFollowUpAt = lead.NextFollowUpAt,
        Value = lead.Value,
        Version = lead.Version
    };
}
