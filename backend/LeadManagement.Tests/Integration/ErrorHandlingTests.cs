using System.Net;
using System.Text;
using System.Net.Http.Json;
using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace LeadManagement.Tests.Integration;

/// <summary>Errors outside validation still come back as ProblemDetails, without internals.</summary>
public sealed class ErrorHandlingTests(LeadManagementApiFactory factory) : IClassFixture<LeadManagementApiFactory>
{
    private const string SecretMessage = "Connection to db-server-01 failed at LeadService.cs:42";

    [Fact]
    public async Task Unhandled_exception_returns_500_problem_details_without_exception_details()
    {
        var client = factory
            .WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IDashboardService>();
                services.AddScoped<IDashboardService, FailingDashboardService>();
            }))
            .CreateClient();

        var response = await client.GetAsync("/api/dashboard/stats");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.DoesNotContain(SecretMessage, body);
        Assert.DoesNotContain(nameof(InvalidOperationException), body);

        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(LeadManagementApiFactory.Json);
        Assert.Equal("An unexpected error occurred.", problem!.Title);
        Assert.True(problem.Extensions.ContainsKey("traceId"));
    }

    [Fact]
    public async Task Unknown_route_returns_404_problem_details()
    {
        var response = await factory.CreateClient().GetAsync("/api/does-not-exist");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Exception_details_are_hidden_in_the_Development_environment_too()
    {
        var client = factory
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Development");
                builder.ConfigureTestServices(services =>
                {
                    services.RemoveAll<IDashboardService>();
                    services.AddScoped<IDashboardService, FailingDashboardService>();
                });
            })
            .CreateClient();

        var response = await client.GetAsync("/api/dashboard/stats");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.DoesNotContain(SecretMessage, body);
        Assert.DoesNotContain("StackTrace", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("   at ", body);
    }

    [Theory]
    [InlineData("""{"fullName": "Unclosed""")]   // malformed JSON
    [InlineData("")]                                // empty body
    [InlineData("[]")]                              // valid JSON, wrong shape
    [InlineData("null")]
    public async Task Unreadable_body_returns_400_problem_details(string json)
    {
        var response = await factory.CreateClient()
            .PostAsync("/api/leads", new StringContent(json, Encoding.UTF8, "application/json"));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.DoesNotContain("System.", body); // no .NET type names from the JSON deserializer
    }

    [Fact]
    public async Task Body_that_is_not_json_returns_415_problem_details()
    {
        var response = await factory.CreateClient()
            .PostAsync("/api/leads", new StringContent("fullName=Test", Encoding.UTF8, "text/plain"));

        Assert.Equal(HttpStatusCode.UnsupportedMediaType, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Unsupported_method_returns_405_problem_details()
    {
        var response = await factory.CreateClient().DeleteAsync("/api/leads/1");

        Assert.Equal(HttpStatusCode.MethodNotAllowed, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData("/api/leads/abc")]
    [InlineData("/api/leads/2147483648")] // larger than int.MaxValue: does not match the {id:int} route
    [InlineData("/api/leads/-1")]
    public async Task Invalid_lead_id_returns_404_problem_details(string url)
    {
        var response = await factory.CreateClient().GetAsync(url);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    private sealed class FailingDashboardService : IDashboardService
    {
        public Task<DashboardStatsResponse> GetStatsAsync(CancellationToken cancellationToken) =>
            throw new InvalidOperationException(SecretMessage);
    }
}
