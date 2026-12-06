using System.Text.Json;

namespace LeadManagement.Tests.Integration;

public sealed class OpenApiContractTests(LeadManagementApiFactory factory) : IClassFixture<LeadManagementApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Create_and_update_schemas_describe_the_validated_request_contracts()
    {
        using var document = await ReadDocumentAsync();
        var create = RequestSchema(document.RootElement, "/api/leads", "post");
        var update = RequestSchema(document.RootElement, "/api/leads/{id}", "put");
        var required = new[] { "email", "fullName", "phone", "source", "status", "value" };

        Assert.Equal(required, RequiredFields(create));
        Assert.Equal(required.Append("version").Order(), RequiredFields(update));
        Assert.False(create.GetProperty("properties").TryGetProperty("version", out _));
        Assert.Contains("cannot return to New", Property(update, "status").GetProperty("description").GetString());
        Assert.DoesNotContain("cannot return to New", Property(create, "status").GetProperty("description").GetString());
        Assert.Equal("integer", Property(update, "version").GetProperty("type").GetString());
        Assert.Equal(1, Property(update, "version").GetProperty("minimum").GetInt32());
        Assert.Equal("string", Property(create, "fullName").GetProperty("type").GetString());
        Assert.Equal(3, Property(create, "fullName").GetProperty("minLength").GetInt32());
        Assert.Equal(200, Property(create, "fullName").GetProperty("maxLength").GetInt32());
        Assert.Equal(254, Property(create, "email").GetProperty("maxLength").GetInt32());
        Assert.True(Property(create, "email").TryGetProperty("pattern", out _));
        Assert.Equal(50, Property(create, "phone").GetProperty("maxLength").GetInt32());
        Assert.Contains("normalization", Property(create, "phone").GetProperty("description").GetString());
        Assert.Contains("must exist", Property(create, "advisorId").GetProperty("description").GetString());
        Assert.Equal("date-time", Property(create, "nextFollowUpAt").GetProperty("format").GetString());
        Assert.True(Property(create, "nextFollowUpAt").TryGetProperty("pattern", out _));
        Assert.Equal("2026-12-10T09:00:00Z", Property(create, "nextFollowUpAt").GetProperty("examples")[0].GetString());
        Assert.Equal("number", Property(create, "value").GetProperty("type").GetString());
        Assert.Equal(0m, Property(create, "value").GetProperty("minimum").GetDecimal());
        Assert.Equal(999_999_999.99m, Property(create, "value").GetProperty("maximum").GetDecimal());
        Assert.Equal(0.01m, Property(create, "value").GetProperty("multipleOf").GetDecimal());

        foreach (var name in new[] { "source", "status" })
        {
            Assert.DoesNotContain(Property(create, name).GetProperty("oneOf").EnumerateArray(),
                schema => schema.TryGetProperty("type", out var type) && type.GetString() == "null");
        }
    }

    [Fact]
    public async Task Query_documentation_includes_defaults_limits_allowed_values_and_descriptions()
    {
        using var document = await ReadDocumentAsync();
        var parameters = document.RootElement.GetProperty("paths").GetProperty("/api/leads").GetProperty("get")
            .GetProperty("parameters").EnumerateArray().ToDictionary(parameter => parameter.GetProperty("name").GetString()!);

        Assert.Equal(11, parameters.Count);
        Assert.All(parameters.Values, parameter => Assert.False(string.IsNullOrWhiteSpace(parameter.GetProperty("description").GetString())));
        Assert.Equal(100, parameters["search"].GetProperty("schema").GetProperty("maxLength").GetInt32());
        Assert.Equal(1, parameters["page"].GetProperty("schema").GetProperty("minimum").GetInt32());
        Assert.Equal(1, parameters["page"].GetProperty("schema").GetProperty("default").GetInt32());
        Assert.Equal(100, parameters["pageSize"].GetProperty("schema").GetProperty("maximum").GetInt32());
        Assert.Equal(20, parameters["pageSize"].GetProperty("schema").GetProperty("default").GetInt32());
        Assert.Equal("createdAt", parameters["sortBy"].GetProperty("schema").GetProperty("default").GetString());
        Assert.Equal("desc", parameters["sortDirection"].GetProperty("schema").GetProperty("default").GetString());
        Assert.Equal(new[] { "new", "in_progress", "won", "lost" },
            parameters["status"].GetProperty("schema").GetProperty("enum").EnumerateArray().Select(value => value.GetString()));
        Assert.Equal(new[] { "website", "facebook", "google", "referral" },
            parameters["source"].GetProperty("schema").GetProperty("enum").EnumerateArray().Select(value => value.GetString()));
    }

    [Fact]
    public async Task All_seven_resource_operations_and_the_health_check_are_documented()
    {
        using var document = await ReadDocumentAsync();
        var paths = document.RootElement.GetProperty("paths");
        var operations = new[]
        {
            ("/api/dashboard/stats", "get"), ("/api/leads", "get"), ("/api/leads/{id}", "get"),
            ("/api/leads", "post"), ("/api/leads/{id}", "put"), ("/api/advisors", "get"), ("/api/advisors/performance", "get")
        };

        foreach (var (path, method) in operations)
        {
            var operation = paths.GetProperty(path).GetProperty(method);
            Assert.False(string.IsNullOrWhiteSpace(operation.GetProperty("summary").GetString()));
            Assert.Equal("#/components/schemas/ProblemDetails", operation.GetProperty("responses").GetProperty("500")
                .GetProperty("content").GetProperty("application/problem+json").GetProperty("schema").GetProperty("$ref").GetString());
        }

        var health = paths.GetProperty("/health").GetProperty("get").GetProperty("responses");
        Assert.Equal("Healthy", health.GetProperty("200").GetProperty("content").GetProperty("text/plain").GetProperty("example").GetString());
        Assert.Equal("Unhealthy", health.GetProperty("503").GetProperty("content").GetProperty("text/plain").GetProperty("example").GetString());
    }

    private async Task<JsonDocument> ReadDocumentAsync() => JsonDocument.Parse(await _client.GetStringAsync("/openapi/v1.json"));

    private static JsonElement RequestSchema(JsonElement document, string path, string method)
    {
        var reference = document.GetProperty("paths").GetProperty(path).GetProperty(method).GetProperty("requestBody")
            .GetProperty("content").GetProperty("application/json").GetProperty("schema").GetProperty("$ref").GetString()!;
        return document.GetProperty("components").GetProperty("schemas").GetProperty(reference.Split('/')[^1]);
    }

    private static IEnumerable<string?> RequiredFields(JsonElement schema) =>
        schema.GetProperty("required").EnumerateArray().Select(field => field.GetString()).Order();

    private static JsonElement Property(JsonElement schema, string name) => schema.GetProperty("properties").GetProperty(name);
}
