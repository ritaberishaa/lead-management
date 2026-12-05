using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Api.Controllers;

[ApiController]
[Route("api/advisors")]
public sealed class AdvisorsController(IAdvisorService advisorService) : ControllerBase
{
    /// <summary>List all advisors, ordered by name.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<AdvisorResponse>>(StatusCodes.Status200OK, "application/json")]
    public async Task<ActionResult<IReadOnlyList<AdvisorResponse>>> GetAdvisors(CancellationToken cancellationToken) =>
        Ok(await advisorService.GetAdvisorsAsync(cancellationToken));

    /// <summary>Lead performance per advisor.</summary>
    /// <remarks>
    /// One row per advisor; advisors without leads appear with zeros. Unassigned leads are excluded
    /// (they belong to no advisor); the dashboard reports them as unassignedLeads.
    /// </remarks>
    [HttpGet("performance")]
    [ProducesResponseType<IReadOnlyList<AdvisorPerformanceResponse>>(StatusCodes.Status200OK, "application/json")]
    public async Task<ActionResult<IReadOnlyList<AdvisorPerformanceResponse>>> GetPerformance(CancellationToken cancellationToken) =>
        Ok(await advisorService.GetPerformanceAsync(cancellationToken));
}
