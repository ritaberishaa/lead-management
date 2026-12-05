namespace LeadManagement.Core.Entities;

public class Advisor
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;

    public ICollection<Lead> Leads { get; set; } = new List<Lead>();
}
