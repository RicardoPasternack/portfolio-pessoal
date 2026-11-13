using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Insumos.Web.Pages;

[AllowAnonymous]
public sealed class TemaModel : PageModel
{
    public IActionResult OnPost(string? theme, string? returnUrl)
    {
        if (theme is not ("light" or "dark")) return BadRequest();
        Response.Cookies.Append("InsumosTheme", theme, new CookieOptions
        {
            Secure = true, HttpOnly = true, SameSite = SameSiteMode.Lax,
            MaxAge = TimeSpan.FromDays(365)
        });
        return LocalRedirect(Url.IsLocalUrl(returnUrl) ? returnUrl! : "/");
    }
}
