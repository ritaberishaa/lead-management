using FluentValidation;
using LeadManagement.Api.ErrorHandling;
using LeadManagement.Api.HealthChecks;
using LeadManagement.Api.Hosting;
using LeadManagement.Api.OpenApi;
using LeadManagement.Api.Serialization;
using LeadManagement.Infrastructure;
using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);

// Log messages are templates ("Updated lead {LeadId}"), so values stay separate fields. Outside
// Development the console output is one JSON object per line, ready for a log system to index.
if (!builder.Environment.IsDevelopment())
{
    builder.Logging.AddJsonConsole();
}

var connectionString = builder.Configuration.GetConnectionString("LeadManagement")
    ?? throw new InvalidOperationException("Connection string 'LeadManagement' is not configured.");

// The same JSON settings for controller responses and for minimal-API/ProblemDetails/OpenAPI output.
builder.Services.AddControllers()
    .AddJsonOptions(options => ApiJson.Configure(options.JsonSerializerOptions))
    .ConfigureApiBehaviorOptions(options => options.InvalidModelStateResponseFactory = InvalidModelStateResponse.Create);
builder.Services.ConfigureHttpJsonOptions(options => ApiJson.Configure(options.SerializerOptions));

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddValidatorsFromAssemblyContaining<Program>();

builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer<HealthCheckOpenApiDocumentTransformer>();
    options.AddDocumentTransformer<RequestContractDocumentTransformer>();
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info.Title = "Lead Management API";
        document.Info.Version = "v1";
        document.Info.Description = "Search, create and edit sales leads; dashboard statistics and advisor performance.";
        return Task.CompletedTask;
    });
    // Dates use a custom JSON converter (DateTimeOffsetRequiringOffsetConverter), which hides their
    // type from the schema generator: document them as ISO 8601 strings again.
    options.AddSchemaTransformer((schema, context, _) =>
    {
        var type = context.JsonTypeInfo.Type;
        if (type == typeof(DateTimeOffset) || type == typeof(DateTimeOffset?))
        {
            schema.Type = type == typeof(DateTimeOffset) ? JsonSchemaType.String : JsonSchemaType.String | JsonSchemaType.Null;
            schema.Format = "date-time";
        }

        return Task.CompletedTask;
    });
});

// The clock is a dependency: tests replace it with a FakeTimeProvider.
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddInfrastructure(connectionString);
builder.Services.AddHostedService<DatabaseInitializationService>();

builder.Services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(allowedOrigins)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .WithExposedHeaders("Location")));

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages(); // empty 4xx/5xx responses (e.g. unknown routes) also get a ProblemDetails body
app.UseCors();

// API documentation is deliberately enabled in every environment for this assignment.
app.MapOpenApi();
app.UseSwaggerUI(options =>
{
    options.SwaggerEndpoint("/openapi/v1.json", "Lead Management API v1");
    options.DocumentTitle = "Lead Management API";
});
app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();

app.MapControllers();
app.MapHealthChecks("/health");

await app.RunAsync();

/// <summary>Exposed so integration tests can start the API with WebApplicationFactory.</summary>
public partial class Program;
