using System.Text.Json;

namespace LeadManagement.Api.Serialization;

/// <summary>
/// Maps enum members to the API's wire format and back: LeadStatus.InProgress &lt;-&gt; "in_progress".
/// Uses the same naming policy as the JSON enum converter, so query strings and JSON bodies
/// always agree. Matching is case-insensitive.
/// </summary>
public static class EnumWireNames<TEnum> where TEnum : struct, Enum
{
    private static readonly Dictionary<string, TEnum> MembersByWireName = Enum.GetValues<TEnum>()
        .ToDictionary(member => ApiJson.EnumNamingPolicy.ConvertName(member.ToString()), member => member, StringComparer.OrdinalIgnoreCase);

    /// <summary>Comma separated list used in validation messages, e.g. "new, in_progress, won, lost".</summary>
    public static string AllowedValues { get; } = string.Join(", ", MembersByWireName.Keys);

    public static bool TryParse(string? value, out TEnum member) =>
        MembersByWireName.TryGetValue(value?.Trim() ?? string.Empty, out member);
}
