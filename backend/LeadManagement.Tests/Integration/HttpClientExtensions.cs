using System.Net.Http.Json;
using LeadManagement.Core.Contracts;

namespace LeadManagement.Tests.Integration;

internal static class HttpClientExtensions
{
    public static async Task<T> GetJsonAsync<T>(this HttpClient client, string url)
    {
        var response = await client.GetAsync(url);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<T>(LeadManagementApiFactory.Json))!;
    }

    public static Task<PagedResponse<LeadResponse>> GetLeadsAsync(this HttpClient client, string query = "") =>
        client.GetJsonAsync<PagedResponse<LeadResponse>>($"/api/leads{query}");

    public static Task<DashboardStatsResponse> GetStatsAsync(this HttpClient client) =>
        client.GetJsonAsync<DashboardStatsResponse>("/api/dashboard/stats");

    public static Task<HttpResponseMessage> PostLeadAsync(this HttpClient client, object body) =>
        client.PostAsJsonAsync("/api/leads", body, LeadManagementApiFactory.Json);

    public static Task<HttpResponseMessage> PutLeadAsync(this HttpClient client, int id, object body) =>
        client.PutAsJsonAsync($"/api/leads/{id}", body, LeadManagementApiFactory.Json);

    public static async Task<T> ReadAsync<T>(this HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<T>(LeadManagementApiFactory.Json))!;
}
