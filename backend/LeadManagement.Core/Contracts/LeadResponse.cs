using LeadManagement.Core.Entities;

namespace LeadManagement.Core.Contracts;

/// <summary>A lead as returned by the API, including server-computed fields.</summary>
/// <param name="Version">Concurrency version. Send it back unchanged in PUT /api/leads/{id}.</param>
/// <param name="AdvisorName">Name of the assigned advisor, or null when the lead is unassigned.</param>
/// <param name="Priority">Computed from value and status (see LeadPriorityCalculator).</param>
/// <param name="IsOverdue">True when the follow-up date has passed and the lead is still open.</param>
/// <param name="IsPossibleDuplicate">True when another lead shares the normalized email or phone.</param>
public sealed record LeadResponse(
    int Id,
    string FullName,
    string Email,
    string Phone,
    LeadSource Source,
    LeadStatus Status,
    int? AdvisorId,
    string? AdvisorName,
    DateTimeOffset CreatedAt,
    DateTimeOffset? NextFollowUpAt,
    decimal Value,
    int Version,
    LeadPriority Priority,
    bool IsOverdue,
    bool IsPossibleDuplicate);
