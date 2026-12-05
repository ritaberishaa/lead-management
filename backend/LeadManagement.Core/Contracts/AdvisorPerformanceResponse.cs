namespace LeadManagement.Core.Contracts;

/// <summary>Performance of one advisor. Unassigned leads are not attributed to any advisor.</summary>
/// <param name="ConversionRate">won / (won + lost) * 100, rounded to two decimals; 0 when no lead is closed.</param>
/// <param name="WonValue">Sum of the value of the advisor's won leads.</param>
public sealed record AdvisorPerformanceResponse(
    int AdvisorId,
    string AdvisorName,
    int TotalLeads,
    int WonLeads,
    int LostLeads,
    decimal ConversionRate,
    decimal WonValue);
