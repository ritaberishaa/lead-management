using System.Globalization;
using System.Text.Json.Nodes;
using LeadManagement.Api.Contracts;
using LeadManagement.Api.Serialization;
using LeadManagement.Api.Validation;
using LeadManagement.Core.Contracts;
using LeadManagement.Core.Entities;
using LeadManagement.Core.Rules;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace LeadManagement.Api.OpenApi;

// DTO properties stay nullable so FluentValidation can report missing values consistently.
// Publish the validated contracts, including the version requirement specific to PUT.
internal sealed class RequestContractDocumentTransformer : IOpenApiDocumentTransformer
{
    private static readonly string[] RequiredFields = ["fullName", "email", "phone", "source", "status", "value"];

    public Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        var schemas = document.Components!.Schemas!;
        var original = schemas[nameof(SaveLeadRequest)];
        var create = Clone(original);
        create.Description = "Create a lead. The server sets id and createdAt; version is ignored on creation.";
        create.Required = new HashSet<string>(RequiredFields);
        create.Properties = original.Properties!
            .Where(property => property.Key != "version")
            .ToDictionary(property => property.Key, property => (IOpenApiSchema)Clone(property.Value));

        foreach (var name in RequiredFields)
        {
            var property = Property(create, name);
            if (property.Type is { } type)
            {
                property.Type = type & ~JsonSchemaType.Null;
            }
            property.OneOf = property.OneOf?.Where(option => option.Type != JsonSchemaType.Null).ToList();
        }

        Property(create, "fullName").MinLength = LeadConstraints.FullNameMinLength;
        Property(create, "fullName").MaxLength = LeadConstraints.FullNameMaxLength;
        Property(create, "fullName").Description = "Required; at least 3 characters after trimming, at most 200 characters before trimming.";
        Property(create, "email").MaxLength = LeadConstraints.EmailMaxLength;
        Property(create, "email").Pattern = @"^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$";
        Property(create, "email").Description = "Required; valid email format after trimming. At most 254 characters.";
        Property(create, "phone").MaxLength = LeadConstraints.PhoneMaxLength;
        Property(create, "phone").Description = "Required; at most 50 characters, at least 6 digits after phone normalization (local leading 0 becomes 383).";
        Property(create, "source").Description = "Required: website, facebook, google or referral.";
        Property(create, "status").Description = "Required: new, in_progress, won or lost.";
        create.Properties!["advisorId"] = IntegerSchema(1, int.MaxValue, nullable: true);
        Property(create, "advisorId").Description = "Optional; null leaves the lead unassigned. A supplied advisor id must exist in the database.";
        Property(create, "nextFollowUpAt").Pattern = @"(Z|[+-]\d{2}:\d{2})$";
        Property(create, "nextFollowUpAt").Examples = [JsonValue.Create("2026-12-10T09:00:00Z")!];

        var value = Property(create, "value");
        value.Type = JsonSchemaType.Number;
        value.Pattern = null;
        value.Minimum = Number(LeadConstraints.MinValue);
        value.Maximum = Number(LeadConstraints.MaxValue);
        value.MultipleOf = 0.01m;
        value.Description = "Required; 0 to 999999999.99, with at most two decimal places. Stored exactly as integer cents.";

        var update = Clone(create);
        update.Description = "Update all editable lead fields. In addition to the create fields, version from the latest GET is required. " +
                             "Missing or invalid version returns 400; a stale version returns 409 and nothing is changed.";
        update.Required = new HashSet<string>(RequiredFields) { "version" };
        update.Properties = new Dictionary<string, IOpenApiSchema>(create.Properties!)
        {
            ["version"] = IntegerSchema(1, int.MaxValue),
            ["status"] = Clone(create.Properties!["status"])
        };
        Property(update, "status").Description = "Required: new, in_progress, won or lost. Won and Lost leads cannot return to New; " +
                                                "choose in_progress to reopen a closed lead. An invalid transition returns 400 on status without changing the lead.";
        Property(update, "version").Description = "Required for PUT: send the version returned by GET. Each successful update increments it.";
        Property(update, "version").Examples = [JsonValue.Create(1)!];

        schemas["CreateLeadRequest"] = create;
        schemas["UpdateLeadRequest"] = update;
        schemas.Remove(nameof(SaveLeadRequest));
        SetRequestSchema(document.Paths["/api/leads"].Operations![HttpMethod.Post], "CreateLeadRequest", document);
        SetRequestSchema(document.Paths["/api/leads/{id}"].Operations![HttpMethod.Put], "UpdateLeadRequest", document);
        DescribeQuery(document.Paths["/api/leads"].Operations![HttpMethod.Get]);

