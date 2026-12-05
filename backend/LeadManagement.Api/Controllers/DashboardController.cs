using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Api.Controllers;

[ApiController]
[Route("api/dashboard")]
public sealed class DashboardController(IDashboardService dashboardService) : ControllerBase
{
    /// <summary>Lead statistics calculated from the stored leads.</summary>
    /// <remarks>conversionRate = won / (won + lost) * 100, rounded to two decimals, 0 when no lead is closed.</remarks>
    [HttpGet("stats")]
    [ProducesResponseType<DashboardStatsResponse>(StatusCodes.Status200OK, "application/json")]
    public async Task<ActionResult<DashboardStatsResponse>> GetStats(CancellationToken cancellationToken) =>
        Ok(await dashboardService.GetStatsAsync(cancellationToken));
}
