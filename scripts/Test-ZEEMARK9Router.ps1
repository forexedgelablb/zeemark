[CmdletBinding()]
param(
    [ValidateRange(250, 10000)]
    [int]$TimeoutMs = 2500
)

$ErrorActionPreference = "Stop"
$hostAddress = "127.0.0.1"
$port = 20128
$baseUrl = "http://$($hostAddress):$port/v1"
$tcp = $null
$portReachable = $false
$modelsStatus = "not_checked"
$modelIds = @()
$processNames = @()

try {
    $tcp = [System.Net.Sockets.TcpClient]::new()
    $connect = $tcp.BeginConnect($hostAddress, $port, $null, $null)
    if ($connect.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
        $tcp.EndConnect($connect)
        $portReachable = $true
    }
} catch {
    $portReachable = $false
} finally {
    if ($tcp) { $tcp.Dispose() }
}

foreach ($name in @("9router", "9Router", "9router.exe")) {
    try {
        $found = Get-Process -Name $name -ErrorAction SilentlyContinue
        foreach ($process in $found) {
            if ($process.ProcessName -notin $processNames) {
                $processNames += $process.ProcessName
            }
        }
    } catch { }
}

if ($portReachable) {
    try {
        $response = Invoke-RestMethod -Method Get -Uri "$baseUrl/models" -TimeoutSec ([Math]::Max(1, [Math]::Ceiling($TimeoutMs / 1000)))
        $modelsStatus = "available"
        if ($response.data) {
            $modelIds = @($response.data | ForEach-Object {
                if ($_.id -is [string]) { $_.id }
            } | Where-Object { $_ })
        } elseif ($response.models) {
            $modelIds = @($response.models | ForEach-Object {
                if ($_.id -is [string]) { $_.id }
            } | Where-Object { $_ })
        }
    } catch {
        $statusCode = $null
        try { $statusCode = [int]$_.Exception.Response.StatusCode } catch { }
        if ($statusCode -eq 401 -or $statusCode -eq 403) {
            $modelsStatus = "authentication_required"
        } elseif ($statusCode) {
            $modelsStatus = "http_$statusCode"
        } else {
            $modelsStatus = "unavailable"
        }
    }
}

$result = [ordered]@{
    service = "ZEEMARK 9Router local diagnostic"
    endpoint = $baseUrl
    portReachable = $portReachable
    modelsEndpointStatus = $modelsStatus
    modelIds = @($modelIds)
    detectedProcessNames = @($processNames)
    textGenerationProbe = "not_run"
    secretsRead = $false
    configurationChanged = $false
    publicPortsOpened = $false
    recommendation = if (-not $portReachable) {
        "Start 9Router locally, then rerun this diagnostic."
    } elseif ($modelsStatus -eq "authentication_required") {
        "9Router is reachable; model discovery requires authentication. This diagnostic deliberately does not read or request credentials."
    } elseif ($modelsStatus -eq "available" -and $modelIds.Count -gt 0) {
        "9Router and model discovery are reachable. No model generation request was sent."
    } elseif ($modelsStatus -eq "available") {
        "9Router is reachable, but no model IDs were found in the response."
    } else {
        "The local endpoint is reachable, but model discovery did not complete. Check the 9Router local API configuration."
    }
}
$result | ConvertTo-Json -Depth 6
