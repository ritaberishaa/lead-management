namespace LeadManagement.Core.Rules;

public static class ConversionRate
{
    /// <summary>
    /// won / (won + lost) * 100, rounded to two decimal places.
    /// Returns 0 (not an error, not NaN) when there are no closed leads.
    /// </summary>
    public static decimal Calculate(int wonLeads, int lostLeads)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(wonLeads);
        ArgumentOutOfRangeException.ThrowIfNegative(lostLeads);

        var closedLeads = wonLeads + lostLeads;
        if (closedLeads == 0)
        {
            return 0m;
        }

        var rate = (decimal)wonLeads / closedLeads * 100m;
        return Math.Round(rate, 2, MidpointRounding.AwayFromZero);
    }
}
