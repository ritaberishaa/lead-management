using LeadManagement.Core.Entities;

namespace LeadManagement.Core.Rules;

public static class LeadPriorityCalculator
{
    public const decimal HighPriorityThreshold = 5_000m;
    public const decimal MediumPriorityThreshold = 1_000m;

    /// <summary>
    /// Rules are applied in order:
    /// High   - value &gt;= 5,000 and the lead is still open (New or InProgress).
    /// Medium - value &gt;= 1,000 and the High rule did not apply (so a closed 7,200 lead is Medium).
    /// Low    - everything else.
    /// </summary>
    public static LeadPriority Calculate(decimal value, LeadStatus status)
    {
        var isOpen = status is LeadStatus.New or LeadStatus.InProgress;

        if (value >= HighPriorityThreshold && isOpen)
        {
            return LeadPriority.High;
        }

        if (value >= MediumPriorityThreshold)
        {
            return LeadPriority.Medium;
        }

        return LeadPriority.Low;
    }
}
