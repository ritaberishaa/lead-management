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

    /// <summary>Extra examples for paging and priority/follow-up boundaries; the assignment rows stay unchanged.</summary>
    public static Lead[] CreateDemoLeads() =>
    [
        Demo(6, "Drita Hoxha", LeadSource.Website, LeadStatus.New, 1, 5000m),
        Demo(7, "Besnik Krasniqi", LeadSource.Facebook, LeadStatus.New, 2, 1000m, "2030-06-10T09:00:00Z"),
        Demo(8, "Valbona Rexhepi", LeadSource.Google, LeadStatus.New, 3, 999.99m),
        Demo(9, "Blerim Mustafa", LeadSource.Referral, LeadStatus.New, null, 0m),
        Demo(10, "Teuta Gashi", LeadSource.Website, LeadStatus.New, 1, 4999.99m, "2026-05-20T09:00:00Z"),
        Demo(11, "Alban Berisha", LeadSource.Facebook, LeadStatus.InProgress, 1, 7500m, "2030-06-11T10:00:00Z"),
        Demo(12, "Nora Kelmendi", LeadSource.Google, LeadStatus.InProgress, 2, 2500m),
        Demo(13, "Fisnik Shala", LeadSource.Referral, LeadStatus.InProgress, 3, 1000m, "2026-05-21T10:00:00Z"),
        Demo(14, "Era Morina", LeadSource.Website, LeadStatus.InProgress, null, 5000m),
        Demo(15, "Petrit Halili", LeadSource.Facebook, LeadStatus.InProgress, 3, 999m, "2030-06-12T11:00:00Z"),
        Demo(16, "Vjosa Hoti", LeadSource.Google, LeadStatus.Won, 1, 12000m, "2026-05-22T09:00:00Z"),
        Demo(17, "Ilir Bytyqi", LeadSource.Referral, LeadStatus.Won, 2, 5000m),
        Demo(18, "Hana Gërguri", LeadSource.Website, LeadStatus.Won, 3, 1000m, "2030-06-13T09:00:00Z"),
        Demo(19, "Ardit Sopi", LeadSource.Facebook, LeadStatus.Won, null, 250m),
        Demo(20, "Dafina Sadiku", LeadSource.Google, LeadStatus.Won, 1, 0m),
        Demo(21, "Florent Ahmeti", LeadSource.Referral, LeadStatus.Lost, 1, 6000m, "2026-05-23T09:00:00Z"),
        Demo(22, "Leonora Dervishi", LeadSource.Website, LeadStatus.Lost, 3, 999.99m),
        Demo(23, "Ermal Osmani", LeadSource.Facebook, LeadStatus.Lost, 3, 1000m, "2030-06-14T09:00:00Z"),
        Demo(24, "Rita Salihu", LeadSource.Google, LeadStatus.Lost, null, 0m),
        Demo(25, "Gentiana Ismaili", LeadSource.Referral, LeadStatus.Lost, 1, 3500m)
    ];

    private static Lead Demo(int id, string fullName, LeadSource source, LeadStatus status, int? advisorId,
        decimal value, string? nextFollowUpAt = null) => new()
    {
        Id = id,
        FullName = fullName,
        Email = $"demo.{id}@example.com",
        Phone = $"+383 44 800 {id:D3}",
        Source = source,
        Status = status,
        AdvisorId = advisorId,
        CreatedAt = new DateTimeOffset(2026, 5, 6, 8, 0, 0, TimeSpan.Zero).AddDays(id - 6),
        NextFollowUpAt = nextFollowUpAt is null ? null : DateTimeOffset.Parse(nextFollowUpAt),
        Value = value
    };
}
