using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Insumos.Web.Materials;
using Insumos.Web.Receiving;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Insumos.Web.Pages;

public sealed class RecebimentosModel(ReceivingRepository receiving, MaterialRepository materials) : PageModel
{
    [BindProperty(SupportsGet = true)] public int? Id { get; set; }
    [BindProperty] public string? Reference { get; set; }
    [BindProperty] public int MaterialId { get; set; }
    [BindProperty] public int LineId { get; set; }
    [BindProperty] public int? Quantity { get; set; }
    [TempData] public string? Message { get; set; }
    [TempData] public string? Problem { get; set; }
    public IReadOnlyList<ReceiptSummary> Receipts { get; private set; } = [];
    public IReadOnlyList<Material> Materials { get; private set; } = [];
    public ReceiptDetails? Receipt { get; private set; }
    private int Actor => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public async Task<IActionResult> OnGetAsync(CancellationToken ct)
    {
        if (Id is not int id)
        {
            Receipts = await receiving.ListAsync(ct);
            return Page();
        }

        Receipt = await receiving.GetAsync(id, Actor, ct);
        if (Receipt is null) return NotFound();
        if (!Receipt.Header.Closed && Receipt.Header.OriginalLineId is null && Receipt.Contributions.Count == 0)
            Materials = (await materials.ListAsync(null, null, ct)).Where(material => material.Active).ToArray();
        return Page();
    }

    public Task<IActionResult> OnPostCreateAsync(CancellationToken ct) => ChangeAsync(() =>
    {
        var reference = Reference?.Trim();
        if (string.IsNullOrEmpty(reference) || reference.Length > 80)
            throw new InvalidOperationException("Informe a referência do romaneio, com até 80 caracteres.");
        return receiving.CreateAsync(reference, Actor, ct);
    }, "Romaneio criado.");

    public Task<IActionResult> OnPostAddAsync(CancellationToken ct) => ChangeAsync(() =>
    {
        if (Quantity is not > 0 || MaterialId <= 0)
            throw new InvalidOperationException("Selecione o material e informe a quantidade prevista.");
        return receiving.AddLineAsync(Id ?? 0, MaterialId, Quantity.Value, ct);
    }, "Item adicionado.");

    public Task<IActionResult> OnPostCountAsync(CancellationToken ct) => ChangeAsync(() =>
    {
        if (Quantity is not >= 0)
            throw new InvalidOperationException("Informe uma quantidade inteira igual ou maior que zero.");
        return receiving.SaveCountAsync(Id ?? 0, LineId, Actor, Quantity.Value, ct);
    }, "Contagem salva.");

    public Task<IActionResult> OnPostFinalizeAsync(CancellationToken ct) =>
        ChangeAsync(() => receiving.FinalizeCountAsync(Id ?? 0, Actor, ct), "Sua contagem foi finalizada.");

    public Task<IActionResult> OnPostCloseAsync(CancellationToken ct) =>
        ChangeAsync(() => receiving.CloseAsync(Id ?? 0, Actor, ct), "Recebimento concluído.");

    public Task<IActionResult> OnPostArrivalAsync(CancellationToken ct) =>
        ChangeAsync(() => receiving.AddArrivalAsync(Id ?? 0, LineId, Actor, ct), "Chegada vinculada criada.");

    private async Task<IActionResult> ChangeAsync(Func<Task<int>> operation, string message)
    {
        if (!ModelState.IsValid)
        {
            Problem = "Confira os valores informados.";
            return RedirectToPage(new { Id });
        }
        try
        {
            int id = await operation();
            Message = message;
            return RedirectToPage(new { Id = id });
        }
        catch (InvalidOperationException error)
        {
            Problem = error.Message;
            return RedirectToPage(new { Id });
        }
    }
}
