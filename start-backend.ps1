$ErrorActionPreference = "Stop"
$healthUrl = "http://localhost:3000/api/health"

try {
  Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2 | Out-Null
  Write-Output "Server running on http://localhost:3000 (already running)"
  exit 0
} catch {
  # Start the development server if the health endpoint is not responding.
}

$serverRoot = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "server"
if (-not (Test-Path (Join-Path $serverRoot ".env"))) {
  throw "server/.env is missing. Add SUPABASE_URL and SUPABASE_SECRET_KEY."
}

Set-Location $serverRoot
& npm.cmd run dev
exit $LASTEXITCODE
