using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace LeadManagement.Infrastructure.Persistence.Converters;

/// <summary>
/// Stores money as an INTEGER number of cents (5200.50 is stored as 520050). Integers are exact,
/// and SQLite sorts, compares and SUMs them natively. Request validation limits values to two
/// decimal places, so the conversion never loses information.
/// </summary>
public sealed class DecimalToCentsConverter() : ValueConverter<decimal, long>(
    value => decimal.ToInt64(decimal.Round(value * 100m, 0, MidpointRounding.AwayFromZero)),
    cents => cents / 100m);
