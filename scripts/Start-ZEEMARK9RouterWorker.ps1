[CmdletBinding()]
param(
    [ValidateSet("LB", "EG")]
    [string]$CountryCode = "LB"
)

$ErrorActionPreference = "Stop"
$configRoot = Join-Path $env:APPDATA "ZEEMARK"
$configPath = Join-Path $configRoot "worker.json"
$tokenPath = Join-Path $configRoot "worker-token.dpapi"
if (-not (Test-Path $configPath) -or -not (Test-Path $tokenPath)) {
    throw "ZEEMARK worker is not configured. Run Install-ZEEMARK9RouterWorker.ps1 first."
}

$config = Get-Content -Raw -Path $configPath | ConvertFrom-Json
if ($config.countryCode -ne $CountryCode) { throw "Worker country configuration mismatch." }
$encryptedToken = (Get-Content -Raw -Path $tokenPath).Trim()
$secureToken = ConvertTo-SecureString $encryptedToken
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
try {
    $plainToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
}

$env:ZEEMARK_AGENT_URL = $config.cloudUrl
$env:ZEEMARK_AGENT_COUNTRY = $config.countryCode
$env:ZEEMARK_AGENT_WORKER_ID = $config.workerId
$env:ZEEMARK_AGENT_WORKER_TOKEN = $plainToken
$env:ZEEMARK_9ROUTER_MODEL = $config.model

Push-Location $config.repositoryPath
try {
    if (Get-Command corepack -ErrorAction SilentlyContinue) {
        & corepack pnpm --filter @zeemark/agent-worker start
    } else {
        & pnpm --filter @zeemark/agent-worker start
    }
    if ($LASTEXITCODE -ne 0) { throw "ZEEMARK worker process exited with an error." }
} finally {
    $plainToken = $null
    Remove-Item Env:ZEEMARK_AGENT_WORKER_TOKEN -ErrorAction SilentlyContinue
    Pop-Location
}
