using System.Runtime.CompilerServices;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;

namespace LeadManagement.Api.Contracts;

/// <summary>
/// Body of POST /api/leads and PUT /api/leads/{id}. Id and createdAt are not accepted: the
/// server sets them. Every field is nullable so that a missing field is reported as
/// "required" by validation instead of silently defaulting (e.g. a missing value becoming 0).
/// </summary>
public sealed record SaveLeadRequest
{
    /// <summary>Required, 3-200 characters.</summary>
    /// <example>Luan Gashi</example>
    public string? FullName { get; init; }

    /// <summary>Required, valid email format.</summary>
    /// <example>luan.gashi@email.com</example>
    public string? Email { get; init; }

    /// <summary>Required, at least 6 digits after normalization.</summary>
    /// <example>+383 44 123 456</example>
    public string? Phone { get; init; }

    /// <summary>Required: website, facebook, google or referral.</summary>
    public LeadSource? Source { get; init; }

    /// <summary>Required: new, in_progress, won or lost.</summary>
    public LeadStatus? Status { get; init; }

    /// <summary>Optional. When set, the advisor must exist.</summary>
    public int? AdvisorId { get; init; }

    /// <summary>Optional date and time, ISO 8601 with a UTC offset ("2026-12-05T09:00:00Z" or "...+01:00"). Stored in UTC.</summary>
    public DateTimeOffset? NextFollowUpAt { get; init; }

    /// <summary>Required, 0 or more, at most two decimal places.</summary>
    /// <example>3500</example>
    public decimal? Value { get; init; }

    /// <summary>
    /// Update only (required there, ignored on create): the version of the lead the client read.
    /// If the lead was saved again since then, the update is rejected with 409 Conflict.
    /// </summary>
    /// <example>1</example>
    public int? Version { get; init; }

    /// <summary>Converts a request that passed <see cref="Validation.SaveLeadRequestValidator"/>.</summary>
    public LeadInput ToLeadInput() => new(
        Required(FullName),
        Required(Email),
        Required(Phone),
        Required(Source),
        Required(Status),
        AdvisorId,
        NextFollowUpAt,
        Required(Value));

    private static T Required<T>(T? value, [CallerArgumentExpression(nameof(value))] string? name = null)
        where T : class =>
        value ?? throw new InvalidOperationException($"{name} is missing: validate the request before mapping it.");

    private static T Required<T>(T? value, [CallerArgumentExpression(nameof(value))] string? name = null)
        where T : struct =>
        value ?? throw new InvalidOperationException($"{name} is missing: validate the request before mapping it.");
}
