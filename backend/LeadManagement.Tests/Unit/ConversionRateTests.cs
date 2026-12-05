using LeadManagement.Core.Rules;

namespace LeadManagement.Tests.Unit;

public sealed class ConversionRateTests
{
    [Fact]
    public void Returns_zero_when_no_lead_is_closed()
    {
        Assert.Equal(0m, ConversionRate.Calculate(wonLeads: 0, lostLeads: 0));
    }

    [Theory]
    [InlineData(1, 1, 50)]
    [InlineData(1, 0, 100)]
    [InlineData(0, 4, 0)]
    [InlineData(1, 2, 33.33)]
    [InlineData(2, 1, 66.67)]
    [InlineData(1, 799, 0.13)] // 0.125 exactly: midpoint rounds away from zero
    public void Is_won_divided_by_closed_times_100_rounded_to_two_decimals(int won, int lost, decimal expected)
    {
        Assert.Equal(expected, ConversionRate.Calculate(won, lost));
    }

    [Fact]
    public void Rejects_negative_counts()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => ConversionRate.Calculate(-1, 1));
    }
}
