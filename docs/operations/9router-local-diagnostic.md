# ZEEMARK 9Router local diagnostic

This read-only Windows PowerShell diagnostic checks whether the existing 9Router API is reachable at \`http://127.0.0.1:20128/v1\` and, when available without authentication, lists model IDs from \`GET /models\`.

## Run

From the repository root in PowerShell:

\`\`\`powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\Test-ZEEMARK9Router.ps1
\`\`\`

Optional timeout:

\`\`\`powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\Test-ZEEMARK9Router.ps1 -TimeoutMs 5000
\`\`\`

## Safety behavior

- Read-only: it does not install, start, stop, or reconfigure 9Router.
- It does not read, print, request, or change provider credentials.
- It sends only a TCP connection check and a \`GET /models\` request.
- It does not send a generation request, so it cannot trigger model usage or paid inference.
- It does not create a tunnel, bind a public interface, or open a firewall port.
- It reports authentication-required responses without attempting to obtain credentials.

A reachable API with no model IDs is not considered ready for agent execution. Model compatibility must be tested separately against the selected model, and no paid fallback is permitted by default.

## Current integration boundary

The ZEEMARK runtime has a separate 9Router Chat Completions adapter. It is intentionally limited to the local loopback API and text-only calls. The cloud Render service cannot call this local endpoint directly. A future worker must initiate an authenticated outbound connection and accept only signed, country-scoped, allowlisted task envelopes. Do not expose port 20128 to the internet.
