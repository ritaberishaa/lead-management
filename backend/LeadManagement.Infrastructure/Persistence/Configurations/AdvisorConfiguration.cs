using LeadManagement.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LeadManagement.Infrastructure.Persistence.Configurations;

internal sealed class AdvisorConfiguration : IEntityTypeConfiguration<Advisor>
{
    public void Configure(EntityTypeBuilder<Advisor> builder)
    {
        builder.ToTable("Advisors");
        builder.HasKey(advisor => advisor.Id);
        builder.Property(advisor => advisor.FullName).HasMaxLength(200).IsRequired();
    }
}
