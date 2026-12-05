using LeadManagement.Core.Rules;

namespace LeadManagement.Core.Entities;

public class Lead
{
    private string _fullName = string.Empty;
    private string _email = string.Empty;
    private string _phone = string.Empty;

    public int Id { get; set; }

    public string FullName
    {
        get => _fullName;
        set
        {
            _fullName = value;
            NormalizedFullName = ContactNormalizer.NormalizeForSearch(value);
        }
    }

    public string Email
    {
        get => _email;
        set
        {
            _email = value;
            NormalizedEmail = ContactNormalizer.NormalizeEmail(value);
        }
    }

    public string Phone
    {
        get => _phone;
        set
        {
            _phone = value;
            NormalizedPhone = ContactNormalizer.NormalizePhone(value);
        }
    }

    public LeadSource Source { get; set; }
    public LeadStatus Status { get; set; }
    public int? AdvisorId { get; set; }
    public Advisor? Advisor { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? NextFollowUpAt { get; set; }
    public decimal Value { get; set; }

    /// <summary>
    /// Optimistic concurrency token: starts at 1 and goes up by one on every update. An update
    /// must send the version it was based on; a stale version means someone else saved first.
    /// </summary>
    public int Version { get; set; } = 1;

    /// <summary>
    /// Derived from <see cref="FullName"/> whenever it is set: lowercased with full Unicode rules
    /// (SQLite's LIKE and lower() only handle A-Z), so name search is case-insensitive for "Ë" and "Ç" too.
    /// </summary>
    public string NormalizedFullName { get; private set; } = string.Empty;

    /// <summary>
    /// Derived from <see cref="Email"/> whenever it is set. Persisted and indexed so that
    /// duplicate detection is an index lookup instead of a scan over every lead.
    /// </summary>
    public string NormalizedEmail { get; private set; } = string.Empty;

    /// <summary>Derived from <see cref="Phone"/> whenever it is set. See <see cref="NormalizedEmail"/>.</summary>
    public string NormalizedPhone { get; private set; } = string.Empty;
}
