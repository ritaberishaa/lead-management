using System.Text.Json.Nodes;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace LeadManagement.Api.HealthChecks;

// MapHealthChecks uses middleware rather than an API action, so API Explorer does not describe it.
internal sealed class HealthCheckOpenApiDocumentTransformer : IOpenApiDocumentTransformer
{
    public Task TransformAsync(
        OpenApiDocument document,
        OpenApiDocumentTransformerContext context,
        CancellationToken cancellationToken)
    {
        document.Tags ??= new HashSet<OpenApiTag>();
        document.Tags.Add(new OpenApiTag { Name = "Health" });
        document.Paths["/health"] = new OpenApiPathItem
        {
            Operations = new Dictionary<HttpMethod, OpenApiOperation>
            {
                [HttpMethod.Get] = new()
                {
                    OperationId = "GetHealth",
                    Summary = "Check database connectivity.",
                    Description = "Returns the database health status as plain text: Healthy when reachable, " +
                                  "or Unhealthy when the connectivity check fails.",
                    Tags = new HashSet<OpenApiTagReference> { new("Health", document) },
                    Responses = new OpenApiResponses
                    {
                        ["200"] = CreateResponse("The database is reachable.", "Healthy"),
                        ["503"] = CreateResponse("The database connectivity check failed.", "Unhealthy")
                    }
                }
            }
        };

        return Task.CompletedTask;
    }

    private static OpenApiResponse CreateResponse(string description, string example) => new()
    {
        Description = description,
        Content = new Dictionary<string, OpenApiMediaType>
        {
            ["text/plain"] = new()
            {
                Schema = new OpenApiSchema { Type = JsonSchemaType.String },
                Example = JsonValue.Create(example)
            }
        }
    };
}
