using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;

namespace LeadManagement.Tests.Unit;

public sealed class LeadStatusTransitionRulesTests
{
    [Theory]
    [InlineData(LeadStatus.New, LeadStatus.New, true)]
    [InlineData(LeadStatus.New, LeadStatus.InProgress, true)]
    [InlineData(LeadStatus.New, LeadStatus.Won, true)]
    [InlineData(LeadStatus.New, LeadStatus.Lost, true)]
    [InlineData(LeadStatus.InProgress, LeadStatus.New, true)]
    [InlineData(LeadStatus.InProgress, LeadStatus.InProgress, true)]
    [InlineData(LeadStatus.InProgress, LeadStatus.Won, true)]
    [InlineData(LeadStatus.InProgress, LeadStatus.Lost, true)]
    [InlineData(LeadStatus.Won, LeadStatus.New, false)]
    [InlineData(LeadStatus.Won, LeadStatus.InProgress, true)]
    [InlineData(LeadStatus.Won, LeadStatus.Won, true)]
    [InlineData(LeadStatus.Won, LeadStatus.Lost, true)]
    [InlineData(LeadStatus.Lost, LeadStatus.New, false)]
    [InlineData(LeadStatus.Lost, LeadStatus.InProgress, true)]
    [InlineData(LeadStatus.Lost, LeadStatus.Won, true)]
    [InlineData(LeadStatus.Lost, LeadStatus.Lost, true)]
    public void Only_closed_to_new_transitions_are_rejected(LeadStatus current, LeadStatus requested, bool allowed) =>
        Assert.Equal(allowed, LeadStatusTransitionRules.CanTransition(current, requested));
}
