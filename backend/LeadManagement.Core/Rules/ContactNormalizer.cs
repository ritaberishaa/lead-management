using System.Text;

namespace LeadManagement.Core.Rules;

/// <summary>
/// Normalizes contact details so that differently formatted values for the same
/// person compare as equal (used for duplicate detection, search and phone validation).
/// </summary>
public static class ContactNormalizer
{
    private const string KosovoCountryCode = "383";

    /// <summary>
    /// Text used for case-insensitive search: trimmed, Unicode NFC form (so "ë" typed as "e" plus a
    /// combining diaeresis equals the single character "ë"), lowercased with invariant culture rules
    /// ("Ë" -> "ë", "Ç" -> "ç"). Applied to stored names and to the search term alike.
    /// </summary>
    public static string NormalizeForSearch(string? text) =>
        string.IsNullOrWhiteSpace(text) ? string.Empty : text.Trim().Normalize(NormalizationForm.FormC).ToLowerInvariant();

    /// <summary>Trims and lowercases an email address.</summary>
    public static string NormalizeEmail(string? email) =>
        string.IsNullOrWhiteSpace(email) ? string.Empty : email.Trim().ToLowerInvariant();

    /// <summary>
    /// Reduces a phone number to digits in international form without a prefix:
    /// "+383 44 123 456", "00383 44 123 456", "044-123-456" and "044/123/456" all become "38344123456".
    /// </summary>
    /// <remarks>
    /// 1. Keep digits only ("+", spaces, dashes, slashes, brackets are dropped).
    /// 2. A leading international "00" is dropped ("+" was already dropped in step 1).
    /// 3. Otherwise a single leading "0" is a Kosovo trunk prefix and becomes "383".
    /// </remarks>
    public static string NormalizePhone(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone))
        {
            return string.Empty;
        }

        var digits = new StringBuilder(phone.Length);
        foreach (var character in phone)
        {
            if (char.IsAsciiDigit(character))
            {
                digits.Append(character);
            }
        }

        var normalized = digits.ToString();

        if (normalized.StartsWith("00", StringComparison.Ordinal))
        {
            return normalized[2..];
        }

        if (normalized.StartsWith('0'))
        {
            return KosovoCountryCode + normalized[1..];
        }

        return normalized;
    }
}
