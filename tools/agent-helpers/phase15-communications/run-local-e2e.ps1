param([Parameter(Mandatory = $true)][string]$TestFile, [switch]$Worker, [string]$TestName)

$container = docker inspect dss-claude-postgres-test | ConvertFrom-Json
if (-not $container -or $container[0].State.Running -ne $true) {
  throw 'Disposable PostgreSQL container is unavailable.'
}
$configuration = @{}
foreach ($entry in $container[0].Config.Env) {
  $parts = $entry -split '=', 2
  if ($parts.Count -eq 2) { $configuration[$parts[0]] = $parts[1] }
}
if ($configuration.POSTGRES_DB -ne 'dss_test' -or $configuration.POSTGRES_USER -ne 'dss_test') {
  throw 'The container is not the expected disposable dss_test database.'
}
$password = [uri]::EscapeDataString($configuration.POSTGRES_PASSWORD)
$env:DATABASE_URL = "postgresql://dss_test:$password@127.0.0.1:5435/dss_test"
$previousRedisPort = $env:REDIS_PORT
$env:REDIS_PORT = '6381'
try {
  Push-Location $(if ($Worker) { 'apps/worker' } else { 'apps/api' })
  try {
    if ($Worker) {
      node node_modules/vitest/vitest.mjs run $TestFile
    } else {
      if ($TestName) {
        node node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand $TestFile --testNamePattern $TestName
      } else {
        node node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand $TestFile
      }
    }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } finally {
    Pop-Location
  }
} finally {
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  if ($previousRedisPort) { $env:REDIS_PORT = $previousRedisPort }
  else { Remove-Item Env:REDIS_PORT -ErrorAction SilentlyContinue }
}
