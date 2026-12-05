using System.Net;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Tests.Integration;

/// <summary>Search, filters, sorting and paging of GET /api/leads (read-only, shared API instance).</summary>
public sealed class LeadQueryTests(LeadManagementApiFactory factory) : IClassFixture<LeadManagementApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    [Theory]
    [InlineData("", new[] { 5, 2, 1, 4, 3 })]                                 // default: createdAt desc
    [InlineData("?sortBy=createdAt&sortDirection=asc", new[] { 3, 4, 1, 2, 5 })]
    [InlineData("?sortBy=value&sortDirection=desc", new[] { 3, 2, 1, 5, 4 })]
    [InlineData("?sortBy=value&sortDirection=asc", new[] { 4, 5, 1, 2, 3 })]
    [InlineData("?sortBy=VALUE&sortDirection=ASC", new[] { 4, 5, 1, 2, 3 })]   // case-insensitive
    [InlineData("?sortBy=nextFollowUpAt&sortDirection=asc", new[] { 5, 1, 2, 3, 4 })] // no follow-up last, then by id
    [InlineData("?sortBy=nextFollowUpAt&sortDirection=desc", new[] { 2, 1, 5, 4, 3 })]
    [InlineData("?overdue=true&sortBy=nextFollowUpAt&sortDirection=asc", new[] { 5, 1, 2 })] // most overdue first
    [InlineData("?status=in_progress", new[] { 5, 2 })]
    [InlineData("?source=website", new[] { 5, 1 })]
    [InlineData("?advisorId=1", new[] { 2, 1 })]
    [InlineData("?unassigned=true", new[] { 5 })]
    [InlineData("?overdue=true", new[] { 5, 2, 1 })]
    [InlineData("?duplicates=true", new[] { 2, 1 })]
    [InlineData("?status=won&advisorId=2", new[] { 3 })]
    [InlineData("?search=luan", new[] { 2, 1 })]                             // name, case-insensitive
    [InlineData("?search=ELIRA%40EMAIL", new[] { 3 })]                       // email
    [InlineData("?search=%2B383%2045", new[] { 4 })]                         // phone as stored
    [InlineData("?search=044%20123%20456", new[] { 2, 1 })]                  // phone in another format
    [InlineData("?search=%25", new int[0])]                                  // "%" is literal, not a wildcard
    [InlineData("?status=lost&source=website", new int[0])]                  // empty result is 200 + []
    public async Task Filters_and_sorting_run_against_the_database(string query, int[] expectedIds)
    {
        var result = await _client.GetLeadsAsync(query);

        Assert.Equal(expectedIds, result.Items.Select(lead => lead.Id));
        Assert.Equal(expectedIds.Length, result.TotalCount);
    }

    [Fact]
    public async Task Paging_returns_the_requested_slice_and_page_metadata()
    {
        var page2 = await _client.GetLeadsAsync("?pageSize=2&page=2");

        Assert.Equal([1, 4], page2.Items.Select(lead => lead.Id)); // full order: 5, 2, 1, 4, 3
        Assert.Equal((2, 2, 5, 3), (page2.Page, page2.PageSize, page2.TotalCount, page2.TotalPages));
    }

    [Fact]
    public async Task Page_after_the_last_one_is_empty_but_reports_totals()
    {
        var result = await _client.GetLeadsAsync("?pageSize=2&page=9");

        Assert.Empty(result.Items);
        Assert.Equal((5, 3), (result.TotalCount, result.TotalPages));
    }

    [Theory]
    [InlineData(int.MaxValue, 100)]
    [InlineData(int.MaxValue, 1)]
    [InlineData(21_474_838, 100)] // (page - 1) * pageSize = 2,147,483,700: just above int.MaxValue
    [InlineData(1_000_000, 20)]
    public async Task Extreme_page_numbers_return_an_empty_page_instead_of_failing(int page, int pageSize)
    {
        var result = await _client.GetLeadsAsync($"?page={page}&pageSize={pageSize}");

        Assert.Empty(result.Items);
        Assert.Equal((page, pageSize, 5), (result.Page, result.PageSize, result.TotalCount));
        Assert.Equal(pageSize == 1 ? 5 : 1, result.TotalPages);
    }

    [Theory]
    [InlineData("?search=%20%20%20")]  // whitespace only: no search
    [InlineData("?search=")]
    [InlineData("?status=")]           // an empty value means "not set", like an omitted parameter
    public async Task Empty_parameters_are_ignored(string query)
    {
        var result = await _client.GetLeadsAsync(query);

        Assert.Equal(5, result.TotalCount);
    }

    [Theory]
    [InlineData("?search=_")]          // "_" is literal too (in LIKE it would match any character)
    [InlineData("?search=%5C")]        // the escape character itself
    [InlineData("?search=%27%20OR%201%3D1%20--")] // "' OR 1=1 --": parameters, not string concatenation
    public async Task Special_characters_in_the_search_are_matched_literally(string query)
    {
        var result = await _client.GetLeadsAsync(query);

        Assert.Empty(result.Items);
    }

    [Fact]
    public async Task Search_longer_than_100_characters_returns_400()
    {
        var response = await _client.GetAsync($"/api/leads?search={new string('a', 101)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(["search"], (await response.ReadAsync<ValidationProblemDetails>()).Errors.Keys);
    }

    [Fact]
    public async Task Default_page_size_is_20()
    {
        var result = await _client.GetLeadsAsync();

        Assert.Equal((1, 20), (result.Page, result.PageSize));
    }

    [Theory]
    [InlineData("?pageSize=500", "pageSize")]
    [InlineData("?pageSize=0", "pageSize")]
    [InlineData("?page=0", "page")]
    [InlineData("?page=abc", "page")]
    [InlineData("?page=-1", "page")]
    [InlineData("?page=2147483648", "page")]                                 // does not fit in an int
    [InlineData("?pageSize=101", "pageSize")]
    [InlineData("?advisorId=0", "advisorId")]
    [InlineData("?advisorId=abc", "advisorId")]
    [InlineData("?unassigned=yes", "unassigned")]
    [InlineData("?sortBy=foo", "sortBy")]
    [InlineData("?sortDirection=up", "sortDirection")]
    [InlineData("?status=open", "status")]
    [InlineData("?source=tiktok", "source")]
    [InlineData("?advisorId=1&unassigned=true", "advisorId")]
    public async Task Invalid_parameters_return_400_problem_details_naming_the_parameter(string query, string invalidParameter)
    {
        var response = await _client.GetAsync($"/api/leads{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.ReadAsync<ValidationProblemDetails>();
        Assert.Equal([invalidParameter], problem.Errors.Keys);
    }
}
