using System.ComponentModel.DataAnnotations;
namespace Insumos.Web.Materials;

public sealed record Material(int Id, string Code, string Description, string Category, string Unit, string Tracking, decimal? UnitPrice, bool Active, byte[] Version);

public sealed class MaterialInput : IValidatableObject
{
    public int Id { get; set; }
    [Required(ErrorMessage = "Informe o código."), StringLength(50)] public string Code { get; set; } = "";
    [Required(ErrorMessage = "Informe a descrição."), StringLength(200)] public string Description { get; set; } = "";
    [Required] public string Category { get; set; } = "INSUMOS";
    [Required] public string Unit { get; set; } = "UN";
    [Required] public string Tracking { get; set; } = "QUANTIDADE";
    [Range(typeof(decimal), "0", "9999999999999999.99", ParseLimitsInInvariantCulture = true, ErrorMessage = "Informe um valor válido e não negativo.")] public decimal? UnitPrice { get; set; }
    public bool Active { get; set; } = true;
    public string Version { get; set; } = "";
    public static readonly string[] Categories = ["UNIFORME", "EPI", "FERRAMENTAL", "INSTRUMENTAL", "CELULAR", "CONECTIVIDADE", "INSUMOS"];
    public static readonly string[] Units = ["UN", "PAR", "M", "ROLO"];
    public static readonly string[] TrackingTypes = ["QUANTIDADE", "IMEI1", "ICCID", "SERIE"];
    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (!Categories.Contains(Category)) yield return new("Categoria inválida.", [nameof(Category)]);
        if (!Units.Contains(Unit)) yield return new("Unidade inválida.", [nameof(Unit)]);
        if (!TrackingTypes.Contains(Tracking)) yield return new("Controle inválido.", [nameof(Tracking)]);
        if (UnitPrice.HasValue && decimal.Round(UnitPrice.Value, 2) != UnitPrice.Value) yield return new("Use no máximo duas casas decimais.", [nameof(UnitPrice)]);
        if (Id < 0 || (Id > 0 && !ValidVersion(Version))) yield return new("Reabra o cadastro para editar.");
        if (Category == "CELULAR" && Tracking != "IMEI1") yield return new("Celulares usam IMEI1.", [nameof(Tracking)]);
        if (Category == "CONECTIVIDADE" && Tracking != "ICCID") yield return new("Chips usam ICCID.", [nameof(Tracking)]);
        if (Tracking != "QUANTIDADE" && Unit != "UN") yield return new("Materiais individuais usam UN.", [nameof(Unit)]);
        if ((Category is "UNIFORME" or "EPI" or "FERRAMENTAL" or "INSUMOS") && Tracking != "QUANTIDADE") yield return new("Esta categoria é controlada por quantidade.", [nameof(Tracking)]);
    }
    private static bool ValidVersion(string version) { try { return Convert.FromBase64String(version).Length == 8; } catch (FormatException) { return false; } }
    public void Normalize() { Code = (Code ?? "").Trim(); Description = (Description ?? "").Trim(); }
}
public sealed class DuplicateCodeException : Exception;
public sealed class MaterialConflictException : Exception;
