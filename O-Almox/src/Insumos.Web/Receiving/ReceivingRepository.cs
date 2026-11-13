using Insumos.Web.Materials;
using Microsoft.Data.SqlClient;

namespace Insumos.Web.Receiving;

public sealed record ReceiptSummary(int Id, string Reference, bool Closed, int? OriginalLineId)
{
    public bool HasDifference { get; init; }
}
public sealed record ReceiptLine(int Id, string Code, string Description, string Unit,
    int Expected, long Counted, int? Mine, long Difference)
{
    public long Remaining => Math.Max(0, -Difference);
}
public sealed record Contribution(string Operator, DateTime? FinalizedAt);
public sealed record ReceiptDetails(ReceiptSummary Header, IReadOnlyList<ReceiptLine> Lines,
    IReadOnlyList<Contribution> Contributions, bool MyCountFinalized, IReadOnlyList<ReceiptSummary> Arrivals);

public sealed class ReceivingRepository(IDatabaseConnections connections)
{
    private const string Quantities = """
        OUTER APPLY (
            SELECT SUM(CAST(Quantity AS bigint)) Total,
                MAX(CASE WHEN OperatorId=@actor THEN Quantity END) Mine
            FROM app.ReceiptCount WHERE LineId=line.Id
        ) counts
        OUTER APPLY (
            SELECT SUM(CAST(quantity.Quantity AS bigint)) Total
            FROM app.Receipt arrival
            JOIN app.ReceiptLine item ON item.ReceiptId=arrival.Id
            JOIN app.ReceiptCount quantity ON quantity.LineId=item.Id
            WHERE arrival.OriginalLineId=line.Id AND arrival.ClosedAt IS NOT NULL
        ) arrivals
        """;

    public async Task<IReadOnlyList<ReceiptSummary>> ListAsync(CancellationToken ct)
    {
        await using var connection = await connections.OpenAsync(ct);
        using var command = Command(connection, $"""
            SELECT TOP (100) receipt.Id, receipt.Reference, receipt.ClosedAt, receipt.OriginalLineId,
                CAST(CASE WHEN EXISTS (
                    SELECT 1 FROM app.ReceiptLine line
                    {Quantities}
                    WHERE line.ReceiptId=receipt.Id
                    AND COALESCE(counts.Total,0)+COALESCE(arrivals.Total,0)<>line.Expected
                ) THEN 1 ELSE 0 END AS bit)
            FROM app.Receipt receipt
            WHERE receipt.OriginalLineId IS NULL ORDER BY receipt.Id DESC;
            """, ("actor", 0));
        var receipts = new List<ReceiptSummary>();
        await using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            receipts.Add(ReadHeader(reader) with { HasDifference = reader.GetBoolean(4) });
        return receipts;
    }

    public async Task<ReceiptDetails?> GetAsync(int receipt, int actor, CancellationToken ct)
    {
        await using var connection = await connections.OpenAsync(ct);
        using var command = Command(connection, $"""
            SELECT Id, Reference, ClosedAt, OriginalLineId FROM app.Receipt WHERE Id=@receipt;
            SELECT line.Id, line.Code, line.Description, line.Unit, line.Expected,
                   COALESCE(counts.Total, 0), counts.Mine,
                   COALESCE(counts.Total, 0) + COALESCE(arrivals.Total, 0) - line.Expected
            FROM app.ReceiptLine line
            {Quantities}
            WHERE line.ReceiptId=@receipt ORDER BY line.Id;
            SELECT operator.Username, submission.FinalizedAt, submission.OperatorId
            FROM app.ReceiptSubmission submission JOIN app.Operator operator ON operator.Id=submission.OperatorId
            WHERE submission.ReceiptId=@receipt ORDER BY operator.Username;
            SELECT arrival.Id, arrival.Reference, arrival.ClosedAt, arrival.OriginalLineId
            FROM app.Receipt arrival JOIN app.ReceiptLine original ON original.Id=arrival.OriginalLineId
            WHERE original.ReceiptId=@receipt ORDER BY arrival.Id;
            """, ("receipt", receipt), ("actor", actor));
        await using var reader = await command.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return null;
        var header = ReadHeader(reader);
        await reader.NextResultAsync(ct);
        var lines = new List<ReceiptLine>();
        while (await reader.ReadAsync(ct))
            lines.Add(new(reader.GetInt32(0), reader.GetString(1), reader.GetString(2),
                reader.GetString(3), reader.GetInt32(4), reader.GetInt64(5),
                reader.IsDBNull(6) ? null : reader.GetInt32(6), reader.GetInt64(7)));
        await reader.NextResultAsync(ct);
        var contributions = new List<Contribution>();
        bool finalized = false;
        while (await reader.ReadAsync(ct))
        {
            DateTime? time = reader.IsDBNull(1) ? null : reader.GetDateTime(1);
            contributions.Add(new(reader.GetString(0), time));
            finalized |= time.HasValue && reader.GetInt32(2) == actor;
        }
        await reader.NextResultAsync(ct);
        var arrivals = new List<ReceiptSummary>();
        while (await reader.ReadAsync(ct))
            arrivals.Add(ReadHeader(reader));
        return new(header, lines, contributions, finalized, arrivals);
    }

