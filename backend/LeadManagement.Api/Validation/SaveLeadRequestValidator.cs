using System.Text.RegularExpressions;
using FluentValidation;
using LeadManagement.Api.Contracts;
using LeadManagement.Api.Serialization;
using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;

namespace LeadManagement.Api.Validation;

public sealed partial class SaveLeadRequestValidator : AbstractValidator<SaveLeadRequest>
{
    /// <summary>Rules that apply only to PUT, on top of the default rules for every request.</summary>
    public const string UpdateRules = "Update";

    public SaveLeadRequestValidator(IAdvisorService advisorService)
    {
        // Report only the first problem per field ("required" rather than "required" + "too short").
        RuleLevelCascadeMode = CascadeMode.Stop;

        RuleFor(request => request.FullName)
            .NotEmpty().WithMessage("Full name is required.")
            .Must(fullName => fullName!.Trim().Length >= LeadConstraints.FullNameMinLength)
            .WithMessage($"Full name must be at least {LeadConstraints.FullNameMinLength} characters.")
            .MaximumLength(LeadConstraints.FullNameMaxLength)
            .WithMessage($"Full name must be at most {LeadConstraints.FullNameMaxLength} characters.");

        RuleFor(request => request.Email)
            .NotEmpty().WithMessage("Email is required.")
            .MaximumLength(LeadConstraints.EmailMaxLength)
            .WithMessage($"Email must be at most {LeadConstraints.EmailMaxLength} characters.")
            .Must(email => EmailPattern().IsMatch(email!.Trim()))
            .WithMessage("Email must be a valid email address.");

        RuleFor(request => request.Phone)
            .NotEmpty().WithMessage("Phone is required.")
            .MaximumLength(LeadConstraints.PhoneMaxLength)
            .WithMessage($"Phone must be at most {LeadConstraints.PhoneMaxLength} characters.")
            .Must(phone => ContactNormalizer.NormalizePhone(phone).Length >= LeadConstraints.PhoneMinDigits)
            .WithMessage($"Phone must contain at least {LeadConstraints.PhoneMinDigits} digits.");

        RuleFor(request => request.Source)
            .NotNull().WithMessage("Source is required.")
            .IsInEnum().WithMessage($"Source must be one of: {EnumWireNames<LeadSource>.AllowedValues}.");

        RuleFor(request => request.Status)
            .NotNull().WithMessage("Status is required.")
            .IsInEnum().WithMessage($"Status must be one of: {EnumWireNames<LeadStatus>.AllowedValues}.");

        RuleFor(request => request.AdvisorId)
            .GreaterThan(0).WithMessage("Advisor id must be a positive number.")
            .MustAsync(async (advisorId, cancellationToken) =>
                await advisorService.AdvisorExistsAsync(advisorId!.Value, cancellationToken))
            .WithMessage(request => $"Advisor {request.AdvisorId} does not exist.")
            .When(request => request.AdvisorId is not null);

        RuleFor(request => request.Value)
            .NotNull().WithMessage("Value is required.")
            .GreaterThanOrEqualTo(LeadConstraints.MinValue).WithMessage("Value must be 0 or greater.")
            .LessThanOrEqualTo(LeadConstraints.MaxValue).WithMessage($"Value must be at most {LeadConstraints.MaxValue:N2}.")
            .PrecisionScale(11, LeadConstraints.ValueDecimalPlaces, ignoreTrailingZeros: true)
            .WithMessage($"Value can have at most {LeadConstraints.ValueDecimalPlaces} decimal places.");

        RuleSet(UpdateRules, () =>
        {
            RuleFor(request => request.Version)
                .NotNull().WithMessage("Version is required when updating a lead.")
                .GreaterThan(0).WithMessage("Version must be a positive number.");
        });
    }

    /// <summary>
    /// Pragmatic format check, identical to the Angular form: one "@", a dot in the domain part,
    /// no whitespace. Deliverability can only be proven by sending an email.
    /// </summary>
    [GeneratedRegex(@"^[^\s@]+@[^\s@]+\.[^\s@]+$")]
    private static partial Regex EmailPattern();
}
