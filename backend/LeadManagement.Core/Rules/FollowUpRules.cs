using System.Linq.Expressions;
using LeadManagement.Core.Entities;

namespace LeadManagement.Core.Rules;

/// <summary>
/// The overdue follow-up rule. A lead is overdue when its next follow-up is set and in
/// the past, and the lead is not closed (Won or Lost).
/// </summary>
/// <remarks>
/// The rule is written twice, side by side, on purpose:
/// <see cref="IsOverdue"/> evaluates one lead in memory (the isOverdue flag on API items),
/// <see cref="IsOverdueExpression"/> is an expression tree EF Core translates to SQL
/// (the dashboard count and the overdue filter), so counting never loads leads into memory.
/// A unit test evaluates both over the same cases to guarantee they never drift apart.
/// "now" is always passed in (from an injected TimeProvider), never read from the system clock.
/// </remarks>
public static class FollowUpRules
{
    public static bool IsClosed(LeadStatus status) => status is LeadStatus.Won or LeadStatus.Lost;

    public static bool IsOverdue(LeadStatus status, DateTimeOffset? nextFollowUpAt, DateTimeOffset now) =>
        nextFollowUpAt is { } followUpAt
        && followUpAt < now
        && !IsClosed(status);

    public static Expression<Func<Lead, bool>> IsOverdueExpression(DateTimeOffset now) =>
        lead => lead.NextFollowUpAt != null
                && lead.NextFollowUpAt < now
                && lead.Status != LeadStatus.Won
                && lead.Status != LeadStatus.Lost;
}
