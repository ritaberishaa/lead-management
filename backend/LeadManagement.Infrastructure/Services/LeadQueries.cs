using System.Linq.Expressions;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using Microsoft.EntityFrameworkCore;

namespace LeadManagement.Infrastructure.Services;

/// <summary>
/// Query building blocks shared by the lead list, lead details and the dashboard,
/// so every endpoint computes the derived lead fields the same way.
/// </summary>
internal static class LeadQueries
{
    /// <summary>
    /// A lead is a possible duplicate when ANOTHER lead (different id) has the same normalized
    /// email or the same normalized phone. An empty normalized value means "unknown" and never
    /// matches (validation and a CHECK constraint already prevent storing one; this keeps the
    /// rule correct on its own and identical to the frontend). Translates to two correlated
    /// EXISTS sub-queries, each answered by an index seek on NormalizedEmail / NormalizedPhone,
    /// so the check always covers the whole table without loading it.
    /// </summary>
    public static Expression<Func<Lead, bool>> HasPossibleDuplicate(IQueryable<Lead> allLeads) =>
        lead => (lead.NormalizedEmail != ""
                 && allLeads.Any(other => other.Id != lead.Id && other.NormalizedEmail == lead.NormalizedEmail))
                || (lead.NormalizedPhone != ""
                    && allLeads.Any(other => other.Id != lead.Id && other.NormalizedPhone == lead.NormalizedPhone));

    /// <summary>
    /// Projects leads to API responses. Columns, the advisor name and the duplicate flag come
    /// from SQL. Priority and isOverdue are computed from the fetched columns with the pure
    /// business-rule functions, which EF Core runs in memory for each returned row (this is the
    /// final projection, so only the current page is affected).
    /// </summary>
    public static IQueryable<LeadResponse> SelectResponses(
        this IQueryable<Lead> leads,
        IQueryable<Lead> allLeads,
        DateTimeOffset now) =>
        leads.Select(lead => new LeadResponse(
            lead.Id,
            lead.FullName,
            lead.Email,
            lead.Phone,
            lead.Source,
            lead.Status,
            lead.AdvisorId,
            lead.Advisor != null ? lead.Advisor.FullName : null,
            lead.CreatedAt,
            lead.NextFollowUpAt,
            lead.Value,
            lead.Version,
            LeadPriorityCalculator.Calculate(lead.Value, lead.Status),
            FollowUpRules.IsOverdue(lead.Status, lead.NextFollowUpAt, now),
            // Same rule as HasPossibleDuplicate. It is repeated here because an expression
            // cannot be invoked inside a projection; tests assert both agree.
            (lead.NormalizedEmail != ""
             && allLeads.Any(other => other.Id != lead.Id && other.NormalizedEmail == lead.NormalizedEmail))
            || (lead.NormalizedPhone != ""
                && allLeads.Any(other => other.Id != lead.Id && other.NormalizedPhone == lead.NormalizedPhone))));

    public static IQueryable<Lead> ApplyFilters(
        this IQueryable<Lead> leads,
        LeadQuery query,
        IQueryable<Lead> allLeads,
        DateTimeOffset now)
    {
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            leads = leads.Where(SearchPredicate(query.Search));
        }

        if (query.Status is { } status)
        {
            leads = leads.Where(lead => lead.Status == status);
        }

        if (query.Source is { } source)
        {
            leads = leads.Where(lead => lead.Source == source);
        }

        if (query.UnassignedOnly)
        {
            leads = leads.Where(lead => lead.AdvisorId == null);
        }
        else if (query.AdvisorId is { } advisorId)
        {
            leads = leads.Where(lead => lead.AdvisorId == advisorId);
        }

        if (query.OverdueOnly)
        {
            leads = leads.Where(FollowUpRules.IsOverdueExpression(now));
        }

        if (query.PossibleDuplicatesOnly)
        {
            leads = leads.Where(HasPossibleDuplicate(allLeads));
        }

        return leads;
    }

    /// <summary>
    /// Sorts by the requested field and always adds Id as a tie-breaker, so the order is
    /// deterministic: while the data does not change, rows with equal dates/values cannot appear
    /// on two pages or on none. (Offset paging cannot promise this if leads are added or edited
    /// between two page requests.)
    /// </summary>
    public static IQueryable<Lead> ApplySorting(this IQueryable<Lead> leads, LeadQuery query) =>
        (query.SortBy, query.SortDirection) switch
        {
            (LeadSortField.Value, SortDirection.Asc) => leads.OrderBy(lead => lead.Value).ThenBy(lead => lead.Id),
            (LeadSortField.Value, SortDirection.Desc) => leads.OrderByDescending(lead => lead.Value).ThenByDescending(lead => lead.Id),
            (LeadSortField.CreatedAt, SortDirection.Asc) => leads.OrderBy(lead => lead.CreatedAt).ThenBy(lead => lead.Id),
            // Leads without a follow-up date always come last, in both directions.
            (LeadSortField.NextFollowUpAt, SortDirection.Asc) => leads
                .OrderBy(lead => lead.NextFollowUpAt == null).ThenBy(lead => lead.NextFollowUpAt).ThenBy(lead => lead.Id),
            (LeadSortField.NextFollowUpAt, SortDirection.Desc) => leads
                .OrderBy(lead => lead.NextFollowUpAt == null).ThenByDescending(lead => lead.NextFollowUpAt).ThenByDescending(lead => lead.Id),
            _ => leads.OrderByDescending(lead => lead.CreatedAt).ThenByDescending(lead => lead.Id)
        };

    /// <summary>
    /// Case-insensitive "contains" match on name, email or phone, evaluated by SQLite.
    /// SQLite's LIKE only ignores case for A-Z, so the term is normalized the same way as the
    /// stored NormalizedFullName / NormalizedEmail columns (Unicode lowercase) and compared with
    /// those: "ËLIRA" finds "Ëlira" and "çeku" finds "Çeku". When the term contains at least 3
    /// digits it is also matched against the normalized phone, so "044 123" finds "+383 44 123 456".
    /// A "contains" match cannot use an index: this is one scan of the table (see README, "Database indexing strategy").
    /// </summary>
    private static Expression<Func<Lead, bool>> SearchPredicate(string search)
    {
        const string escapeCharacter = "\\";
        var term = ContactNormalizer.NormalizeForSearch(search);
        var pattern = $"%{EscapeLikePattern(term)}%";

        if (term.Count(char.IsAsciiDigit) < 3)
        {
            return lead => EF.Functions.Like(lead.NormalizedFullName, pattern, escapeCharacter)
                           || EF.Functions.Like(lead.NormalizedEmail, pattern, escapeCharacter)
                           || EF.Functions.Like(lead.Phone, pattern, escapeCharacter);
        }

        var normalizedPhone = ContactNormalizer.NormalizePhone(term);
        return lead => EF.Functions.Like(lead.NormalizedFullName, pattern, escapeCharacter)
                       || EF.Functions.Like(lead.NormalizedEmail, pattern, escapeCharacter)
                       || EF.Functions.Like(lead.Phone, pattern, escapeCharacter)
                       || lead.NormalizedPhone.Contains(normalizedPhone);
    }

    /// <summary>Makes user input literal inside a LIKE pattern ("50%" must not mean "50 followed by anything").</summary>
    private static string EscapeLikePattern(string value) =>
        value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
