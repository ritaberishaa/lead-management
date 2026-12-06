namespace LeadManagement.Core.Contracts;

/// <summary>The possible outcomes of an update; the controller maps each one to a status code.</summary>
public abstract record UpdateLeadResult
{
    private UpdateLeadResult()
    {
    }

    /// <summary>200: the lead was saved.</summary>
    public sealed record Updated(LeadResponse Lead) : UpdateLeadResult;

    /// <summary>404: no lead has this id.</summary>
    public sealed record NotFound : UpdateLeadResult;

    /// <summary>409: the lead was saved by someone else after the client read it.</summary>
    public sealed record VersionConflict(int CurrentVersion) : UpdateLeadResult;

    /// <summary>400: the requested status transition violates a business rule.</summary>
    public sealed record InvalidStatusTransition(string Message) : UpdateLeadResult;
}
