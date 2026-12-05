using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;

namespace LeadManagement.Tests.Unit;

public sealed class LeadPriorityCalculatorTests
{
    [Theory]
    // High: value >= 5,000 AND the lead is open
    [InlineData(5000, LeadStatus.New, LeadPriority.High)]
    [InlineData(5000, LeadStatus.InProgress, LeadPriority.High)]
    [InlineData(250000, LeadStatus.New, LeadPriority.High)]
    // Just below the High threshold
    [InlineData(4999.99, LeadStatus.New, LeadPriority.Medium)]
    // A closed lead is never High, however valuable: it falls through to Medium
    [InlineData(7200, LeadStatus.Won, LeadPriority.Medium)]
    [InlineData(5000, LeadStatus.Lost, LeadPriority.Medium)]
    // Medium threshold boundaries
    [InlineData(1000, LeadStatus.New, LeadPriority.Medium)]
    [InlineData(1000, LeadStatus.Lost, LeadPriority.Medium)]
    [InlineData(999.99, LeadStatus.InProgress, LeadPriority.Low)]
    [InlineData(900, LeadStatus.Lost, LeadPriority.Low)]
    [InlineData(0, LeadStatus.New, LeadPriority.Low)]
    public void Calculate_applies_the_rules_in_order(decimal value, LeadStatus status, LeadPriority expected)
    {
        Assert.Equal(expected, LeadPriorityCalculator.Calculate(value, status));
    }
}
