param()

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$postgres = docker inspect dss-claude-postgres-test | ConvertFrom-Json
$redis = docker inspect dss-loc-redis-test | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $postgres[0].State.Running -or -not $redis[0].State.Running) {
  throw 'Disposable PostgreSQL and Redis containers must be running.'
}
$config = @{}
foreach ($entry in $postgres[0].Config.Env) {
  $parts = $entry -split '=', 2
  if ($parts.Count -eq 2) { $config[$parts[0]] = $parts[1] }
}
$pgPort = $postgres[0].NetworkSettings.Ports.'5432/tcp'[0]
$redisPort = $redis[0].NetworkSettings.Ports.'6379/tcp'[0]
if ($config.POSTGRES_DB -ne 'dss_test' -or $config.POSTGRES_USER -ne 'dss_test' -or
    $pgPort.HostIp -ne '127.0.0.1' -or $redisPort.HostIp -ne '127.0.0.1') {
  throw 'Unexpected disposable container identity or port binding.'
}

$dbName = 'dss_rl_ui_' + [guid]::NewGuid().ToString('N').Substring(0, 12)
$apiDir = Join-Path $root 'apps/api'
$webDir = Join-Path $root 'apps/web'
$workerDir = Join-Path $root 'apps/worker'
$uploadsDir = Join-Path $apiDir 'uploads'
$processes = @()
$created = $false
try {
  Push-Location (Join-Path $root 'packages/localization')
  try {
    node node_modules/typescript/bin/tsc -p tsconfig.json --emitDeclarationOnly
    if ($LASTEXITCODE -ne 0) { throw 'Localization declarations failed to build.' }
    node node_modules/esbuild/bin/esbuild src/index.ts --bundle --platform=node --format=cjs --outfile=dist/index.js --log-level=warning
    if ($LASTEXITCODE -ne 0) { throw 'Localization runtime failed to build.' }
  } finally { Pop-Location }
  docker exec dss-claude-postgres-test psql -U dss_test -d dss_test -v ON_ERROR_STOP=1 -c "CREATE DATABASE $dbName" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Could not create disposable database.' }
  $created = $true
  $env:DATABASE_URL = 'postgresql://dss_test:' + [uri]::EscapeDataString($config.POSTGRES_PASSWORD) + '@127.0.0.1:' + $pgPort.HostPort + '/' + $dbName
  $env:DSS_RESEARCH_TEST_DB_PORT = $pgPort.HostPort
  $env:REDIS_HOST = '127.0.0.1'
  $env:REDIS_PORT = $redisPort.HostPort
  $env:DSS_UPLOADS_DIR = $uploadsDir
  $env:CLAMAV_HOST = '127.0.0.1'
  $env:CLAMAV_PORT = '3310'
  $env:JWT_ACCESS_SECRET = 'research-lab-acceptance-access-secret'
  $env:JWT_REFRESH_SECRET = 'research-lab-acceptance-refresh-secret'
  $env:AUTH_2FA_ENCRYPTION_KEY = 'research-lab-acceptance-encryption-key-32'
  $env:WEB_ORIGINS = 'http://127.0.0.1:3100'
  $env:NEXT_PUBLIC_SITE_URL = 'http://127.0.0.1:3100'
  $env:NEXT_PUBLIC_API_URL = 'http://127.0.0.1:3111/api'
  $env:NEXT_PUBLIC_GRAPHQL_URL = 'http://127.0.0.1:3111/api/graphql'
  $env:NODE_ENV = 'development'

  Push-Location $apiDir
  try {
    node node_modules/prisma/build/index.js generate *> (Join-Path $PSScriptRoot 'acceptance-generate.log')
    if ($LASTEXITCODE -ne 0) { throw 'Prisma client generation failed.' }
    node node_modules/prisma/build/index.js migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Database migration failed.' }
    $seedLog = Join-Path $PSScriptRoot 'acceptance-seed.log'
    node --import tsx prisma/seed.ts *> $seedLog
    if ($LASTEXITCODE -ne 0) {
      Get-Content $seedLog -Tail 35
      throw 'Database seed failed.'
    }
  } finally { Pop-Location }

  $env:PORT = '3111'
  $processes += Start-Process node -ArgumentList 'node_modules/@nestjs/cli/bin/nest.js', 'start', '--watch' -WorkingDirectory $apiDir -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'acceptance-api.log') -RedirectStandardError (Join-Path $PSScriptRoot 'acceptance-api-error.log')
  Remove-Item Env:PORT
  $processes += Start-Process node -ArgumentList '--import', 'tsx', 'src/main.ts' -WorkingDirectory $workerDir -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'acceptance-worker.log') -RedirectStandardError (Join-Path $PSScriptRoot 'acceptance-worker-error.log')
  $env:PORT = '3100'
  $processes += Start-Process node -ArgumentList 'scripts/dev.mjs' -WorkingDirectory $webDir -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'acceptance-web.log') -RedirectStandardError (Join-Path $PSScriptRoot 'acceptance-web-error.log')
  Remove-Item Env:PORT

  $ready = $false
  for ($i = 0; $i -lt 90; $i++) {
    try {
      $api = Invoke-WebRequest 'http://127.0.0.1:3111/api/graphql' -Method Post -ContentType 'application/json' -Body '{"query":"{__typename}"}' -TimeoutSec 2
      $web = Invoke-WebRequest 'http://127.0.0.1:3100/research' -TimeoutSec 2
      if ($api.StatusCode -eq 200 -and $web.StatusCode -eq 200) { $ready = $true; break }
    } catch {}
    Start-Sleep -Seconds 2
  }
  if (-not $ready) { throw 'API or Web did not become ready within 180 seconds.' }
  Push-Location $root
  try {
    node tools/agent-helpers/research-lab/full-flow.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Research Lab full flow failed.' }
  } finally { Pop-Location }
} finally {
  foreach ($process in $processes) {
    taskkill /PID $process.Id /T /F 2>$null | Out-Null
  }
  if ($created) {
    docker exec dss-claude-postgres-test psql -U dss_test -d dss_test -v ON_ERROR_STOP=1 -c "DROP DATABASE $dbName WITH (FORCE)" | Out-Null
  }
}
