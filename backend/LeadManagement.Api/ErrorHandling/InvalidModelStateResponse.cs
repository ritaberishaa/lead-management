using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace LeadManagement.Api.ErrorHandling;

/// <summary>
/// Shapes the automatic 400 response that [ApiController] returns when model binding fails
/// before FluentValidation runs (for example "page=abc", or "value": "abc" in a JSON body),
/// so it looks exactly like our validation errors:
/// - keys are camelCase field names ("page", "source") instead of "Page" or "$.source";
/// - JSON deserializer messages, which expose .NET type names, become a neutral message;
/// - the follow-on "request: The request field is required." error is dropped.
/// </summary>
internal static class InvalidModelStateResponse
{
    public static IActionResult Create(ActionContext context)
    {
        var hasBodyErrors = context.ModelState.Keys.Any(IsJsonPath);
        var modelState = new ModelStateDictionary();

        foreach (var (key, entry) in context.ModelState)
        {
            if (entry.Errors.Count == 0 || (hasBodyErrors && !IsJsonPath(key)))
            {
                continue;
            }

            var field = ToFieldName(key);
            foreach (var error in entry.Errors)
            {
                var message = IsJsonPath(key)
                    ? $"The value of '{field}' is invalid or has the wrong format."
                    : error.ErrorMessage;
                modelState.AddModelError(field, message);
            }
        }

        var problemDetailsFactory = context.HttpContext.RequestServices.GetRequiredService<ProblemDetailsFactory>();
        var problemDetails = problemDetailsFactory.CreateValidationProblemDetails(context.HttpContext, modelState);

        return new BadRequestObjectResult(problemDetails) { ContentTypes = { "application/problem+json" } };
    }

    private static bool IsJsonPath(string key) => key.StartsWith('$');

    private static string ToFieldName(string key)
    {
        var name = key.TrimStart('$', '.');
        return name.Length == 0 ? "body" : JsonNamingPolicy.CamelCase.ConvertName(name);
    }
}
