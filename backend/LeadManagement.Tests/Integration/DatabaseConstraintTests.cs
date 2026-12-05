using LeadManagement.Core.Entities;
using Microsoft.EntityFrameworkCore;

namespace LeadManagement.Tests.Integration;

/// <summary>
/// The database rejects invalid rows on its own, even when a write bypasses request validation
/// (here: straight through the DbContext). Nothing is saved, so the shared API instance is safe.
/// </summary>
public sealed class DatabaseConstraintTests(LeadManagementApiFactory factory) : IClassFixture<LeadManagementApiFactory>
{
    [Theory]
    [InlineData("blank name", "CK_Leads_FullName_NotBlank")]
    [InlineData("blank email", "CK_Leads_NormalizedEmail_NotEmpty")]
    [InlineData("phone without digits", "CK_Leads_NormalizedPhone_NotEmpty")]
    [InlineData("negative value", "CK_Leads_Value_Range")]
    [InlineData("value above the maximum", "CK_Leads_Value_Range")]
    [InlineData("undefined status", "CK_Leads_Status_Valid")]
    [InlineData("undefined source", "CK_Leads_Source_Valid")]
    [InlineData("version 0", "CK_Leads_Version_Positive")]
    [InlineData("unknown advisor", "FOREIGN KEY constraint failed")]
    public async Task Invalid_rows_are_rejected_by_the_database(string invalidCase, string expectedError)
    {
        var lead = new Lead
        {
            FullName = "Valid Name",
            Email = "valid@email.com",
            Phone = "+383 44 555 666",
            Source = LeadSource.Website,
            Status = LeadStatus.New,
            CreatedAt = LeadManagementApiFactory.AssignmentDate,
            Value = 100m
        };

        switch (invalidCase)
        {
            case "blank name": lead.FullName = "   "; break;
            case "blank email": lead.Email = "   "; break;
            case "phone without digits": lead.Phone = "n/a"; break;
            case "negative value": lead.Value = -0.01m; break;
            case "value above the maximum": lead.Value = 1_000_000_000m; break;
            case "undefined status": lead.Status = (LeadStatus)42; break;
            case "undefined source": lead.Source = (LeadSource)42; break;
            case "version 0": lead.Version = 0; break;
            case "unknown advisor": lead.AdvisorId = 999; break;
        }

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() => factory.UseDbContextAsync(async db =>
        {
            db.Leads.Add(lead);
            await db.SaveChangesAsync();
        }));

        Assert.Contains(expectedError, exception.InnerException?.Message);
    }
}
