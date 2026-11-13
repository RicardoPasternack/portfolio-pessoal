using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Net;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.RegularExpressions;
using Insumos.Web.Materials;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Insumos.Web.Security;
using Microsoft.AspNetCore.Identity;

namespace Insumos.Tests;

public sealed class SqlFixture : IAsyncLifetime, IDatabaseConnections
{
    public string Database { get; } = "Insumos_Test_" + Guid.NewGuid().ToString("N");
    public string ConnectionString => $"Server=lpc:localhost\\SQLEXPRESS;Database={Database};Integrated Security=True;Encrypt=False;Pooling=False";
    public async Task InitializeAsync()
    {
        await using var c = new SqlConnection("Server=lpc:localhost\\SQLEXPRESS;Database=master;Integrated Security=True;Encrypt=False;Pooling=False"); await c.OpenAsync();
        string root = FindRoot();
        foreach (var file in new[] { "001-bootstrap.sql", "002-materials.sql", "003-operators.sql", "004-receiving.sql" })
        {
            string sql = (await File.ReadAllTextAsync(Path.Combine(root, "database", file))).Replace("Insumos_Dev", Database);
            foreach (string batch in Regex.Split(sql, @"(?im)^GO\s*\r?$")) { if (string.IsNullOrWhiteSpace(batch)) continue; using var q = c.CreateCommand(); q.CommandText = batch; await q.ExecuteNonQueryAsync(); }
        }
        using var setup = c.CreateCommand(); setup.CommandText = "CREATE USER [test_runtime] WITHOUT LOGIN; ALTER ROLE insumos_runtime ADD MEMBER test_runtime;"; await setup.ExecuteNonQueryAsync();
    }
    public static string FindRoot() { var d = new DirectoryInfo(AppContext.BaseDirectory); while (d is not null && !File.Exists(Path.Combine(d.FullName, "Insumos.slnx"))) d = d.Parent; return d?.FullName ?? throw new InvalidOperationException("Solução não encontrada."); }
    public async Task<SqlConnection> OpenAsync(CancellationToken ct)
    {
        var c = new SqlConnection(ConnectionString); await c.OpenAsync(ct); using var q = c.CreateCommand(); q.CommandText = "EXECUTE AS USER='test_runtime'"; await q.ExecuteNonQueryAsync(ct); return c;
    }
    public async Task DisposeAsync() { await using var c = new SqlConnection("Server=lpc:localhost\\SQLEXPRESS;Database=master;Integrated Security=True;Encrypt=False;Pooling=False"); await c.OpenAsync(); using var q = c.CreateCommand(); q.CommandText = $"ALTER DATABASE [{Database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{Database}];"; await q.ExecuteNonQueryAsync(); }
}

