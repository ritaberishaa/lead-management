using LeadManagement.Core.Rules;

namespace LeadManagement.Tests.Unit;

public sealed class ContactNormalizerTests
{
    [Theory]
    [InlineData("+383 44 123 456")]
    [InlineData("00383 44 123 456")]
    [InlineData("044-123-456")]
    [InlineData("044/123/456")]
    [InlineData("(044) 123.456")]
    [InlineData("+383 (44) 123-456")]
    [InlineData("38344123456")]
    public void NormalizePhone_treats_local_and_international_Kosovo_formats_as_the_same_number(string phone)
    {
        Assert.Equal("38344123456", ContactNormalizer.NormalizePhone(phone));
    }

    [Theory]
    [InlineData("+49 30 1234567", "49301234567")]      // "+" international prefix is dropped
    [InlineData("0049 30 1234567", "49301234567")]     // "00" international prefix is dropped
    [InlineData("phone: 049 222 333", "38349222333")]  // letters and punctuation are ignored
    public void NormalizePhone_handles_other_prefixes_and_noise(string phone, string expected)
    {
        Assert.Equal(expected, ContactNormalizer.NormalizePhone(phone));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("no digits")]
    public void NormalizePhone_returns_empty_string_when_there_are_no_digits(string? phone)
    {
        Assert.Equal(string.Empty, ContactNormalizer.NormalizePhone(phone));
    }

    [Theory]
    [InlineData("luan.gashi@email.com", "luan.gashi@email.com")]
    [InlineData("LUAN.GASHI@email.com", "luan.gashi@email.com")]
    [InlineData("  Luan.Gashi@Email.COM  ", "luan.gashi@email.com")]
    [InlineData(null, "")]
    [InlineData("   ", "")]
    public void NormalizeEmail_trims_and_lowercases(string? email, string expected)
    {
        Assert.Equal(expected, ContactNormalizer.NormalizeEmail(email));
    }

    [Theory]
    [InlineData("ËLIRA ÇEKU", "ëlira çeku")]
    [InlineData("  Gëzim  ", "gëzim")]
    [InlineData("E\u0308LIRA", "ëlira")]          // decomposed "Ë" (NFD) becomes the single character "ë"
    [InlineData("Luan Gashi", "luan gashi")]
    [InlineData(null, "")]
    [InlineData("   ", "")]
    public void NormalizeForSearch_trims_composes_and_lowercases_with_unicode_rules(string? text, string expected)
    {
        Assert.Equal(expected, ContactNormalizer.NormalizeForSearch(text));
    }
}
