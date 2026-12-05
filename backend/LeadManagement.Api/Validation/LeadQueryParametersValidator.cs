using FluentValidation;
using LeadManagement.Api.Contracts;
using LeadManagement.Api.Serialization;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;

namespace LeadManagement.Api.Validation;

public sealed class LeadQueryParametersValidator : AbstractValidator<LeadQueryParameters>
{
    public const int SearchMaxLength = 100;

    public LeadQueryParametersValidator()
    {
        RuleFor(parameters => parameters.Page)
            .GreaterThanOrEqualTo(1).WithMessage("Page must be 1 or greater.");

        RuleFor(parameters => parameters.PageSize)
            .InclusiveBetween(1, LeadQuery.MaxPageSize)
            .WithMessage($"Page size must be between 1 and {LeadQuery.MaxPageSize}.");

        RuleFor(parameters => parameters.Search)
            .MaximumLength(SearchMaxLength).WithMessage($"Search must be at most {SearchMaxLength} characters.");

        RuleFor(parameters => parameters.Status)
            .Must(status => EnumWireNames<LeadStatus>.TryParse(status, out _))
            .When(parameters => parameters.Status is not null)
            .WithMessage($"Status must be one of: {EnumWireNames<LeadStatus>.AllowedValues}.");

        RuleFor(parameters => parameters.Source)
            .Must(source => EnumWireNames<LeadSource>.TryParse(source, out _))
            .When(parameters => parameters.Source is not null)
            .WithMessage($"Source must be one of: {EnumWireNames<LeadSource>.AllowedValues}.");

        RuleFor(parameters => parameters.SortBy)
            .Must(sortBy => LeadQueryParameters.SortFields.ContainsKey(sortBy!))
            .When(parameters => parameters.SortBy is not null)
            .WithMessage($"Sort by must be one of: {string.Join(", ", LeadQueryParameters.SortFields.Keys)}.");

        RuleFor(parameters => parameters.SortDirection)
            .Must(direction => LeadQueryParameters.SortDirections.ContainsKey(direction!))
            .When(parameters => parameters.SortDirection is not null)
            .WithMessage($"Sort direction must be one of: {string.Join(", ", LeadQueryParameters.SortDirections.Keys)}.");

        RuleFor(parameters => parameters.AdvisorId)
            .GreaterThan(0).WithMessage("Advisor id must be a positive number.");

        RuleFor(parameters => parameters.AdvisorId)
            .Null()
            .When(parameters => parameters.Unassigned == true)
            .WithMessage("Use either advisorId or unassigned=true, not both.");
    }
}
