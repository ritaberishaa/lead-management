using System.Text.Json;
using System.Text.Json.Serialization;

namespace LeadManagement.Api.Serialization;

public static class ApiJson
{
    /// <summary>Enums travel as snake_case strings: "website", "in_progress", "high".</summary>
    public static readonly JsonNamingPolicy EnumNamingPolicy = JsonNamingPolicy.SnakeCaseLower;

    public static void Configure(JsonSerializerOptions options)
    {
        // allowIntegerValues: false - "status": 7 must be rejected, not stored as an undefined enum value.
        options.Converters.Add(new JsonStringEnumConverter(EnumNamingPolicy, allowIntegerValues: false));
        options.Converters.Add(new DateTimeOffsetRequiringOffsetConverter());
    }
}
