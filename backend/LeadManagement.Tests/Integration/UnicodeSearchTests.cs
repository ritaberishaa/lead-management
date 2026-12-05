using LeadManagement.Core.Contracts;

namespace LeadManagement.Tests.Integration;

/// <summary>
/// Search must ignore case for Albanian letters too. SQLite's own LIKE only ignores case for A-Z,
/// so these tests fail if the search falls back to comparing the raw FullName column.
/// </summary>
public sealed class UnicodeSearchTests : IAsyncLifetime
{
    private readonly LeadManagementApiFactory _factory = new();
    private readonly HttpClient _client;

    public UnicodeSearchTests() => _client = _factory.CreateClient();

    public async Task InitializeAsync()
    {
        await CreateAsync("ËLIRA ÇEKU", "e.ceku@email.com", "+383 44 700 001");
        await CreateAsync("Gëzim Hoxha", "gezim@email.com", "+383 44 700 002");
        await CreateAsync("Blerinë Çitaku", "BLERINË@EMAIL.COM", "+383 44 700 003");
    }

    public async Task DisposeAsync() => await _factory.DisposeAsync();

    [Theory]
    [InlineData("ëlira", new[] { "ËLIRA ÇEKU" })]
    [InlineData("ËLIRA", new[] { "ËLIRA ÇEKU" })]
    [InlineData("çeku", new[] { "ËLIRA ÇEKU" })]
    [InlineData("ÇEKU", new[] { "ËLIRA ÇEKU" })]
    [InlineData("Ç", new[] { "Blerinë Çitaku", "ËLIRA ÇEKU" })]
    [InlineData("ë", new[] { "Blerinë Çitaku", "Gëzim Hoxha", "ËLIRA ÇEKU" })]
    [InlineData("GËZIM", new[] { "Gëzim Hoxha" })]
    [InlineData("ëlira", new[] { "ËLIRA ÇEKU" })] // "ë" typed as "e" + combining diaeresis (NFD)
    [InlineData("blerinë@email", new[] { "Blerinë Çitaku" })] // email, stored in uppercase
    public async Task Search_ignores_case_for_non_ASCII_letters(string term, string[] expectedNames)
    {
        var result = await _client.GetLeadsAsync($"?search={Uri.EscapeDataString(term)}");

        Assert.Equal(expectedNames.Order(), result.Items.Select(lead => lead.FullName).Order());
    }

    [Fact]
    public async Task Search_does_not_ignore_accents()
    {
        // "ë" and "e" are different letters in Albanian: "elira" finds the seeded "Elira Berisha" only.
        var result = await _client.GetLeadsAsync("?search=elira");

        Assert.Equal(["Elira Berisha"], result.Items.Select(lead => lead.FullName));
    }

    [Fact]
    public async Task Response_keeps_the_name_exactly_as_entered()
    {
        var result = await _client.GetLeadsAsync("?search=çeku");

        Assert.Equal("ËLIRA ÇEKU", Assert.Single(result.Items).FullName);
    }

    private async Task CreateAsync(string fullName, string email, string phone)
    {
        var response = await _client.PostLeadAsync(new { fullName, email, phone, source = "website", status = "new", value = 100 });
        response.EnsureSuccessStatusCode();
        _ = await response.ReadAsync<LeadResponse>();
    }
}
