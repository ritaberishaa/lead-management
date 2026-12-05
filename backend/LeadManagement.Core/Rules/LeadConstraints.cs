namespace LeadManagement.Core.Rules;

/// <summary>Field limits shared by request validation and the database schema.</summary>
public static class LeadConstraints
{
    public const int FullNameMinLength = 3;
    public const int FullNameMaxLength = 200;
    public const int EmailMaxLength = 254;
    public const int PhoneMaxLength = 50;
    public const int PhoneMinDigits = 6;
    public const decimal MinValue = 0m;
    public const decimal MaxValue = 999_999_999.99m;
    public const int ValueDecimalPlaces = 2;
}
