using Insumos.Web.Receiving;

namespace Insumos.Tests;

public sealed class ReceivingTests(SqlFixture db) : IClassFixture<SqlFixture>
{
    [Fact]
    public async Task PartialArrivalsReduceOriginalShortageWithoutChangingOriginalCounts()
    {
        await using var connection = await db.OpenAsync(default);
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT app.Operator(Username,PasswordHash) VALUES(N'conferente1',N'fixture'),(N'conferente2',N'fixture');
            INSERT app.Material(Code,Description,Category,Unit,Tracking)
            OUTPUT inserted.Id VALUES(N'REC-001',N'Exemplo de conferência',N'INSUMOS',N'UN',N'QUANTIDADE');
            """;
        int material = Convert.ToInt32(await command.ExecuteScalarAsync());
        var repository = new ReceivingRepository(db);
        int receipt = await repository.CreateAsync("GE-TESTE", 1, default);
        await repository.AddLineAsync(receipt, material, 167, default);
        int line = Assert.Single((await repository.GetAsync(receipt, 1, default))!.Lines).Id;
        await repository.SaveCountAsync(receipt, line, 1, 60, default);
        await repository.SaveCountAsync(receipt, line, 1, 60, default);
        await repository.SaveCountAsync(receipt, line, 2, 80, default);
        await repository.FinalizeCountAsync(receipt, 1, default);
        await Assert.ThrowsAsync<InvalidOperationException>(() => repository.CloseAsync(receipt, 1, default));
        await repository.FinalizeCountAsync(receipt, 2, default);
        await repository.CloseAsync(receipt, 1, default);
        await Assert.ThrowsAsync<InvalidOperationException>(() => repository.SaveCountAsync(receipt, line, 1, 99, default));
        Assert.Equal(27, Assert.Single((await repository.GetAsync(receipt, 1, default))!.Lines).Remaining);
        Assert.True(Assert.Single(await repository.ListAsync(default)).HasDifference);

        foreach (var (quantity, balance) in new[] { (10, 17), (17, 0) })
        {
            int arrival = await repository.AddArrivalAsync(receipt, line, 1, default);
            var arrivalLine = Assert.Single((await repository.GetAsync(arrival, 1, default))!.Lines);
            await repository.SaveCountAsync(arrival, arrivalLine.Id, 1, quantity, default);
            await repository.FinalizeCountAsync(arrival, 1, default);
            await repository.CloseAsync(arrival, 1, default);
            var original = Assert.Single((await repository.GetAsync(receipt, 1, default))!.Lines);
            Assert.Equal(140, original.Counted);
            Assert.Equal(balance, original.Remaining);
            Assert.Equal(balance > 0, Assert.Single(await repository.ListAsync(default)).HasDifference);
        }
        Assert.Equal(2, (await repository.GetAsync(receipt, 1, default))!.Arrivals.Count);
        await Assert.ThrowsAsync<InvalidOperationException>(() => repository.AddArrivalAsync(receipt, line, 1, default));
    }
}