public class MaterialTests(SqlFixture db) : IClassFixture<SqlFixture>
{
    private static MaterialInput New(string? code = null) => new() { Code = code ?? "TEST-" + Guid.NewGuid().ToString("N"), Description = "Martelo de teste", Category = "FERRAMENTAL", Unit = "UN", Tracking = "QUANTIDADE" };
    [Fact]
    public async Task PersistsSearchesAndRejectsDuplicateCode()
    {
        var repo = new MaterialRepository(db); var input = New("00-" + Guid.NewGuid().ToString("N")); int id = await repo.SaveAsync(input, "TEST\\ana", default);
        var saved = await repo.GetAsync(id, default); Assert.Equal(input.Code, saved!.Code); Assert.Null(saved.UnitPrice);
        Assert.Single(await repo.ListAsync(input.Code, "FERRAMENTAL", default));
        await Assert.ThrowsAsync<DuplicateCodeException>(() => repo.SaveAsync(New(input.Code.ToLowerInvariant()), "TEST\\bruno", default));
    }
    [Fact]
    public async Task PreventsLostUpdatesAndPreservesAudit()
    {
        var repo = new MaterialRepository(db); var input = New(); input.Id = await repo.SaveAsync(input, "TEST\\ana", default);
        var original = await repo.GetAsync(input.Id, default); input.Version = Convert.ToBase64String(original!.Version); input.Description = "Descrição revisada"; input.Active = false;
        await repo.SaveAsync(input, "TEST\\bruno", default);
        await Assert.ThrowsAsync<MaterialConflictException>(() => repo.SaveAsync(input, "TEST\\ana", default));
        Assert.False((await repo.GetAsync(input.Id, default))!.Active);
        await using var c = await db.OpenAsync(default); using var q = c.CreateCommand(); q.CommandText = "SELECT COUNT(*) FROM app.MaterialAudit WHERE MaterialId=@Id"; q.Parameters.AddWithValue("@Id", input.Id); Assert.Equal(2, Convert.ToInt32(await q.ExecuteScalarAsync()));
        q.CommandText = "UPDATE app.MaterialAudit SET Actor='alterado' WHERE MaterialId=@Id"; await Assert.ThrowsAsync<SqlException>(() => q.ExecuteNonQueryAsync());
    }
    [Fact]
    public async Task RejectsAdministrativeRuntimeConnection()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { { "ConnectionStrings:Insumos", db.ConnectionString } }).Build();
        await Assert.ThrowsAsync<InvalidOperationException>(() => new DatabaseConnections(config).OpenAsync(default));
    }
    [Fact]
    public void ValidatesIdentificationAndNegativePrices()
    {
        var input = New(); input.Category = "CELULAR"; input.UnitPrice = -1;
        var errors = new List<ValidationResult>(); Assert.False(Validator.TryValidateObject(input, new(input), errors, true));
        input.UnitPrice = null; errors.Clear(); Assert.False(Validator.TryValidateObject(input, new(input), errors, true)); Assert.Contains(errors, e => e.MemberNames.Contains("Tracking"));
    }
    [Fact]
    public async Task FormRequiresAntiforgeryAndEncodesDescriptions()
    {
        using var app = new TestApplication(db); using var client = app.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });
        var first = await client.GetAsync("/"); Assert.Equal(HttpStatusCode.OK, first.StatusCode); string html = await first.Content.ReadAsStringAsync();
        var forbidden = await client.PostAsync("/", new FormUrlEncodedContent(new Dictionary<string, string> { { "Input.Code", "INVALID" } })); Assert.Equal(HttpStatusCode.BadRequest, forbidden.StatusCode);
        string token = WebUtility.HtmlDecode(Regex.Match(html, "name=\"__RequestVerificationToken\" type=\"hidden\" value=\"([^\"]+)\"").Groups[1].Value); Assert.NotEmpty(token);
        var form = new Dictionary<string, string> { { "__RequestVerificationToken", token }, { "Input.Code", "HTML-" + Guid.NewGuid().ToString("N") }, { "Input.Description", "<script>alert(1)</script>" }, { "Input.Category", "INSUMOS" }, { "Input.Unit", "UN" }, { "Input.Tracking", "QUANTIDADE" }, { "Input.Active", "true" } };
        var saved = await client.PostAsync("/", new FormUrlEncodedContent(form)); Assert.Equal(HttpStatusCode.Redirect, saved.StatusCode);
        string listing = await client.GetStringAsync("/?Search=" + form["Input.Code"]); Assert.Contains("&lt;script&gt;", listing); Assert.DoesNotContain("<script>alert", listing);
    }
    [Fact]
    public async Task AnonymousRequestCannotReachMaterialData()
    {
        using var app = new TestApplication(db); using var client = app.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });
        client.DefaultRequestHeaders.Add("X-Test-Anonymous", "true"); var response = await client.GetAsync("/"); Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
    [Fact]
    public async Task LoginLocksRepeatedFailuresAndNeverAuthenticatesUnknownOperator()
    {
        var hasher = new PasswordHasher<string>(); string name = "lock-" + Guid.NewGuid().ToString("N");
        await using (var c = await db.OpenAsync(default)) { using var q = c.CreateCommand(); q.CommandText = "INSERT app.Operator(Username,PasswordHash) VALUES(@Name,@Hash)"; q.Parameters.AddWithValue("@Name", name); q.Parameters.AddWithValue("@Hash", hasher.HashPassword(name, "SenhaSomenteDeTeste!")); await q.ExecuteNonQueryAsync(); }
        var auth = new OperatorAuthentication(db, hasher); Assert.Null(await auth.ValidateAsync("inexistente", "errada", default));
        for (int i = 0; i < 5; i++) Assert.Null(await auth.ValidateAsync(name, "errada", default));
        Assert.Null(await auth.ValidateAsync(name, "SenhaSomenteDeTeste!", default));
    }
    [Fact]
    public async Task RealLoginCookieAllowsAccessAndLogoutRevokesBrowserSession()
    {
        var hasher = new PasswordHasher<string>(); string name = "cookie-" + Guid.NewGuid().ToString("N");
        await using (var c = await db.OpenAsync(default)) { using var q = c.CreateCommand(); q.CommandText = "INSERT app.Operator(Username,PasswordHash) VALUES(@Name,@Hash)"; q.Parameters.AddWithValue("@Name", name); q.Parameters.AddWithValue("@Hash", hasher.HashPassword(name, "SenhaSomenteDeTeste!")); await q.ExecuteNonQueryAsync(); }
        using var app = new CookieApplication(db); using var client = app.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });
        Assert.Equal(HttpStatusCode.Redirect, (await client.GetAsync("/")).StatusCode);
        string page = await client.GetStringAsync("/Entrar"); string token = Token(page);
        var response = await client.PostAsync("/Entrar", new FormUrlEncodedContent(new Dictionary<string, string> { { "Username", name }, { "Password", "SenhaSomenteDeTeste!" }, { "ReturnUrl", "https://example.com" }, { "__RequestVerificationToken", token } }));
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode); Assert.Equal("/", response.Headers.Location!.OriginalString);
        Assert.Contains(response.Headers.GetValues("Set-Cookie"), v => v.StartsWith("__Host-Insumos=") && v.Contains("secure", StringComparison.OrdinalIgnoreCase) && v.Contains("httponly", StringComparison.OrdinalIgnoreCase));
        string listing = await client.GetStringAsync("/"); Assert.Contains("Consultar materiais", listing);
        var logout = await client.PostAsync("/Sair", new FormUrlEncodedContent(new Dictionary<string, string> { { "__RequestVerificationToken", Token(listing) } })); Assert.Equal(HttpStatusCode.Redirect, logout.StatusCode);
        Assert.Equal(HttpStatusCode.Redirect, (await client.GetAsync("/")).StatusCode);
    }
    private static string Token(string html) => WebUtility.HtmlDecode(Regex.Match(html, "name=\"__RequestVerificationToken\" type=\"hidden\" value=\"([^\"]+)\"").Groups[1].Value);
}

public sealed class CookieApplication(SqlFixture db) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.ConfigureServices(s => { s.RemoveAll<IDatabaseConnections>(); s.AddSingleton<IDatabaseConnections>(db); });
}

public sealed class TestApplication(SqlFixture db) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?> { { "Access:Administrators:0", "TEST\\operador" } }));
        builder.ConfigureServices(s => { s.RemoveAll<IDatabaseConnections>(); s.AddSingleton<IDatabaseConnections>(db); s.RemoveAll<IConfigureOptions<AuthenticationOptions>>(); s.AddAuthentication(o => { o.DefaultAuthenticateScheme = "Test"; o.DefaultChallengeScheme = "Test"; }).AddScheme<AuthenticationSchemeOptions, TestAuthentication>("Test", _ => { }); });
    }
}
public sealed class TestAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync() => Task.FromResult(Request.Headers.ContainsKey("X-Test-Anonymous") ? AuthenticateResult.NoResult() : AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, "TEST\\operador"), new Claim(ClaimTypes.Role, "Administrador")], "Test")), "Test")));
}
