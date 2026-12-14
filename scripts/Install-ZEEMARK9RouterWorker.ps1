[CmdletBinding()]
param(
    [ValidateSet("LB", "EG")]
    [string]$CountryCode = "LB"
)

$ErrorActionPreference = "Stop"
$repo = "https://github.com/forexedgelablb/zeemark.git"
$branch = "feat/render-agent-service-pilot"
$installRoot = Join-Path $env:LOCALAPPDATA "ZEEMARK\agent-worker"
$configRoot = Join-Path $env:APPDATA "ZEEMARK"
$configPath = Join-Path $configRoot "worker.json"
$tokenPath = Join-Path $configRoot "worker-token.dpapi"
$cloudUrl = "https://zeemark-agent-$($CountryCode.ToLower())-pilot.onrender.com"
$routerModelsUrl = "http://127.0.0.1:20128/v1/models"

Write-Host "ZEEMARK local worker setup — read-only checks first."

try {
    $cloudHealth = Invoke-RestMethod -Method Get -Uri "$cloudUrl/healthz" -TimeoutSec 10
} catch {
    throw "ZEEMARK cloud agent is not reachable. No local worker setup was changed."
}
if (-not $cloudHealth.queueEnabled -or -not $cloudHealth.workerEnabled) {
    throw "Cloud queue/worker is not enabled yet. Finish the reviewed database and Render setup before pairing this PC."
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { throw "Node.js 20+ is required. Install Node.js, then rerun this script." }
$nodeVersion = (& node -p "process.versions.node").Trim()
if ([version]$nodeVersion -lt [version]"20.0") { throw "Node.js 20+ is required. Detected $nodeVersion." }

$git = Get-Command git -ErrorAction SilentlyContinue
if (-not $git) { throw "Git is required to download the ZEEMARK worker." }

try {
    $modelsResponse = Invoke-RestMethod -Method Get -Uri $routerModelsUrl -TimeoutSec 4
} catch {
    throw "9Router is not reachable at localhost:20128. Start 9Router and rerun setup. No settings were changed."
}
$modelIds = @()
if ($modelsResponse.data) {
    $modelIds = @($modelsResponse.data | ForEach-Object { $_.id } | Where-Object { $_ -is [string] -and $_ })
} elseif ($modelsResponse.models) {
    $modelIds = @($modelsResponse.models | ForEach-Object { $_.id } | Where-Object { $_ -is [string] -and $_ })
}
if ($modelIds.Count -eq 0) { throw "9Router is reachable, but no model IDs were discovered. Check its model configuration." }

Write-Host "Detected 9Router models:"
for ($i = 0; $i -lt $modelIds.Count; $i++) { Write-Host "[$($i + 1)] $($modelIds[$i])" }
$modelChoice = Read-Host "Choose model number (default 1)"
if ([string]::IsNullOrWhiteSpace($modelChoice)) { $modelChoice = "1" }
$selectedIndex = 0
if (-not [int]::TryParse($modelChoice, [ref]$selectedIndex) -or $selectedIndex -lt 1 -or $selectedIndex -gt $modelIds.Count) {
    throw "Invalid model selection."
}
$selectedModel = $modelIds[$selectedIndex - 1]
$freeConfirmation = Read-Host "Confirm this model is local or explicitly no-cost and cannot trigger paid provider usage. Type YES to continue"
if ($freeConfirmation -cne "YES") { throw "Worker setup stopped. No model was activated." }

$probeBody = @{
    model = $selectedModel
    stream = $false
    max_tokens = 24
    messages = @(@{ role = "user"; content = "Reply with READY only." })
} | ConvertTo-Json -Depth 5
try {
    $probe = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:20128/v1/chat/completions" -ContentType "application/json" -Body $probeBody -TimeoutSec 90
} catch {
    throw "The selected 9Router model failed its harmless text probe. No worker was installed."
}
if (-not $probe.choices -or -not $probe.choices[0].message.content) {
    throw "The selected 9Router model returned no text. No worker was installed."
}
Write-Host "9Router text capability probe passed."

New-Item -ItemType Directory -Force -Path $configRoot | Out-Null
$secureToken = Read-Host "Paste the ZEEMARK worker token from the private Render environment, then press Enter" -AsSecureString
if ($secureToken.Length -lt 24) { throw "Worker token must be at least 24 characters." }
$secureToken | ConvertFrom-SecureString | Set-Content -Path $tokenPath -Encoding ASCII

if (-not (Test-Path (Join-Path $installRoot ".git"))) {
    New-Item -ItemType Directory -Force -Path (Split-Path $installRoot -Parent) | Out-Null
    & git clone --depth 1 --branch $branch $repo $installRoot
    if ($LASTEXITCODE -ne 0) { throw "Could not clone the ZEEMARK worker repository." }
} else {
    Push-Location $installRoot
    try {
        & git fetch origin $branch
        if ($LASTEXITCODE -ne 0) { throw "Could not fetch ZEEMARK worker updates." }
        & git checkout $branch
        & git pull --ff-only origin $branch
        if ($LASTEXITCODE -ne 0) { throw "Could not fast-forward the ZEEMARK worker." }
    } finally { Pop-Location }
}

$config = [ordered]@{
    countryCode = $CountryCode
    cloudUrl = $cloudUrl
    model = $selectedModel
    workerId = "zeemark-$($CountryCode.ToLower())-$($env:COMPUTERNAME)"
    repositoryPath = $installRoot
}
$config | ConvertTo-Json | Set-Content -Path $configPath -Encoding UTF8

Push-Location $installRoot
try {
    if (Get-Command corepack -ErrorAction SilentlyContinue) {
        & corepack pnpm install --no-frozen-lockfile
    } elseif (Get-Command pnpm -ErrorAction SilentlyContinue) {
        & pnpm install --no-frozen-lockfile
    } else {
        throw "pnpm/Corepack is required. Install pnpm, then rerun this setup."
    }
    if ($LASTEXITCODE -ne 0) { throw "ZEEMARK worker dependencies could not be installed." }
} finally { Pop-Location }

$launcher = Join-Path $installRoot "scripts\Start-ZEEMARK9RouterWorker.ps1"
$taskName = "ZEEMARK-$CountryCode-Agent-Worker"
$action = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$launcher`" -CountryCode $CountryCode"
& schtasks.exe /Create /SC ONLOGON /TN $taskName /TR $action /F | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Warning "Could not register automatic logon startup. The worker can still be started manually." }

Write-Host "Setup files are ready. The cloud queue must be enabled and the worker token must match Render."
Write-Host "To start now: powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$launcher`" -CountryCode $CountryCode"
