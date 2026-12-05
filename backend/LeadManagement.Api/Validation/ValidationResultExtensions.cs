using System.Text.Json;
using FluentValidation.Results;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace LeadManagement.Api.Validation;

public static class ValidationResultExtensions
{
    /// <summary>
    /// Copies FluentValidation errors into a ModelStateDictionary so controllers can return
    /// the standard ValidationProblemDetails (400) response. Keys are camelCase ("fullName")
    /// to match the JSON property names the client sent.
    /// </summary>
    public static ModelStateDictionary ToModelState(this ValidationResult result)
    {
        var modelState = new ModelStateDictionary();
        foreach (var error in result.Errors)
        {
            modelState.AddModelError(JsonNamingPolicy.CamelCase.ConvertName(error.PropertyName), error.ErrorMessage);
        }

        return modelState;
    }
}
