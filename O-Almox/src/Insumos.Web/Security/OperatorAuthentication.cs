using System.Data;
using Insumos.Web.Materials;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
namespace Insumos.Web.Security;

public sealed class OperatorAuthentication(IDatabaseConnections connections, IPasswordHasher<string> hasher)
{
    private static readonly string DummyHash = new PasswordHasher<string>(Microsoft.Extensions.Options.Options.Create(new PasswordHasherOptions { IterationCount = 210000 })).HashPassword("", Guid.NewGuid().ToString());
    public async Task<int?> ValidateAsync(string username, string password, CancellationToken ct)
    {
        await using var c = await connections.OpenAsync(ct);
        // Serializa tentativas para que envios simultaneos nao contornem o bloqueio.
        await using var tx = (SqlTransaction)await c.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        using var q = c.CreateCommand(); q.Transaction = tx;
        q.CommandText = "SELECT Id,PasswordHash,Active,CASE WHEN LockedUntil>SYSUTCDATETIME() THEN 1 ELSE 0 END FROM app.Operator WITH(UPDLOCK) WHERE Username=@Username";
        q.Parameters.Add("@Username", SqlDbType.NVarChar, 80).Value = username;
        int? id = null; string? hash = null; bool available = false;
        await using (var r = await q.ExecuteReaderAsync(ct)) { if (await r.ReadAsync(ct)) { id = r.GetInt32(0); hash = r.GetString(1); available = r.GetBoolean(2) && r.GetInt32(3) == 0; } }
        // Trabalho equivalente para nomes desconhecidos; nao distinguir mensagens ao cliente.
        bool valid = hasher.VerifyHashedPassword(username, hash ?? DummyHash, password) != PasswordVerificationResult.Failed;
        if (id is not null)
        {
            using var update = c.CreateCommand(); update.Transaction = tx;
            update.CommandText = valid && available ? "UPDATE app.Operator SET FailedAttempts=0,LockedUntil=NULL WHERE Id=@Id" : "UPDATE app.Operator SET FailedAttempts=CASE WHEN LockedUntil<=SYSUTCDATETIME() THEN 1 ELSE FailedAttempts+1 END,LockedUntil=CASE WHEN LockedUntil>SYSUTCDATETIME() THEN LockedUntil WHEN LockedUntil<=SYSUTCDATETIME() THEN NULL WHEN FailedAttempts>=4 THEN DATEADD(minute,15,SYSUTCDATETIME()) ELSE NULL END WHERE Id=@Id";
            update.Parameters.Add("@Id", SqlDbType.Int).Value = id.Value; await update.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct); return valid && available ? id : null;
    }
    public async Task<bool> IsActiveAsync(string id, CancellationToken ct)
    {
        if (!int.TryParse(id, out var number)) return false;
        await using var c = await connections.OpenAsync(ct); using var q = c.CreateCommand(); q.CommandText = "SELECT COUNT(*) FROM app.Operator WHERE Id=@Id AND Active=1"; q.Parameters.Add("@Id", SqlDbType.Int).Value = number; return Convert.ToInt32(await q.ExecuteScalarAsync(ct)) == 1;
    }
}
