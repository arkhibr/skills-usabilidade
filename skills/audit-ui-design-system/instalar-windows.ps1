<#
.SYNOPSIS
Instala a skill audit-ui-design-system no Windows e prepara o ambiente.

.DESCRIPTION
1. Confere o Node.js 24 ou superior e, se faltar, baixa o Node.js portátil do nodejs.org, com checksum, para %LOCALAPPDATA%\audit-ui-design-system\node. Não usa winget nem pede administrador.
2. Copia a skill para %USERPROFILE%\.claude\skills\audit-ui-design-system (ou CLAUDE_CONFIG_DIR\skills), sem node_modules.
3. Roda app\instalar.mjs, que instala as dependências e o Chromium e registra a skill.
No fim, abra o Claude Code e digite /audit-ui-design-system.

.PARAMETER Destino
Pasta de destino da skill.

.PARAMETER SemCopiar
Usa a pasta atual da skill, sem copiar.

.PARAMETER Verificar
Só confere o ambiente, sem instalar nem copiar nada.
#>
[CmdletBinding()]
param(
    [string]$Destino = (Join-Path $(if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.claude' }) 'skills\audit-ui-design-system'),
    [switch]$SemCopiar,
    [switch]$Verificar
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$NodeMinimo = 24

function Atualizar-Path {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Versao-Node {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return $null }
    $v = & node -p 'process.versions.node' 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $v) { return $null }
    return [version]$v
}

function Node-Pronto {
    $v = Versao-Node
    return ($null -ne $v -and $v.Major -ge $NodeMinimo)
}

# Node.js portátil: baixa o zip oficial, confere o SHA-256 publicado em SHASUMS256.txt, extrai para o perfil do usuário e põe no PATH do usuário.
function Instalar-NodePortatil {
    $arquitetura = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'win-arm64' } else { 'win-x64' }
    $base = "https://nodejs.org/dist/latest-v$NodeMinimo.x"
    $sums = (Invoke-WebRequest -UseBasicParsing "$base/SHASUMS256.txt").Content
    $linha = ($sums -split "`n" | Where-Object { $_ -match "node-v[\d.]+-$arquitetura\.zip\s*$" } | Select-Object -First 1)
    if (-not $linha) { Write-Host "FALTA node Não achei o pacote $arquitetura em $base."; exit 2 }
    $esperado, $nome = ($linha.Trim() -split '\s+')
    $tmp = Join-Path $env:TEMP ('audit-node-' + [guid]::NewGuid())
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    $zip = Join-Path $tmp $nome
    Write-Host "BAIXANDO $nome"
    Invoke-WebRequest -UseBasicParsing "$base/$nome" -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $esperado.ToLower()) {
        Remove-Item $tmp -Recurse -Force
        Write-Host 'FALTA node O checksum do download não confere. Tente de novo.'
        exit 2
    }
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $extraida = Get-ChildItem $tmp -Directory | Where-Object { $_.Name -like 'node-v*' } | Select-Object -First 1
    $dir = Join-Path $env:LOCALAPPDATA 'audit-ui-design-system\node'
    if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
    New-Item -ItemType Directory -Force -Path (Split-Path $dir) | Out-Null
    Move-Item $extraida.FullName $dir
    Remove-Item $tmp -Recurse -Force
    $atual = [Environment]::GetEnvironmentVariable('Path', 'User')
    if (($atual -split ';') -notcontains $dir) { [Environment]::SetEnvironmentVariable('Path', "$dir;$atual", 'User') }
    $env:Path = "$dir;$env:Path"
    return $dir
}

Atualizar-Path
$dirNodePortatil = Join-Path $env:LOCALAPPDATA 'audit-ui-design-system\node'
if (Test-Path (Join-Path $dirNodePortatil 'node.exe')) { $env:Path = "$dirNodePortatil;$env:Path" }

if (Node-Pronto) {
    Write-Host "OK node $(Versao-Node)"
}
elseif ($Verificar) {
    Write-Host "FALTA node necessario=$NodeMinimo+ Rode este instalador sem -Verificar para instalar."
    exit 2
}
else {
    Write-Host "INSTALANDO node (portátil, sem administrador, em $dirNodePortatil)"
    $null = Instalar-NodePortatil
    if (-not (Node-Pronto)) {
        Write-Host "FALTA node A instalação não concluiu. Instale o Node.js $NodeMinimo ou superior em https://nodejs.org e rode de novo."
        exit 2
    }
    Write-Host "INSTALADO node $(Versao-Node)"
    Write-Host 'AVISO node Abra uma nova janela do terminal para o Node.js entrar no PATH.'
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host 'AVISO git O Claude Code no Windows precisa do Git for Windows (https://git-scm.com/download/win).'
}

$origem = $PSScriptRoot
$alvo = $origem
if (-not $SemCopiar -and -not $Verificar -and ($origem.TrimEnd('\') -ne $Destino.TrimEnd('\'))) {
    Write-Host "COPIANDO skill para $Destino"
    New-Item -ItemType Directory -Force -Path $Destino | Out-Null
    robocopy $origem $Destino /E /XD node_modules .git /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) {
        Write-Host "FALTA copia Não foi possível copiar a skill para $Destino."
        exit 2
    }
    $alvo = $Destino
}

Push-Location $alvo
try {
    $argumentos = @('app\instalar.mjs')
    if ($Verificar) { $argumentos += '--verificar' }
    & node @argumentos
    $codigo = $LASTEXITCODE
}
finally {
    Pop-Location
}

if ($codigo -eq 0) {
    Write-Host "Skill pronta em $alvo. Abra o Claude Code e digite /audit-ui-design-system"
}
exit $codigo
