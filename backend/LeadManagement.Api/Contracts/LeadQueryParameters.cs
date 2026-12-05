using LeadManagement.Api.Serialization;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Api.Contracts;

/// <summary>
/// The query string of GET /api/leads exactly as the client sent it. Enum-like values arrive
/// as strings so invalid input produces a clear validation message (see
/// <see cref="Validation.LeadQueryParametersValidator"/>); <see cref="ToLeadQuery"/> then
/// turns the validated values into a typed <see cref="LeadQuery"/>.
/// </summary>
public sealed record LeadQueryParameters
{
    public static readonly IReadOnlyDictionary<string, LeadSortField> SortFields =
        new Dictionary<string, LeadSortField>(StringComparer.OrdinalIgnoreCase)
        {
            ["createdAt"] = LeadSortField.CreatedAt,
            ["value"] = LeadSortField.Value,
            ["nextFollowUpAt"] = LeadSortField.NextFollowUpAt
        };

    public static readonly IReadOnlyDictionary<string, SortDirection> SortDirections =
        new Dictionary<string, SortDirection>(StringComparer.OrdinalIgnoreCase)
        {
            ["asc"] = Core.Contracts.SortDirection.Asc,
            ["desc"] = Core.Contracts.SortDirection.Desc
        };

    /// <summary>Case-insensitive text matched against full name, email and phone (max 100 characters).</summary>
    [FromQuery(Name = "search")]
    public string? Search { get; init; }

    /// <summary>Only leads with this status: new, in_progress, won or lost.</summary>
    [FromQuery(Name = "status")]
    public string? Status { get; init; }

    /// <summary>Only leads from this source: website, facebook, google or referral.</summary>
    [FromQuery(Name = "source")]
    public string? Source { get; init; }

    /// <summary>Only leads assigned to this advisor.</summary>
    [FromQuery(Name = "advisorId")]
    public int? AdvisorId { get; init; }

    /// <summary>true = only leads without an advisor. Cannot be combined with advisorId.</summary>
    [FromQuery(Name = "unassigned")]
    public bool? Unassigned { get; init; }

    /// <summary>true = only leads with an overdue follow-up.</summary>
    [FromQuery(Name = "overdue")]
    public bool? Overdue { get; init; }

    /// <summary>true = only leads flagged as possible duplicates.</summary>
    [FromQuery(Name = "duplicates")]
    public bool? Duplicates { get; init; }

    /// <summary>createdAt (default), value or nextFollowUpAt (leads without a follow-up last).</summary>
    [FromQuery(Name = "sortBy")]
    public string? SortBy { get; init; }

    /// <summary>asc or desc (default).</summary>
    [FromQuery(Name = "sortDirection")]
    public string? SortDirection { get; init; }

    /// <summary>Page number, starting from 1 (default 1).</summary>
    [FromQuery(Name = "page")]
    public int? Page { get; init; }

    /// <summary>Items per page, 1 to 100 (default 20).</summary>
    [FromQuery(Name = "pageSize")]
    public int? PageSize { get; init; }

    public LeadQuery ToLeadQuery() => new()
    {
        Search = string.IsNullOrWhiteSpace(Search) ? null : Search.Trim(),
        Status = EnumWireNames<LeadStatus>.TryParse(Status, out var status) ? status : null,
        Source = EnumWireNames<LeadSource>.TryParse(Source, out var source) ? source : null,
        AdvisorId = AdvisorId,
        UnassignedOnly = Unassigned == true,
        OverdueOnly = Overdue == true,
        PossibleDuplicatesOnly = Duplicates == true,
        SortBy = SortBy is not null && SortFields.TryGetValue(SortBy, out var sortBy) ? sortBy : LeadSortField.CreatedAt,
        SortDirection = SortDirection is not null && SortDirections.TryGetValue(SortDirection, out var direction)
            ? direction
            : Core.Contracts.SortDirection.Desc,
        Page = Page ?? 1,
        PageSize = PageSize ?? LeadQuery.DefaultPageSize
    };
}
