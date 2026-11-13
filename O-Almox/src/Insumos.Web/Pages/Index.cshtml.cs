using Insumos.Web.Materials;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
namespace Insumos.Web.Pages;

public class IndexModel(MaterialRepository repository) : PageModel
{
    [BindProperty] public MaterialInput Input { get; set; } = new();
    [BindProperty(SupportsGet = true)] public string? Search { get; set; }
    [BindProperty(SupportsGet = true)] public string? Category { get; set; }
    [TempData] public string? Message { get; set; }
    public IReadOnlyList<Material> Materials { get; private set; } = [];
    public bool HasMore { get; private set; }
    public async Task<IActionResult> OnGetAsync(int? edit, CancellationToken ct)
    {
        await LoadAsync(ct);
        if (edit is { } id) { var m = await repository.GetAsync(id, ct); if (m is null) return NotFound(); Input = new() { Id = m.Id, Code = m.Code, Description = m.Description, Category = m.Category, Unit = m.Unit, Tracking = m.Tracking, UnitPrice = m.UnitPrice, Active = m.Active, Version = Convert.ToBase64String(m.Version) }; }
        return Page();
    }
    public async Task<IActionResult> OnPostAsync(CancellationToken ct)
    {
        Input.Normalize();
        if (string.IsNullOrWhiteSpace(Input.Code)) ModelState.AddModelError("Input.Code", "Informe o código.");
        if (string.IsNullOrWhiteSpace(Input.Description)) ModelState.AddModelError("Input.Description", "Informe a descrição.");
        if (ModelState.IsValid)
        {
            try { await repository.SaveAsync(Input, User.Identity!.Name!, ct); Message = Input.Id == 0 ? "Material cadastrado." : "Alterações salvas."; return RedirectToPage(new { Search, Category }); }
            catch (DuplicateCodeException) { ModelState.AddModelError("Input.Code", "Este código já está cadastrado."); }
            catch (MaterialConflictException) { ModelState.AddModelError("", "Outra pessoa alterou este material. Reabra o cadastro antes de salvar novamente."); }
        }
        await LoadAsync(ct); return Page();
    }
    private async Task LoadAsync(CancellationToken ct) { Search = Search?.Length > 200 ? Search[..200] : Search; if (!MaterialInput.Categories.Contains(Category)) Category = null; var rows = await repository.ListAsync(Search, Category, ct); HasMore = rows.Count > 200; Materials = rows.Take(200).ToArray(); }
}
