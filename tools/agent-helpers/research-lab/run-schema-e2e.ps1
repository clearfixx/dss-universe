param([string]$TestFile = 'app.e2e-spec.ts', [string]$TestName = 'generates a deterministic schema')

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
$binding = $container[0].NetworkSettings.Ports.'5432/tcp'[0]
if (-not $binding -or $binding.HostIp -ne '127.0.0.1' -or $binding.HostPort -notmatch '^[0-9]{1,5}$') {
  throw 'The disposable database does not have an expected loopback port binding.'
}
$redisContainer = docker inspect dss-claude-redis-test | ConvertFrom-Json
if (-not $redisContainer -or $redisContainer[0].State.Running -ne $true) {
  throw 'Disposable Redis container is unavailable.'
}
$redisBinding = $redisContainer[0].NetworkSettings.Ports.'6379/tcp'[0]
if (-not $redisBinding -or $redisBinding.HostIp -ne '127.0.0.1' -or $redisBinding.HostPort -notmatch '^[0-9]{1,5}$') {
  throw 'The disposable Redis does not have an expected loopback port binding.'
}
$previousDatabaseUrl = $env:DATABASE_URL
$previousRedisPort = $env:REDIS_PORT
$env:DATABASE_URL = "postgresql://dss_test:$password@127.0.0.1:$($binding.HostPort)/dss_test"
$env:REDIS_PORT = $redisBinding.HostPort
try {
  Push-Location apps/api
  try {
    node node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand $TestFile --testNamePattern $TestName
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } finally {
    Pop-Location
  }
} finally {
  if ($previousDatabaseUrl) { $env:DATABASE_URL = $previousDatabaseUrl }
  else { Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue }
  if ($previousRedisPort) { $env:REDIS_PORT = $previousRedisPort }
  else { Remove-Item Env:REDIS_PORT -ErrorAction SilentlyContinue }
}
