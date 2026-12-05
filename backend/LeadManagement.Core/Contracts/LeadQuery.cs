using LeadManagement.Core.Entities;

namespace LeadManagement.Core.Contracts;

public enum LeadSortField
{
    CreatedAt,
    Value,
    NextFollowUpAt
}

public enum SortDirection
{
    Asc,
    Desc
}

/// <summary>Validated, typed criteria for searching, filtering, sorting and paging leads.</summary>
public sealed record LeadQuery
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;

    public string? Search { get; init; }
    public LeadStatus? Status { get; init; }
    public LeadSource? Source { get; init; }
    public int? AdvisorId { get; init; }
    public bool UnassignedOnly { get; init; }
    public bool OverdueOnly { get; init; }
    public bool PossibleDuplicatesOnly { get; init; }
    public LeadSortField SortBy { get; init; } = LeadSortField.CreatedAt;
    public SortDirection SortDirection { get; init; } = SortDirection.Desc;
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = DefaultPageSize;
}
