# Executar somente apos revisao e confirmacao: cria servico e confianca de certificado local.
# Usa o publish previamente preparado. Nao abre firewall nem escuta na rede local.
param([string]$PublishPath=(Join-Path (Split-Path -Parent $PSScriptRoot) 'artifacts/publish'))
$ErrorActionPreference='Stop'
$principal=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Execute este script em PowerShell como administrador, apos revisar suas alteracoes.'}
$destination=Join-Path $env:ProgramData 'Insumos'
if(-not(Test-Path -LiteralPath (Join-Path $PublishPath 'Insumos.Web.exe'))){throw 'Execute o publish documentado no README antes da instalacao.'}
if(Get-Service -Name InsumosWeb -ErrorAction SilentlyContinue){throw 'O servico ja existe. Atualizacoes exigem procedimento separado; nada foi substituido.'}
New-Item -ItemType Directory -Path $destination -Force | Out-Null
Copy-Item -Path (Join-Path $PublishPath '*') -Destination $destination -Recurse -Force
& sc.exe create InsumosWeb binPath= ('"'+(Join-Path $destination 'Insumos.Web.exe')+'"') start= demand obj= 'NT SERVICE\InsumosWeb'
if($LASTEXITCODE-ne 0){throw 'Nao foi possivel criar o servico.'}
& sc.exe sidtype InsumosWeb unrestricted
if($LASTEXITCODE-ne 0){throw 'Nao foi possivel configurar a identidade do servico.'}
$serviceSid=([Security.Principal.NTAccount]::new('NT SERVICE\InsumosWeb')).Translate([Security.Principal.SecurityIdentifier]).Value
& icacls.exe $destination /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' ('*'+$serviceSid+':(OI)(CI)RX') | Out-Null
if($LASTEXITCODE-ne 0){throw 'Falha na configuracao de permissoes dos arquivos.'}
$keys=Join-Path $destination 'keys';New-Item -ItemType Directory -Path $keys -Force | Out-Null
& icacls.exe $keys /grant:r ('*'+$serviceSid+':(OI)(CI)M') | Out-Null
if($LASTEXITCODE-ne 0){throw 'Falha na configuracao das chaves.'}
$certificate=New-SelfSignedCertificate -Subject 'CN=InsumosLocalDevelopment' -DnsName localhost -FriendlyName 'Insumos - desenvolvimento local' -CertStoreLocation Cert:\LocalMachine\My -NotAfter (Get-Date).AddMonths(6) -KeyAlgorithm RSA -KeyLength 3072 -KeyExportPolicy NonExportable -Provider 'Microsoft Software Key Storage Provider'
$rsa=[Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($certificate)
if($rsa -is [Security.Cryptography.RSACng]){$keyPath=Join-Path $env:ProgramData ('Microsoft/Crypto/Keys/'+$rsa.Key.UniqueName)}else{throw 'Tipo de chave nao suportado; revisar permissoes antes de iniciar.'}
$rsa.Dispose()
$acl=Get-Acl -LiteralPath $keyPath;$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($serviceSid),'Read','Allow'));Set-Acl -LiteralPath $keyPath -AclObject $acl
$store=[Security.Cryptography.X509Certificates.X509Store]::new('Root','LocalMachine');try{$store.Open('ReadWrite');$store.Add([Security.Cryptography.X509Certificates.X509Certificate2]::new($certificate.RawData))}finally{$store.Close()}
$settings=@{
 AllowedHosts='localhost;127.0.0.1';ConnectionStrings=@{Insumos='Server=lpc:localhost\SQLEXPRESS;Database=Insumos_Dev;Integrated Security=True;Encrypt=False'};
 Security=@{KeyDirectory=$keys};Kestrel=@{Endpoints=@{Https=@{Url='https://127.0.0.1:7443';Certificate=@{Subject=$certificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName,$false);Store='My';Location='LocalMachine';AllowInvalid=$false}}}}
}
$settings | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $destination 'appsettings.Local.json') -Encoding UTF8
$connection=[System.Data.SqlClient.SqlConnection]::new('Server=lpc:localhost\SQLEXPRESS;Database=Insumos_Dev;Integrated Security=True')
try{$connection.Open();$q=$connection.CreateCommand();$q.CommandText="IF SUSER_ID(N'NT SERVICE\InsumosWeb') IS NULL CREATE LOGIN [NT SERVICE\InsumosWeb] FROM WINDOWS; IF DATABASE_PRINCIPAL_ID(N'NT SERVICE\InsumosWeb') IS NULL CREATE USER [NT SERVICE\InsumosWeb] FOR LOGIN [NT SERVICE\InsumosWeb]; ALTER ROLE insumos_runtime ADD MEMBER [NT SERVICE\InsumosWeb];";[void]$q.ExecuteNonQuery()}finally{$connection.Dispose()}
Start-Service -Name InsumosWeb
Write-Output 'Servico iniciado somente em https://localhost:7443. Validar HTTPS, login e permissoes antes de usar.'
