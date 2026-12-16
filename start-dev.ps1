$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$serverRoot = Join-Path $projectRoot "server"

if (-not (Test-Path (Join-Path $serverRoot ".env"))) {
  throw "server/.env is missing. Add SUPABASE_URL and SUPABASE_SECRET_KEY first."
}

$healthUrl = "http://localhost:3000/api/health"
try {
  $health = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
  Write-Host "Backend is already running at $healthUrl" -ForegroundColor Green
} catch {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { throw "Node.js was not found. Install Node.js, then run this script again." }

  $backend = Start-Process -FilePath $node.Source `
    -ArgumentList "launch-with-proxy.cjs", "--watch", "server.js" `
    -WorkingDirectory $serverRoot `
    -PassThru -WindowStyle Hidden

  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    Start-Sleep -Seconds 1
    try {
      Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2 | Out-Null
      $ready = $true
      break
    } catch {
      if ($backend.HasExited) { throw "Backend stopped during startup. Check server/.env and server logs." }
    }
  }

  if (-not $ready) { throw "Backend did not become ready at $healthUrl within 30 seconds." }
  Write-Host "Backend is ready at $healthUrl" -ForegroundColor Green
}

$pageUrl = "http://127.0.0.1:5500/index.html"
try {
  Invoke-WebRequest -Uri $pageUrl -Method Head -TimeoutSec 2 | Out-Null
  Start-Process $pageUrl
  Write-Host "Opened $pageUrl" -ForegroundColor Green
} catch {
  Write-Host "Backend is ready, but Live Server is not responding on port 5500." -ForegroundColor Yellow
  Write-Host "In VS Code, right-click index.html and choose Open with Live Server." -ForegroundColor Yellow
  Write-Host "If you use another Live Server port, update the URL in start-dev.ps1 and allow that origin in server/src/app.js." -ForegroundColor Yellow
}

Write-Host "Products load from Supabase. Check http://localhost:3000/api/health/db if the product list is empty." -ForegroundColor Cyan
