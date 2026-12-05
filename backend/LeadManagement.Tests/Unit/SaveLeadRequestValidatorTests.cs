using LeadManagement.Api.Contracts;
using LeadManagement.Api.Validation;
using LeadManagement.Core.Abstractions;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;

namespace LeadManagement.Tests.Unit;

public sealed class SaveLeadRequestValidatorTests
{
    private static readonly SaveLeadRequest ValidRequest = new()
    {
        FullName = "Luan Gashi",
        Email = "luan.gashi@email.com",
        Phone = "+383 44 123 456",
        Source = LeadSource.Website,
        Status = LeadStatus.New,
        AdvisorId = 1,
        NextFollowUpAt = null,
        Value = 3500m
    };

    private readonly SaveLeadRequestValidator _validator = new(new StubAdvisorService(existingAdvisorIds: [1, 2, 3]));

    [Fact]
    public async Task Valid_request_passes()
    {
        var result = await _validator.ValidateAsync(ValidRequest);

        Assert.True(result.IsValid, string.Join(", ", result.Errors));
    }

    [Fact]
    public async Task Missing_required_fields_are_reported_per_field()
    {
        var result = await _validator.ValidateAsync(new SaveLeadRequest());

        var fields = result.Errors.Select(error => error.PropertyName).ToHashSet();
        Assert.Equal(["Email", "FullName", "Phone", "Source", "Status", "Value"], fields.Order());
    }

    [Theory]
    [InlineData("Al")]
    [InlineData("  Al  ")] // whitespace does not count towards the minimum length
    public async Task Full_name_needs_at_least_three_characters(string fullName)
    {
        var result = await _validator.ValidateAsync(ValidRequest with { FullName = fullName });

        Assert.Contains(result.Errors, error => error.PropertyName == "FullName");
    }

    [Theory]
    [InlineData("luan.gashi")]
    [InlineData("luan@email")]
    [InlineData("luan gashi@email.com")]
    public async Task Email_must_have_a_valid_format(string email)
    {
        var result = await _validator.ValidateAsync(ValidRequest with { Email = email });

        Assert.Contains(result.Errors, error => error.PropertyName == "Email");
    }

    [Fact]
    public async Task Phone_needs_at_least_six_digits_after_normalization()
    {
        var tooShort = await _validator.ValidateAsync(ValidRequest with { Phone = "12-34" });
        var longEnough = await _validator.ValidateAsync(ValidRequest with { Phone = "123-456" });

        Assert.Contains(tooShort.Errors, error => error.PropertyName == "Phone");
        Assert.True(longEnough.IsValid);
    }

    [Theory]
    [InlineData(-0.01)]
    [InlineData(10.123)]
    public async Task Value_must_be_non_negative_with_at_most_two_decimals(decimal value)
    {
        var result = await _validator.ValidateAsync(ValidRequest with { Value = value });

        Assert.Contains(result.Errors, error => error.PropertyName == "Value");
    }

    [Fact]
    public async Task Zero_value_and_no_advisor_are_allowed()
    {
        var result = await _validator.ValidateAsync(ValidRequest with { Value = 0m, AdvisorId = null });

        Assert.True(result.IsValid);
    }

    [Fact]
    public async Task Advisor_must_exist_when_set()
    {
        var result = await _validator.ValidateAsync(ValidRequest with { AdvisorId = 42 });

        var error = Assert.Single(result.Errors);
        Assert.Equal("AdvisorId", error.PropertyName);
        Assert.Equal("Advisor 42 does not exist.", error.ErrorMessage);
    }

    [Fact]
    public async Task Undefined_enum_values_are_rejected()
    {
        var result = await _validator.ValidateAsync(ValidRequest with { Status = (LeadStatus)42 });

        Assert.Contains(result.Errors, error => error.PropertyName == "Status");
    }

    private sealed class StubAdvisorService(int[] existingAdvisorIds) : IAdvisorService
    {
        public Task<bool> AdvisorExistsAsync(int advisorId, CancellationToken cancellationToken) =>
            Task.FromResult(existingAdvisorIds.Contains(advisorId));

        public Task<IReadOnlyList<AdvisorResponse>> GetAdvisorsAsync(CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<IReadOnlyList<AdvisorPerformanceResponse>> GetPerformanceAsync(CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }
}
