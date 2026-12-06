using LeadManagement.Core.Entities;

namespace LeadManagement.Core.Rules;

public static class LeadStatusTransitionRules
{
    public const string ClosedLeadCannotBecomeNew =
        "A closed lead cannot be moved back to New. Choose In progress to reopen it.";

    /// <summary>Closed leads cannot return to New. Other transitions and edits within the same status are allowed.</summary>
    public static bool CanTransition(LeadStatus currentStatus, LeadStatus requestedStatus) =>
        requestedStatus != LeadStatus.New || currentStatus is not (LeadStatus.Won or LeadStatus.Lost);
}
