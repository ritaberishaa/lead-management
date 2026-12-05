using LeadManagement.Core.Entities;

namespace LeadManagement.Core.Contracts;

/// <summary>
/// Validated values for creating or updating a lead. Id and CreatedAt are deliberately
/// absent: the server owns them.
/// </summary>
public sealed record LeadInput(
    string FullName,
    string Email,
    string Phone,
    LeadSource Source,
    LeadStatus Status,
    int? AdvisorId,
    DateTimeOffset? NextFollowUpAt,
    decimal Value);
