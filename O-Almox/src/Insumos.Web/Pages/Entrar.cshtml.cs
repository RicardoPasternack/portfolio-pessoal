using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Insumos.Web.Security;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
namespace Insumos.Web.Pages;

[AllowAnonymous]
public class EntrarModel(OperatorAuthentication authentication) : PageModel
{
    [BindProperty, Required, StringLength(80)] public string Username { get; set; } = "";
    [BindProperty, Required, StringLength(200)] public string Password { get; set; } = "";
    [BindProperty(SupportsGet = true)] public string? ReturnUrl { get; set; }
    public void OnGet() { }
    public async Task<IActionResult> OnPostAsync(CancellationToken ct)
    {
        if (!ModelState.IsValid) return Page();
        var id = await authentication.ValidateAsync(Username.Trim(), Password, ct);
        if (id is null) { ModelState.AddModelError("", "Usuário ou senha inválidos, ou acesso temporariamente bloqueado."); ModelState.Remove(nameof(Password)); Password = ""; return Page(); }
        var identity = new ClaimsIdentity([new(ClaimTypes.NameIdentifier, id.Value.ToString()), new(ClaimTypes.Name, Username.Trim()), new(ClaimTypes.Role, "Administrador")], CookieAuthenticationDefaults.AuthenticationScheme);
        await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(identity), new AuthenticationProperties { IsPersistent = false });
        return LocalRedirect(Url.IsLocalUrl(ReturnUrl) ? ReturnUrl! : "/");
    }
}
