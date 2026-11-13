using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Options;

if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException("Esta ferramenta local usa proteção de dados do Windows.");
var directory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Insumos");
var file = Path.Combine(directory, "operadores-dev.protected");
if (args.FirstOrDefault() == "show")
{
    var clear = ProtectedData.Unprotect(await File.ReadAllBytesAsync(file), null, DataProtectionScope.CurrentUser);
    Console.WriteLine(Encoding.UTF8.GetString(clear));
    CryptographicOperations.ZeroMemory(clear); return;
}
if (args.FirstOrDefault() != "seed") throw new ArgumentException("Use seed para preparar os operadores ou show para visualizar localmente as credenciais.");
Directory.CreateDirectory(directory);
if (File.Exists(file)) { Console.WriteLine("Credenciais já preparadas. Nenhuma senha foi modificada."); return; }
var credentials = new Dictionary<string, string>();
var hasher = new PasswordHasher<string>(Options.Create(new PasswordHasherOptions { IterationCount = 210000 }));
await using var connection = new SqlConnection("Server=lpc:localhost\\SQLEXPRESS;Database=Insumos_Dev;Integrated Security=True;Encrypt=False");
await connection.OpenAsync(); await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync();
for (int index = 1; index <= 4; index++)
{
    string name = "operador" + index;
    using var exists = connection.CreateCommand(); exists.Transaction = transaction; exists.CommandText = "SELECT COUNT(*) FROM app.Operator WHERE Username=@Name"; exists.Parameters.Add("@Name", SqlDbType.NVarChar, 80).Value = name;
    if (Convert.ToInt32(await exists.ExecuteScalarAsync()) > 0) throw new InvalidOperationException("Operador já existe. Revisar a recuperação de acesso sem substituir senhas existentes.");
    string password = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24)); credentials[name] = password;
    using var insert = connection.CreateCommand(); insert.Transaction = transaction; insert.CommandText = "INSERT app.Operator(Username,PasswordHash) VALUES(@Name,@Hash)";
    insert.Parameters.Add("@Name", SqlDbType.NVarChar, 80).Value = name; insert.Parameters.Add("@Hash", SqlDbType.NVarChar, 500).Value = hasher.HashPassword(name, password); await insert.ExecuteNonQueryAsync();
}
var clearBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(credentials, new JsonSerializerOptions { WriteIndented = true }));
var encrypted = ProtectedData.Protect(clearBytes, null, DataProtectionScope.CurrentUser); CryptographicOperations.ZeroMemory(clearBytes);
await File.WriteAllBytesAsync(file, encrypted);
await transaction.CommitAsync();
Console.WriteLine("Quatro operadores preparados. Credenciais protegidas pelo Windows fora do repositório. Use show somente no seu terminal local.");
