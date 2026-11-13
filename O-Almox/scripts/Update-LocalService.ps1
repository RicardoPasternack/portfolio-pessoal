$ErrorActionPreference = 'Stop'
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Abra o PowerShell como administrador para atualizar o serviço InsumosWeb.'
}

$publish = Join-Path (Split-Path -Parent $PSScriptRoot) 'artifacts/publish'
$destination = Join-Path $env:ProgramData 'Insumos'
# Esta atualização muda somente o código compilado e o estilo da interface.
$files = @('Insumos.Web.dll', 'wwwroot/css/site.css')
$backup = Join-Path $destination ('backup-' + [guid]::NewGuid().ToString('N'))

foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath (Join-Path $publish $file) -PathType Leaf)) {
        throw "Arquivo do pacote ausente: $file"
    }
    if (-not (Test-Path -LiteralPath (Join-Path $destination $file) -PathType Leaf)) {
        throw "Arquivo instalado ausente: $file"
    }
}

New-Item -ItemType Directory -Path $backup | Out-Null
foreach ($file in $files) {
    Copy-Item -LiteralPath (Join-Path $destination $file) -Destination $backup
}

Stop-Service -Name InsumosWeb
try {
    foreach ($file in $files) {
        Copy-Item -LiteralPath (Join-Path $publish $file) -Destination (Join-Path $destination $file) -Force
    }
    Start-Service -Name InsumosWeb
    $ready = $false
    for ($attempt = 0; $attempt -lt 10 -and -not $ready; $attempt++) {
        try {
            $response = Invoke-WebRequest -Uri 'https://localhost:7443/Entrar' -UseBasicParsing -TimeoutSec 3
            $ready = $response.StatusCode -eq 200
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    if (-not $ready) { throw 'A tela de login não respondeu por HTTPS.' }
} catch {
    $failure = $_
    Stop-Service -Name InsumosWeb
    foreach ($file in $files) {
        Copy-Item -LiteralPath (Join-Path $backup (Split-Path -Leaf $file)) -Destination (Join-Path $destination $file) -Force
    }
    Start-Service -Name InsumosWeb
    throw $failure
}
Write-Output 'Atualização aplicada. Abra Recebimentos e recarregue a página.'