        foreach (var path in document.Paths.Where(path => path.Key.StartsWith("/api/", StringComparison.Ordinal)))
        {
            foreach (var operation in path.Value.Operations!.Values)
            {
                operation.Responses ??= new OpenApiResponses();
                operation.Responses.TryAdd("500", new OpenApiResponse
                {
                    Description = "Unexpected server error. Internal details are logged; the response includes a traceId for reporting.",
                    Content = new Dictionary<string, OpenApiMediaType>
                    {
                        ["application/problem+json"] = new() { Schema = new OpenApiSchemaReference("ProblemDetails", document) }
                    }
                });
            }
        }

        return Task.CompletedTask;
    }

    private static OpenApiSchema Property(OpenApiSchema schema, string name) => (OpenApiSchema)schema.Properties![name];

    private static OpenApiSchema Clone(IOpenApiSchema schema) => (OpenApiSchema)schema.CreateShallowCopy();

    private static void SetRequestSchema(OpenApiOperation operation, string name, OpenApiDocument document)
    {
        foreach (var content in operation.RequestBody!.Content!.Values)
        {
            content.Schema = new OpenApiSchemaReference(name, document);
        }
    }

    private static void DescribeQuery(OpenApiOperation operation)
    {
        foreach (var parameter in operation.Parameters!.OfType<OpenApiParameter>())
        {
            (parameter.Description, parameter.Schema) = parameter.Name switch
            {
                "search" => ("Case-insensitive name, email or phone search; at most 100 characters. Blank text is ignored.",
                    new OpenApiSchema { Type = JsonSchemaType.String, MaxLength = LeadQueryParametersValidator.SearchMaxLength }),
                "status" => ("Filter by one status; matching is case-insensitive.", StringEnum<LeadStatus>()),
                "source" => ("Filter by one source; matching is case-insensitive.", StringEnum<LeadSource>()),
                "advisorId" => ("Filter by a positive advisor id. Cannot be combined with unassigned=true.", IntegerSchema(1, int.MaxValue)),
                "unassigned" => ("Only leads without an advisor when true. Cannot be combined with advisorId.", BooleanSchema()),
                "overdue" => ("Only open leads with a follow-up before the current time when true.", BooleanSchema()),
                "duplicates" => ("Only leads with a matching normalized email or phone on another lead when true.", BooleanSchema()),
                "sortBy" => ("Sort field; follow-up dates without a value are placed last.",
                    StringEnum(LeadQueryParameters.SortFields.Keys, "createdAt")),
                "sortDirection" => ("Sort direction; matching is case-insensitive.",
                    StringEnum(LeadQueryParameters.SortDirections.Keys, "desc")),
                "page" => ("Page number, starting at 1.", IntegerSchema(1, int.MaxValue, defaultValue: 1)),
                "pageSize" => ("Items per page, from 1 to 100; defaults to 20.", IntegerSchema(1, LeadQuery.MaxPageSize, defaultValue: LeadQuery.DefaultPageSize)),
                _ => (parameter.Description, parameter.Schema)
            };
        }
    }

    private static OpenApiSchema IntegerSchema(int minimum, int maximum, bool nullable = false, int? defaultValue = null) => new()
    {
        Type = nullable ? JsonSchemaType.Integer | JsonSchemaType.Null : JsonSchemaType.Integer,
        Format = "int32",
        Minimum = Number(minimum),
        Maximum = Number(maximum),
        Default = defaultValue is { } value ? JsonValue.Create(value) : null
    };

    private static OpenApiSchema BooleanSchema() => new() { Type = JsonSchemaType.Boolean, Default = JsonValue.Create(false) };

    private static OpenApiSchema StringEnum<TEnum>() where TEnum : struct, Enum =>
        StringEnum(Enum.GetNames<TEnum>().Select(ApiJson.EnumNamingPolicy.ConvertName));

    private static OpenApiSchema StringEnum(IEnumerable<string> values, string? defaultValue = null) => new()
    {
        Type = JsonSchemaType.String,
        Enum = values.Select(value => (JsonNode)JsonValue.Create(value)!).ToList(),
        Default = defaultValue is null ? null : JsonValue.Create(defaultValue)
    };

    private static string Number(decimal value) => value.ToString(CultureInfo.InvariantCulture);
}
