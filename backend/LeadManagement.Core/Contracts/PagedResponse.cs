namespace LeadManagement.Core.Contracts;

public sealed record PagedResponse<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages)
{
    public static PagedResponse<T> Create(IReadOnlyList<T> items, int page, int pageSize, int totalCount) =>
        new(items, page, pageSize, totalCount, TotalPagesFor(totalCount, pageSize));

    /// <summary>
    /// Rounds up without computing totalCount + pageSize - 1, which could exceed int.MaxValue.
    /// </summary>
    private static int TotalPagesFor(int totalCount, int pageSize) =>
        totalCount / pageSize + (totalCount % pageSize == 0 ? 0 : 1);
}
