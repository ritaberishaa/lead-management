using System.Globalization;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace LeadManagement.Infrastructure.Persistence.Converters;

/// <summary>
/// Stores a DateTimeOffset as fixed-width UTC ISO-8601 text, e.g. "2026-05-10T09:00:00.0000000Z".
/// Every value is converted to UTC first, so plain text comparison in SQLite is chronological:
/// "&lt;", "&gt;" and ORDER BY work in SQL, can use an index, and the column stays human-readable.
/// </summary>
public sealed class UtcDateTimeOffsetToStringConverter() : ValueConverter<DateTimeOffset, string>(
    value => ToProvider(value),
    stored => FromProvider(stored))
{
    private const string Format = "yyyy-MM-dd'T'HH:mm:ss.fffffff'Z'";

    private static string ToProvider(DateTimeOffset value) =>
        value.UtcDateTime.ToString(Format, CultureInfo.InvariantCulture);

    private static DateTimeOffset FromProvider(string stored) =>
        new(DateTime.ParseExact(stored, Format, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal), TimeSpan.Zero);
}
