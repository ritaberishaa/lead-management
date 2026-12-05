using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace LeadManagement.Api.Serialization;

/// <summary>
/// Reads dates only when they say which time zone they are in: "2026-12-05T09:00:00Z" or
/// "2026-12-05T10:00:00+01:00". By default System.Text.Json accepts "2026-12-05T10:00:00" too and
/// silently applies the SERVER's time zone, so the stored instant would depend on where the API
/// runs. Such values are rejected instead (400, field-level error). Writing is unchanged.
/// </summary>
public sealed partial class DateTimeOffsetRequiringOffsetConverter : JsonConverter<DateTimeOffset>
{
    public override DateTimeOffset Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String
            && ExplicitOffset().IsMatch(reader.GetString()!)
            && reader.TryGetDateTimeOffset(out var value))
        {
            return value;
        }

        throw new JsonException("Expected an ISO 8601 date and time with a UTC offset, e.g. 2026-12-05T09:00:00Z.");
    }

    public override void Write(Utf8JsonWriter writer, DateTimeOffset value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value);

    /// <summary>Ends with "Z" or a "+hh:mm" / "-hh:mm" offset.</summary>
    [GeneratedRegex(@"(Z|[+-]\d{2}:\d{2})$", RegexOptions.IgnoreCase)]
    private static partial Regex ExplicitOffset();
}