    public Task<int> CreateAsync(string reference, int actor, CancellationToken ct) =>
        WriteAsync("""
            INSERT app.Receipt(Reference,CreatedBy) OUTPUT inserted.Id VALUES(@reference,@actor);
            """, ct, ("reference", reference), ("actor", actor));

    public Task<int> AddLineAsync(int receipt, int material, int expected, CancellationToken ct) =>
        WriteAsync(OpenReceipt + """
            IF EXISTS (SELECT 1 FROM app.Receipt WHERE Id=@receipt AND OriginalLineId IS NOT NULL)
                THROW 51000, 'Uma chegada vinculada recebe somente o item da falta original.', 1;
            IF EXISTS (SELECT 1 FROM app.ReceiptSubmission WHERE ReceiptId=@receipt)
                THROW 51000, 'O romaneio já está em conferência.', 1;
            IF EXISTS (SELECT 1 FROM app.ReceiptLine WHERE ReceiptId=@receipt AND MaterialId=@material)
                THROW 51000, 'Este material já está no romaneio.', 1;
            INSERT app.ReceiptLine(ReceiptId,MaterialId,Code,Description,Unit,Expected)
            SELECT @receipt,Id,Code,Description,Unit,@expected FROM app.Material WHERE Id=@material AND Active=1;
            IF @@ROWCOUNT=0 THROW 51000, 'Selecione um material ativo.', 1;
            SELECT @receipt;
            """, ct, ("receipt", receipt), ("material", material), ("expected", expected));

    public Task<int> SaveCountAsync(int receipt, int line, int actor, int quantity, CancellationToken ct) =>
        WriteAsync(OpenReceipt + """
            IF NOT EXISTS (SELECT 1 FROM app.ReceiptLine WHERE Id=@line AND ReceiptId=@receipt)
                THROW 51000, 'Material fora deste recebimento.', 1;
            IF EXISTS (SELECT 1 FROM app.ReceiptSubmission WHERE ReceiptId=@receipt AND OperatorId=@actor AND FinalizedAt IS NOT NULL)
                THROW 51000, 'Sua contagem já foi finalizada.', 1;
            IF NOT EXISTS (SELECT 1 FROM app.ReceiptSubmission WHERE ReceiptId=@receipt AND OperatorId=@actor)
                INSERT app.ReceiptSubmission(ReceiptId,OperatorId) VALUES(@receipt,@actor);
            UPDATE app.ReceiptCount SET Quantity=@quantity, RecordedAt=SYSUTCDATETIME()
            WHERE LineId=@line AND OperatorId=@actor AND Quantity<>@quantity;
            IF NOT EXISTS (SELECT 1 FROM app.ReceiptCount WHERE LineId=@line AND OperatorId=@actor)
                INSERT app.ReceiptCount(LineId,OperatorId,Quantity) VALUES(@line,@actor,@quantity);
            SELECT @receipt;
            """, ct, ("receipt", receipt), ("line", line), ("actor", actor), ("quantity", quantity));

    public Task<int> FinalizeCountAsync(int receipt, int actor, CancellationToken ct) =>
        WriteAsync(OpenReceipt + """
            UPDATE app.ReceiptSubmission SET FinalizedAt=COALESCE(FinalizedAt,SYSUTCDATETIME())
            WHERE ReceiptId=@receipt AND OperatorId=@actor;
            IF @@ROWCOUNT=0 THROW 51000, 'Registre pelo menos uma quantidade.', 1;
            SELECT @receipt;
            """, ct, ("receipt", receipt), ("actor", actor));

