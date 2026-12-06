using System.Diagnostics;
using FluentValidation;
using LeadManagement.Api.Contracts;
using LeadManagement.Api.Validation;
using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using Microsoft.AspNetCore.Mvc;

namespace LeadManagement.Api.Controllers;

/// <summary>
/// HTTP layer only: validate input, call the service, translate the outcome to a status code.
/// Business rules and queries live in the service and Core rule classes.
/// </summary>
[ApiController]
[Route("api/leads")]
public sealed class LeadsController(
    ILeadService leadService,
    IValidator<LeadQueryParameters> queryValidator,
    IValidator<SaveLeadRequest> requestValidator) : ControllerBase
{
    private const string GetLeadRouteName = "GetLead";

    /// <summary>Search, filter, sort and page leads.</summary>
    /// <remarks>
    /// Filtering, sorting and paging run in the database. Each item carries the advisor name and
    /// the computed priority, isOverdue and isPossibleDuplicate fields. An empty result is 200 with no items.
    /// </remarks>
    [HttpGet]
    [ProducesResponseType<PagedResponse<LeadResponse>>(StatusCodes.Status200OK, "application/json")]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResponse<LeadResponse>>> GetLeads(
        [FromQuery] LeadQueryParameters parameters,
        CancellationToken cancellationToken)
    {
        var validation = await queryValidator.ValidateAsync(parameters, cancellationToken);
        if (!validation.IsValid)
        {
            return ValidationProblem(validation.ToModelState());
        }

        return Ok(await leadService.GetLeadsAsync(parameters.ToLeadQuery(), cancellationToken));
    }

    /// <summary>Get one lead, with the same computed fields as the list.</summary>
    [HttpGet("{id:int}", Name = GetLeadRouteName)]
    [ProducesResponseType<LeadResponse>(StatusCodes.Status200OK, "application/json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<LeadResponse>> GetLead(int id, CancellationToken cancellationToken)
    {
        var lead = await leadService.GetLeadAsync(id, cancellationToken);
        return lead is null ? LeadNotFound(id) : Ok(lead);
    }

    /// <summary>Create a lead.</summary>
    /// <remarks>The server sets id and createdAt. Duplicates are allowed and flagged, never rejected.</remarks>
    [HttpPost]
    [ProducesResponseType<LeadResponse>(StatusCodes.Status201Created, "application/json")]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<LeadResponse>> CreateLead(SaveLeadRequest request, CancellationToken cancellationToken)
    {
        var validation = await requestValidator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return ValidationProblem(validation.ToModelState());
        }

        var lead = await leadService.CreateLeadAsync(request.ToLeadInput(), cancellationToken);
        return CreatedAtRoute(GetLeadRouteName, new { id = lead.Id }, lead);
    }

    /// <summary>Update a lead.</summary>
    /// <remarks>
    /// Replaces all editable fields. id and createdAt cannot be changed. Send the version from the
    /// last GET: if the lead was saved again since then, nothing is changed and 409 is returned.
    /// Won and Lost leads cannot return to New; this returns 400 with an error on status.
    /// </remarks>
    [HttpPut("{id:int}")]
    [ProducesResponseType<LeadResponse>(StatusCodes.Status200OK, "application/json")]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<LeadResponse>> UpdateLead(int id, SaveLeadRequest request, CancellationToken cancellationToken)
    {
        var validation = await requestValidator.ValidateAsync(
            request,
            options => options.IncludeRulesNotInRuleSet().IncludeRuleSets(SaveLeadRequestValidator.UpdateRules),
            cancellationToken);
        if (!validation.IsValid)
        {
            return ValidationProblem(validation.ToModelState());
        }

        var result = await leadService.UpdateLeadAsync(id, request.ToLeadInput(), request.Version!.Value, cancellationToken);
        return result switch
        {
            UpdateLeadResult.Updated updated => Ok(updated.Lead),
            UpdateLeadResult.NotFound => LeadNotFound(id),
            UpdateLeadResult.InvalidStatusTransition invalid => InvalidStatusTransition(invalid.Message),
            UpdateLeadResult.VersionConflict conflict => Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "The lead was changed by someone else.",
                detail: $"Lead {id} was saved after you loaded it (your version {request.Version}, current version " +
                        $"{conflict.CurrentVersion}). Load the lead again and reapply your changes."),
            _ => throw new UnreachableException($"Unexpected update result {result.GetType().Name}.")
        };
    }

    private ObjectResult LeadNotFound(int id) =>
        Problem(statusCode: StatusCodes.Status404NotFound, title: "Lead not found.", detail: $"No lead exists with id {id}.");

    private ActionResult InvalidStatusTransition(string message)
    {
        ModelState.AddModelError("status", message);
        return ValidationProblem(ModelState);
    }
}
