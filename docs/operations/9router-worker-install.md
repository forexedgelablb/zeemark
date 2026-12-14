# One-time ZEEMARK local worker setup

This is the only Windows-side pairing step. It is not ready to run until the cloud queue schema and worker token are configured.

## Preconditions
- 9Router is running on the Windows PC at `http://127.0.0.1:20128/v1`.
- A model is visible in `GET /models` and has been confirmed as local/no-cost. The installer requires an explicit `YES` confirmation; do not select a paid provider model.
- The reviewed Supabase queue schema has been applied to staging and production-approved.
- Render's private environment contains the matching country-scoped `ZEEMARK_AGENT_WORKER_TOKEN`, and queue/worker flags are enabled only after the end-to-end test plan is ready.
- Node.js 20+ and Git are installed. The installer uses Corepack/pnpm if available.

## Bootstrap from PowerShell

After the cloud worker token is issued, run this single command in PowerShell (replace LB only if an isolated Egypt worker service has been provisioned):

```powershell
$script = Join-Path $env:TEMP "Install-ZEEMARK9RouterWorker.ps1"; Invoke-WebRequest "https://raw.githubusercontent.com/forexedgelablb/zeemark/feat/render-agent-service-pilot/scripts/Install-ZEEMARK9RouterWorker.ps1" -OutFile $script; powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script -CountryCode LB
```

The installer:
1. Checks that the Render queue/worker is enabled, then checks Node and the local 9Router model list without reading provider secrets.
2. Requires explicit confirmation that the chosen model is no-cost, then runs a harmless local text capability probe.
3. Prompts for the worker token as a secure input and stores it encrypted using Windows DPAPI for the current Windows user.
4. Clones/updates the public ZEEMARK repository under `%LOCALAPPDATA%\ZEEMARK\agent-worker`.
5. Installs workspace dependencies and registers a Windows logon task.
6. Does not open an inbound port or alter 9Router provider settings.

## Current status
The script is prepared but should not be run yet: the production task-queue schema has not been applied and no worker token has been issued. The agent remains disabled until those gates are completed.
