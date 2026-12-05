namespace LeadManagement.Core.Contracts;

/// <param name="OverdueFollowUps">Open leads whose follow-up date has passed (same rule as the lead isOverdue flag).</param>
/// <param name="ConversionRate">won / (won + lost) * 100, rounded to two decimals; 0 when no lead is closed.</param>
/// <param name="PossibleDuplicates">Leads that share a normalized email or phone with at least one other lead.</param>
/// <param name="UnassignedLeads">Leads without an advisor (these are not part of advisor performance).</param>
public sealed record DashboardStatsResponse(
    int TotalLeads,
    int NewLeads,
    int InProgressLeads,
    int WonLeads,
    int LostLeads,
    int OverdueFollowUps,
    decimal ConversionRate,
    int PossibleDuplicates,
    int UnassignedLeads);
