using LeadManagement.Core.Entities;

namespace LeadManagement.Infrastructure.Persistence;

/// <summary>
/// The starting dataset from the assignment. Exposed as factory methods rather than shared
/// static arrays so every database (including each integration test database) gets fresh,
/// untracked entity instances.
/// </summary>
public static class SeedData
{
    public static Advisor[] CreateAdvisors() =>
    [
        new() { Id = 1, FullName = "Arben Krasniqi" },
        new() { Id = 2, FullName = "Blerta Gashi" },
        new() { Id = 3, FullName = "Dardan Berisha" }
    ];

    public static Lead[] CreateLeads() =>
    [
        new()
        {
            Id = 1, FullName = "Luan Gashi", Email = "luan.gashi@email.com",
            Phone = "+383 44 123 456", Source = LeadSource.Website,
            Status = LeadStatus.New, AdvisorId = 1,
            CreatedAt = DateTimeOffset.Parse("2026-05-01T10:30:00Z"),
            NextFollowUpAt = DateTimeOffset.Parse("2026-05-10T09:00:00Z"),
            Value = 3500m
        },
        new()
        {
            Id = 2, FullName = "Luan G.", Email = "LUAN.GASHI@email.com",
            Phone = "044-123-456", Source = LeadSource.Facebook,
            Status = LeadStatus.InProgress, AdvisorId = 1,
            CreatedAt = DateTimeOffset.Parse("2026-05-02T12:00:00Z"),
            NextFollowUpAt = DateTimeOffset.Parse("2026-05-13T09:00:00Z"),
            Value = 5200m
        },
        new()
        {
            Id = 3, FullName = "Elira Berisha", Email = "elira@email.com",
            Phone = "+383 49 222 333", Source = LeadSource.Google,
            Status = LeadStatus.Won, AdvisorId = 2,
            CreatedAt = DateTimeOffset.Parse("2026-04-25T08:15:00Z"),
            NextFollowUpAt = null,
            Value = 7200m
        },
        new()
        {
            Id = 4, FullName = "Mentor Shala", Email = "mentor@email.com",
            Phone = "+383 45 999 111", Source = LeadSource.Referral,
            Status = LeadStatus.Lost, AdvisorId = 3,
            CreatedAt = DateTimeOffset.Parse("2026-04-28T14:20:00Z"),
            NextFollowUpAt = null,
            Value = 900m
        },
        new()
        {
            Id = 5, FullName = "Arta Morina", Email = "arta@email.com",
            Phone = "+383 48 777 888", Source = LeadSource.Website,
            Status = LeadStatus.InProgress, AdvisorId = null,
            CreatedAt = DateTimeOffset.Parse("2026-05-05T16:45:00Z"),
            NextFollowUpAt = DateTimeOffset.Parse("2026-05-09T11:00:00Z"),
            Value = 1500m
        }
    ];
}
