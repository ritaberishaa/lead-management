using System.Net;
using LeadManagement.Core.Contracts;
using LeadManagement.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace LeadManagement.Tests.Integration;

/// <summary>Optimistic concurrency on PUT /api/leads/{id}. Fresh API and database per test.</summary>
public sealed class ConcurrencyTests : IAsyncLifetime
{
    private readonly LeadManagementApiFactory _factory = new();
    private readonly HttpClient _client;

    public ConcurrencyTests() => _client = _factory.CreateClient();

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync() => await _factory.DisposeAsync();

    private static object Lead4(string fullName, int? version) => new
    {
        fullName,
        email = "mentor@email.com",
        phone = "+383 45 999 111",
        source = "referral",
        status = "lost",
        advisorId = 3,
        nextFollowUpAt = (string?)null,
        value = 900,
        version
    };

    [Fact]
    public async Task Each_update_increments_the_version()
    {
        Assert.Equal(1, (await _client.GetJsonAsync<LeadResponse>("/api/leads/4")).Version);

        var first = await (await _client.PutLeadAsync(4, Lead4("Mentor S.", version: 1))).ReadAsync<LeadResponse>();
        var second = await (await _client.PutLeadAsync(4, Lead4("Mentor Shala", version: 2))).ReadAsync<LeadResponse>();

        Assert.Equal((2, 3), (first.Version, second.Version));
        Assert.Equal("Mentor Shala", second.FullName);
    }

    [Fact]
    public async Task Update_based_on_a_stale_version_returns_409_and_changes_nothing()
    {
        // Two people opened lead 4 at version 1. The first one saves.
        Assert.Equal(HttpStatusCode.OK, (await _client.PutLeadAsync(4, Lead4("Saved first", version: 1))).StatusCode);

        var response = await _client.PutLeadAsync(4, Lead4("Saved second", version: 1));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.ReadAsync<ProblemDetails>();
        Assert.Equal("The lead was changed by someone else.", problem.Title);
        Assert.Contains("current version 2", problem.Detail);

        var lead = await _client.GetJsonAsync<LeadResponse>("/api/leads/4");
        Assert.Equal(("Saved first", 2), (lead.FullName, lead.Version));
    }

    [Theory]
    [InlineData(null, "Version is required when updating a lead.")]
    [InlineData(0, "Version must be a positive number.")]
    public async Task Update_without_a_valid_version_returns_400(int? version, string message)
    {
        var response = await _client.PutLeadAsync(4, Lead4("Mentor Shala", version));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.ReadAsync<ValidationProblemDetails>();
        Assert.Equal([message], problem.Errors["version"]);
    }

    [Fact]
    public async Task Create_ignores_a_client_supplied_version()
    {
        var response = await _client.PostLeadAsync(new
        {
            fullName = "Version Test",
            email = "version@email.com",
            phone = "+383 49 303 404",
            source = "google",
            status = "new",
            value = 10,
            version = 99
        });

        Assert.Equal(1, (await response.ReadAsync<LeadResponse>()).Version);
    }

    [Fact]
    public async Task Concurrency_token_rejects_a_write_based_on_a_stale_read()
    {
        // The race the version check alone cannot see: both requests read version 1, then both write.
        await using var scope1 = _factory.Services.CreateAsyncScope();
        await using var scope2 = _factory.Services.CreateAsyncScope();
        var db1 = scope1.ServiceProvider.GetRequiredService<LeadManagementDbContext>();
        var db2 = scope2.ServiceProvider.GetRequiredService<LeadManagementDbContext>();
        var copy1 = await db1.Leads.SingleAsync(lead => lead.Id == 4);
        var copy2 = await db2.Leads.SingleAsync(lead => lead.Id == 4);

        copy1.FullName = "Writer one";
        copy1.Version++;
        await db1.SaveChangesAsync();

        copy2.FullName = "Writer two";
        copy2.Version++;
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => db2.SaveChangesAsync());
    }
}
