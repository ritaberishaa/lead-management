using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using Microsoft.Extensions.Time.Testing;

namespace LeadManagement.Tests.Unit;

public sealed class FollowUpRulesTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-12-04T12:00:00Z");

    private readonly FakeTimeProvider _clock = new(Now);

    [Theory]
    [InlineData(LeadStatus.New)]
    [InlineData(LeadStatus.InProgress)]
    public void Open_lead_with_a_past_follow_up_is_overdue(LeadStatus status)
    {
        var followUp = _clock.GetUtcNow().AddDays(-1);

        Assert.True(FollowUpRules.IsOverdue(status, followUp, _clock.GetUtcNow()));
    }

    [Theory]
    [InlineData(LeadStatus.Won)]
    [InlineData(LeadStatus.Lost)]
    public void Closed_lead_is_never_overdue(LeadStatus status)
    {
        var followUp = _clock.GetUtcNow().AddYears(-1);

        Assert.False(FollowUpRules.IsOverdue(status, followUp, _clock.GetUtcNow()));
    }

    [Fact]
    public void Lead_without_a_follow_up_is_not_overdue()
    {
        Assert.False(FollowUpRules.IsOverdue(LeadStatus.New, null, _clock.GetUtcNow()));
    }

    [Fact]
    public void Follow_up_exactly_now_is_not_yet_overdue_but_one_tick_earlier_is()
    {
        var now = _clock.GetUtcNow();

        Assert.False(FollowUpRules.IsOverdue(LeadStatus.New, now, now));
        Assert.True(FollowUpRules.IsOverdue(LeadStatus.New, now.AddTicks(-1), now));
    }

    [Fact]
    public void Future_follow_up_becomes_overdue_once_the_clock_passes_it()
    {
        var followUp = _clock.GetUtcNow().AddHours(2);
        Assert.False(FollowUpRules.IsOverdue(LeadStatus.InProgress, followUp, _clock.GetUtcNow()));

        _clock.Advance(TimeSpan.FromHours(3));

        Assert.True(FollowUpRules.IsOverdue(LeadStatus.InProgress, followUp, _clock.GetUtcNow()));
    }

    [Fact]
    public void Comparison_uses_the_instant_not_the_local_clock_time()
    {
        // 13:30 in UTC+02:00 is 11:30 UTC, i.e. before 12:00 UTC.
        var followUp = DateTimeOffset.Parse("2026-12-04T13:30:00+02:00");

        Assert.True(FollowUpRules.IsOverdue(LeadStatus.New, followUp, Now));
    }

    /// <summary>
    /// The SQL expression (dashboard count, overdue filter) and the in-memory function
    /// (isOverdue flag) must agree for every status and every position relative to "now".
    /// </summary>
    [Fact]
    public void Expression_used_for_SQL_agrees_with_in_memory_rule()
    {
        var expression = FollowUpRules.IsOverdueExpression(Now).Compile();
        DateTimeOffset?[] followUps = [null, Now.AddDays(-30), Now.AddTicks(-1), Now, Now.AddTicks(1), Now.AddDays(30)];

        foreach (var status in Enum.GetValues<LeadStatus>())
        {
            foreach (var followUp in followUps)
            {
                var lead = new Lead { Status = status, NextFollowUpAt = followUp };

                Assert.Equal(
                    FollowUpRules.IsOverdue(status, followUp, Now),
                    expression(lead));
            }
        }
    }
}