    public Task<int> CloseAsync(int receipt, int actor, CancellationToken ct) =>
        WriteAsync(OpenReceipt + """
            IF NOT EXISTS (SELECT 1 FROM app.ReceiptSubmission WHERE ReceiptId=@receipt)
                THROW 51000, 'Registre uma contagem antes de concluir.', 1;
            IF EXISTS (SELECT 1 FROM app.ReceiptSubmission WHERE ReceiptId=@receipt AND FinalizedAt IS NULL)
                THROW 51000, 'Ainda há contagens individuais em andamento.', 1;
            UPDATE app.Receipt SET ClosedAt=SYSUTCDATETIME(),ClosedBy=@actor WHERE Id=@receipt;
            SELECT @receipt;
            """, ct, ("receipt", receipt), ("actor", actor));

    public Task<int> AddArrivalAsync(int receipt, int line, int actor, CancellationToken ct) =>
        WriteAsync("""
            DECLARE @reference nvarchar(80), @balance bigint, @arrival int;
            SELECT @reference=Reference FROM app.Receipt WITH (UPDLOCK,HOLDLOCK)
            WHERE Id=@receipt AND ClosedAt IS NOT NULL AND OriginalLineId IS NULL;
            IF @reference IS NULL THROW 51000, 'Selecione um recebimento original concluído.', 1;
            IF EXISTS (SELECT 1 FROM app.Receipt WHERE OriginalLineId=@line AND ClosedAt IS NULL)
                THROW 51000, 'Conclua a chegada vinculada em andamento.', 1;
            SELECT @balance=Expected-COALESCE((SELECT SUM(CAST(Quantity AS bigint))
                FROM app.ReceiptCount WHERE LineId=@line),0)
            FROM app.ReceiptLine WHERE Id=@line AND ReceiptId=@receipt;
            SELECT @balance=@balance-COALESCE(SUM(CASE WHEN totals.Quantity>item.Expected
                THEN CAST(item.Expected AS bigint) ELSE totals.Quantity END),0)
            FROM app.Receipt arrival JOIN app.ReceiptLine item ON item.ReceiptId=arrival.Id
            CROSS APPLY (SELECT SUM(CAST(Quantity AS bigint)) Quantity FROM app.ReceiptCount WHERE LineId=item.Id) totals
            WHERE arrival.OriginalLineId=@line AND arrival.ClosedAt IS NOT NULL;
            IF @balance IS NULL OR @balance<=0 THROW 51000, 'Este item não tem falta pendente.', 1;
            INSERT app.Receipt(Reference,CreatedBy,OriginalLineId) VALUES(@reference,@actor,@line);
            SET @arrival=CONVERT(int,SCOPE_IDENTITY());
            INSERT app.ReceiptLine(ReceiptId,MaterialId,Code,Description,Unit,Expected)
            SELECT @arrival,MaterialId,Code,Description,Unit,@balance FROM app.ReceiptLine WHERE Id=@line;
            SELECT @arrival;
            """, ct, ("receipt", receipt), ("line", line), ("actor", actor));

    private const string OpenReceipt = """
        IF NOT EXISTS (SELECT 1 FROM app.Receipt WITH (UPDLOCK,HOLDLOCK) WHERE Id=@receipt AND ClosedAt IS NULL)
            THROW 51000, 'Este recebimento está indisponível ou já foi concluído.', 1;

        """;

    private async Task<int> WriteAsync(string sql, CancellationToken ct, params (string Name, object Value)[] parameters)
    {
        await using var connection = await connections.OpenAsync(ct);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        using var command = Command(connection, sql, parameters);
        command.Transaction = transaction;
        try
        {
            int result = Convert.ToInt32(await command.ExecuteScalarAsync(ct));
            await transaction.CommitAsync(ct);
            return result;
        }
        catch (SqlException error) when (error.Number == 51000)
        {
            throw new InvalidOperationException(error.Message, error);
        }
    }

    private static SqlCommand Command(SqlConnection connection, string sql, params (string Name, object Value)[] parameters)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in parameters)
            command.Parameters.AddWithValue("@" + name, value);
        return command;
    }

    private static ReceiptSummary ReadHeader(SqlDataReader reader) =>
        new(reader.GetInt32(0), reader.GetString(1), !reader.IsDBNull(2),
            reader.IsDBNull(3) ? null : reader.GetInt32(3));
}
