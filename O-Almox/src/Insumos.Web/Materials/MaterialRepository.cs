using System.Data;
using System.Text.Json;
using Microsoft.Data.SqlClient;
namespace Insumos.Web.Materials;

public interface IDatabaseConnections { Task<SqlConnection> OpenAsync(CancellationToken ct); }
public sealed class DatabaseConnections(IConfiguration configuration) : IDatabaseConnections
{
    public async Task<SqlConnection> OpenAsync(CancellationToken ct)
    {
        var connection = new SqlConnection(configuration.GetConnectionString("Insumos") ?? throw new InvalidOperationException("Configure a conexão do banco."));
        try
        {
            await connection.OpenAsync(ct);
            using var check = connection.CreateCommand();
            check.CommandText = "SELECT CASE WHEN IS_SRVROLEMEMBER('sysadmin')=1 OR IS_MEMBER('db_owner')=1 OR HAS_PERMS_BY_NAME(DB_NAME(),'DATABASE','CREATE TABLE')=1 THEN 1 ELSE 0 END";
            if (Convert.ToInt32(await check.ExecuteScalarAsync(ct)) != 0) throw new InvalidOperationException("A aplicação exige identidade de banco sem privilégios administrativos.");
            return connection;
        }
        catch { await connection.DisposeAsync(); throw; }
    }
}
public sealed class MaterialRepository(IDatabaseConnections connections)
{
    private const string Columns = "Id,Code,Description,Category,Unit,Tracking,UnitPrice,Active,Version";
    public async Task<IReadOnlyList<Material>> ListAsync(string? search, string? category, CancellationToken ct)
    {
        await using var connection = await connections.OpenAsync(ct);
        using var command = connection.CreateCommand();
        command.CommandText = $"SELECT TOP(201) {Columns} FROM app.Material WHERE (@Search='' OR CHARINDEX(@Search,Code)>0 OR CHARINDEX(@Search,Description)>0) AND (@Category='' OR Category=@Category) ORDER BY Description,Id";
        command.Parameters.Add("@Search", SqlDbType.NVarChar, 200).Value = search?.Trim() ?? "";
        command.Parameters.Add("@Category", SqlDbType.NVarChar, 40).Value = category ?? "";
        var rows = new List<Material>(); await using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) rows.Add(Read(reader)); return rows;
    }
    public async Task<Material?> GetAsync(int id, CancellationToken ct) { await using var c = await connections.OpenAsync(ct); return await GetAsync(c, null, id, ct); }
    private static async Task<Material?> GetAsync(SqlConnection c, SqlTransaction? tx, int id, CancellationToken ct)
    {
        using var q = c.CreateCommand(); q.Transaction = tx; q.CommandText = $"SELECT {Columns} FROM app.Material WHERE Id=@Id"; q.Parameters.Add("@Id", SqlDbType.Int).Value = id;
        await using var r = await q.ExecuteReaderAsync(ct); return await r.ReadAsync(ct) ? Read(r) : null;
    }
    public async Task<int> SaveAsync(MaterialInput input, string actor, CancellationToken ct)
    {
        input.Normalize();
        System.ComponentModel.DataAnnotations.Validator.ValidateObject(input, new(input), validateAllProperties: true);
        ArgumentException.ThrowIfNullOrWhiteSpace(actor);
        if (actor.Length > 256) throw new ArgumentException("Identidade inválida.", nameof(actor));
        await using var c = await connections.OpenAsync(ct); await using var tx = (SqlTransaction)await c.BeginTransactionAsync(ct);
        try
        {
            var before = input.Id > 0 ? await GetAsync(c, tx, input.Id, ct) : null;
            using var q = c.CreateCommand(); q.Transaction = tx;
            q.CommandText = input.Id == 0 ? "INSERT app.Material(Code,Description,Category,Unit,Tracking,UnitPrice,Active) OUTPUT inserted.Id VALUES(@Code,@Description,@Category,@Unit,@Tracking,@Price,@Active)" : "UPDATE app.Material SET Code=@Code,Description=@Description,Category=@Category,Unit=@Unit,Tracking=@Tracking,UnitPrice=@Price,Active=@Active OUTPUT inserted.Id WHERE Id=@Id AND Version=@Version";
            q.Parameters.Add("@Code", SqlDbType.NVarChar, 50).Value = input.Code;
            q.Parameters.Add("@Description", SqlDbType.NVarChar, 200).Value = input.Description;
            q.Parameters.Add("@Category", SqlDbType.NVarChar, 40).Value = input.Category;
            q.Parameters.Add("@Unit", SqlDbType.NVarChar, 10).Value = input.Unit;
            q.Parameters.Add("@Tracking", SqlDbType.NVarChar, 10).Value = input.Tracking;
            var p = q.Parameters.Add("@Price", SqlDbType.Decimal); p.Precision = 18; p.Scale = 2; p.Value = (object?)input.UnitPrice ?? DBNull.Value;
            q.Parameters.Add("@Active", SqlDbType.Bit).Value = input.Active;
            if (input.Id > 0) { q.Parameters.Add("@Id", SqlDbType.Int).Value = input.Id; q.Parameters.Add("@Version", SqlDbType.Timestamp).Value = Convert.FromBase64String(input.Version); }
            var saved = await q.ExecuteScalarAsync(ct); if (saved is null) throw new MaterialConflictException(); int id = Convert.ToInt32(saved);
            var after = await GetAsync(c, tx, id, ct);
            using var audit = c.CreateCommand(); audit.Transaction = tx;
            audit.CommandText = "INSERT app.MaterialAudit(MaterialId,Actor,Operation,BeforeJson,AfterJson) VALUES(@Id,@Actor,@Operation,@Before,@After)";
            audit.Parameters.Add("@Id", SqlDbType.Int).Value = id; audit.Parameters.Add("@Actor", SqlDbType.NVarChar, 256).Value = actor;
            audit.Parameters.Add("@Operation", SqlDbType.NVarChar, 10).Value = input.Id == 0 ? "CRIACAO" : "EDICAO";
            audit.Parameters.Add("@Before", SqlDbType.NVarChar, -1).Value = before is null ? DBNull.Value : JsonSerializer.Serialize(before);
            audit.Parameters.Add("@After", SqlDbType.NVarChar, -1).Value = JsonSerializer.Serialize(after);
            await audit.ExecuteNonQueryAsync(ct); await tx.CommitAsync(ct); return id;
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627) { throw new DuplicateCodeException(); }
    }
    private static Material Read(SqlDataReader r) => new(r.GetInt32(0), r.GetString(1), r.GetString(2), r.GetString(3), r.GetString(4), r.GetString(5), r.IsDBNull(6) ? null : r.GetDecimal(6), r.GetBoolean(7), (byte[])r[8]);
}
