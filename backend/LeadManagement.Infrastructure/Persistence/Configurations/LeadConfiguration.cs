using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LeadManagement.Infrastructure.Persistence.Configurations;

internal sealed class LeadConfiguration : IEntityTypeConfiguration<Lead>
{
    private const int EnumMaxLength = 20;
    private const long MaxValueInCents = (long)(LeadConstraints.MaxValue * 100);

    public void Configure(EntityTypeBuilder<Lead> builder)
    {
        builder.ToTable("Leads");
        builder.HasKey(lead => lead.Id);

        builder.Property(lead => lead.FullName).HasMaxLength(LeadConstraints.FullNameMaxLength).IsRequired();
        builder.Property(lead => lead.Email).HasMaxLength(LeadConstraints.EmailMaxLength).IsRequired();
        builder.Property(lead => lead.Phone).HasMaxLength(LeadConstraints.PhoneMaxLength).IsRequired();
        builder.Property(lead => lead.NormalizedFullName).HasMaxLength(LeadConstraints.FullNameMaxLength).IsRequired();
        builder.Property(lead => lead.NormalizedEmail).HasMaxLength(LeadConstraints.EmailMaxLength).IsRequired();
        builder.Property(lead => lead.NormalizedPhone).HasMaxLength(LeadConstraints.PhoneMaxLength).IsRequired();

        // EF Core adds "WHERE Version = <value read>" to every UPDATE of a lead (optimistic concurrency).
        builder.Property(lead => lead.Version).IsConcurrencyToken();

        // Enums are stored by name ("InProgress"), so the data stays readable and reordering
        // the enum members can never silently change the meaning of stored rows.
        builder.Property(lead => lead.Source).HasConversion<string>().HasMaxLength(EnumMaxLength);
        builder.Property(lead => lead.Status).HasConversion<string>().HasMaxLength(EnumMaxLength);

        // Last line of defence below request validation, for writes that bypass the API (scripts,
        // migrations, future code). Deliberately coarse: the detailed rules (min length, email
        // format, 6 phone digits, 2 decimals) stay in the validator, where they produce clear messages.
        builder.ToTable(table =>
        {
            table.HasCheckConstraint("CK_Leads_FullName_NotBlank", "trim(\"FullName\") <> ''");
            // Empty normalized values would break duplicate detection ("" would match "").
            table.HasCheckConstraint("CK_Leads_NormalizedEmail_NotEmpty", "\"NormalizedEmail\" <> ''");
            table.HasCheckConstraint("CK_Leads_NormalizedPhone_NotEmpty", "\"NormalizedPhone\" <> ''");
            // Value is stored in cents (see DecimalToCentsConverter).
            table.HasCheckConstraint("CK_Leads_Value_Range", $"\"Value\" BETWEEN 0 AND {MaxValueInCents}");
            // Enums are stored by name; an unknown name would make every query that reads the row fail.
            table.HasCheckConstraint("CK_Leads_Status_Valid", $"\"Status\" IN ({SqlNames<LeadStatus>()})");
            table.HasCheckConstraint("CK_Leads_Source_Valid", $"\"Source\" IN ({SqlNames<LeadSource>()})");
            table.HasCheckConstraint("CK_Leads_Version_Positive", "\"Version\" > 0");
        });

        builder.HasOne(lead => lead.Advisor)
            .WithMany(advisor => advisor.Leads)
            .HasForeignKey(lead => lead.AdvisorId)
            .OnDelete(DeleteBehavior.SetNull);

        // Duplicate detection: each "does another lead share this value?" check is an index seek.
        builder.HasIndex(lead => lead.NormalizedEmail);
        builder.HasIndex(lead => lead.NormalizedPhone);

        // Advisor performance and the advisor filter. Covering index: per-advisor COUNTs by status
        // and the SUM of won values are answered from the index alone (measured 47 ms -> 2 ms on
        // 100k leads). Starting with AdvisorId, it also serves as the foreign-key index.
        builder.HasIndex(lead => new { lead.AdvisorId, lead.Status, lead.Value });

        // Filtering and sorting.
        builder.HasIndex(lead => lead.Status);
        builder.HasIndex(lead => lead.CreatedAt);
        builder.HasIndex(lead => lead.Value);
        builder.HasIndex(lead => lead.NextFollowUpAt);
    }

    /// <summary>'New', 'InProgress', 'Won', 'Lost': the stored names, quoted for an SQL IN list.</summary>
    private static string SqlNames<TEnum>() where TEnum : struct, Enum =>
        string.Join(", ", Enum.GetNames<TEnum>().Select(name => $"'{name}'"));
}
