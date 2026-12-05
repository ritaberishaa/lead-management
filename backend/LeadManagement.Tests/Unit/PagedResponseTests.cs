using LeadManagement.Core.Contracts;

namespace LeadManagement.Tests.Unit;

public sealed class PagedResponseTests
{
    [Theory]
    [InlineData(0, 20, 0)]
    [InlineData(1, 20, 1)]
    [InlineData(20, 20, 1)]
    [InlineData(21, 20, 2)]
    [InlineData(int.MaxValue, 1, int.MaxValue)]
    [InlineData(int.MaxValue, 100, 21_474_837)] // totalCount + pageSize - 1 would overflow here
    [InlineData(int.MaxValue - 1, 100, 21_474_837)]
    public void TotalPages_rounds_up_without_overflowing(int totalCount, int pageSize, int expectedPages)
    {
        var page = PagedResponse<int>.Create([], 1, pageSize, totalCount);

        Assert.Equal(expectedPages, page.TotalPages);
    }
}
