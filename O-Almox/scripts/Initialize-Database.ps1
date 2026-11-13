param([string]$Server='lpc:localhost\SQLEXPRESS',[switch]$SeedDemo)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$connection=[System.Data.SqlClient.SqlConnection]::new("Server=$Server;Database=master;Integrated Security=True;Connect Timeout=10")
try {
 $connection.Open()
 foreach($migration in @('001-bootstrap.sql','002-materials.sql','003-operators.sql','004-receiving.sql')) {
  $sql=Get-Content -LiteralPath (Join-Path $projectRoot "database/$migration") -Raw
  foreach($batch in [regex]::Split($sql,'(?im)^GO\s*\r?$')) {
   if(-not [string]::IsNullOrWhiteSpace($batch)){$command=$connection.CreateCommand();$command.CommandText=$batch;$command.CommandTimeout=60;[void]$command.ExecuteNonQuery()}
  }
 }
 if($SeedDemo){
  $transaction=$connection.BeginTransaction()
  try {
   $rows=Import-Csv -LiteralPath (Join-Path $projectRoot 'MATERIAIS_PROTOTIPO.csv') -Delimiter ';' -Encoding UTF8
   foreach($row in $rows){
    if($row.CODIGO_INTERNO -notmatch '^DEMO-\d{3}$'){throw 'A carga permite somente os exemplos DEMO.'}
    $unit=if($row.DESCRICAO -match ' - par$'){'PAR'}elseif($row.DESCRICAO -match ' - rolo$'){'ROLO'}else{'UN'}
    $tracking=if($row.CATEGORIA -eq 'CELULAR'){'IMEI1'}elseif($row.CATEGORIA -eq 'CONECTIVIDADE'){'ICCID'}elseif($row.CATEGORIA -eq 'INSTRUMENTAL'){'SERIE'}else{'QUANTIDADE'}
    $command=$connection.CreateCommand();$command.Transaction=$transaction
    $command.CommandText=@'
IF NOT EXISTS(SELECT 1 FROM app.Material WHERE Code=@Code)
BEGIN
 INSERT app.Material(Code,Description,Category,Unit,Tracking,UnitPrice,Active) VALUES(@Code,@Description,@Category,@Unit,@Tracking,NULL,1);
 DECLARE @Id int=CONVERT(int,SCOPE_IDENTITY());
 INSERT app.MaterialAudit(MaterialId,Actor,Operation,BeforeJson,AfterJson)
 SELECT @Id,ORIGINAL_LOGIN(),'CRIACAO',NULL,(SELECT Id,Code,Description,Category,Unit,Tracking,UnitPrice,Active FROM app.Material WHERE Id=@Id FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
END;
'@
    [void]$command.Parameters.Add('@Code',[System.Data.SqlDbType]::NVarChar,50);$command.Parameters['@Code'].Value=$row.CODIGO_INTERNO
    [void]$command.Parameters.Add('@Description',[System.Data.SqlDbType]::NVarChar,200);$command.Parameters['@Description'].Value=$row.DESCRICAO
    [void]$command.Parameters.Add('@Category',[System.Data.SqlDbType]::NVarChar,40);$command.Parameters['@Category'].Value=$row.CATEGORIA
    [void]$command.Parameters.Add('@Unit',[System.Data.SqlDbType]::NVarChar,10);$command.Parameters['@Unit'].Value=$unit
    [void]$command.Parameters.Add('@Tracking',[System.Data.SqlDbType]::NVarChar,10);$command.Parameters['@Tracking'].Value=$tracking
    [void]$command.ExecuteNonQuery()
   }
   $transaction.Commit()
  } catch {$transaction.Rollback();throw} finally {$transaction.Dispose()}
 }
 Write-Output 'Banco preparado. Identidade de execução e HTTPS devem ser configurados separadamente.'
}finally{$connection.Dispose()}
