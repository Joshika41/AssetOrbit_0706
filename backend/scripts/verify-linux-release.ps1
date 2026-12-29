# Run from a Windows machine with the existing project dependencies and local Linux Docker.
$ErrorActionPreference = "Stop"

function Invoke-ReleaseDocker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw "Docker release-check command failed" }
}

$endpoint = Invoke-ReleaseDocker context inspect --format '{{.Endpoints.docker.Host}}'
if ($env:DOCKER_HOST -or $env:DOCKER_CONTEXT -or $endpoint -notmatch '^npipe:') {
    throw "Select a local Windows Docker Desktop Linux context and clear Docker endpoint overrides."
}
$engine = Invoke-ReleaseDocker info --format '{{.OSType}}'
if ($engine -ne "linux") { throw "A running Linux Docker engine is required." }

$repository = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$id = "assetorbit-rc-" + [guid]::NewGuid().ToString("N").Substring(0, 10)
$network = "$id-net"
$database = "$id-db"
$app = "$id-app"
$image = "${id}:local"
$scratch = Join-Path ([System.IO.Path]::GetTempPath()) $id
$databaseEnv = Join-Path $scratch "pg.env"
$appEnv = Join-Path $scratch "app.env"
$databasePassword = [guid]::NewGuid().ToString("N")
$bootstrapPassword = [guid]::NewGuid().ToString("N")
$signingSecret = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
$createdNetwork = $false
$startedDatabase = $false
$startedApp = $false

try {
    New-Item -ItemType Directory -Path $scratch | Out-Null
    Set-Content -LiteralPath $databaseEnv -Encoding ascii -Value @(
        "POSTGRES_DB=assetorbit_release_check"
        "POSTGRES_PASSWORD=$databasePassword"
    )
    Set-Content -LiteralPath $appEnv -Encoding ascii -Value @(
        "PROJECT_NAME=AssetOrbit tests"
        "FRONTEND_HOST=https://assetorbit-release.example"
        "PORT=10000"
        "DATABASE_URL=postgresql://postgres:${databasePassword}@${database}:5432/assetorbit_release_check"
        "SECRET_KEY=$signingSecret"
        "FIRST_SUPERUSER=release-check@example.com"
        "FIRST_SUPERUSER_PASSWORD=$bootstrapPassword"
        "PUBLIC_SIGNUP_ENABLED=false"
        "GEMINI_ENABLED=false"
    )

    Invoke-ReleaseDocker build --file (Join-Path $repository "backend/Dockerfile") --tag $image `
        --build-arg "VITE_PUBLIC_APP_URL=https://assetorbit-release.example" $repository
    Invoke-ReleaseDocker network create $network | Out-Null
    $createdNetwork = $true
    Invoke-ReleaseDocker run --detach --rm --name $database --network $network `
        --env-file $databaseEnv postgres:17 | Out-Null
    $startedDatabase = $true
    $databaseReady = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        & docker exec $database pg_isready -q -h 127.0.0.1 -U postgres -d assetorbit_release_check
        if ($LASTEXITCODE -eq 0) { $databaseReady = $true; break }
        Start-Sleep -Seconds 1
    }
    if (!$databaseReady) { throw "Disposable PostgreSQL did not start." }
    Invoke-ReleaseDocker run --rm --network $network --env-file $appEnv $image sh -c `
        'alembic upgrade head && alembic current --check-heads && python -m app.initial_data'
    Invoke-ReleaseDocker run --detach --rm --name $app --network $network --env-file $appEnv `
        --publish "127.0.0.1::10000" $image | Out-Null
    $startedApp = $true
    $published = Invoke-ReleaseDocker port $app 10000/tcp
    if ($published -notmatch '^127\.0\.0\.1:\d+$') { throw "Expected one loopback application port." }

    Push-Location (Join-Path $repository "frontend")
    try {
        $savedReleaseOrigin = $env:RELEASE_TEST_ORIGIN
        $savedReleaseAccount = $env:FIRST_SUPERUSER
        $savedReleasePassword = $env:FIRST_SUPERUSER_PASSWORD
        $env:RELEASE_TEST_ORIGIN = "http://$published"
        $env:FIRST_SUPERUSER = "release-check@example.com"
        $env:FIRST_SUPERUSER_PASSWORD = $bootstrapPassword
        & node tests/release/combined-smoke.mjs
        if ($LASTEXITCODE -ne 0) { throw "Combined container smoke test failed." }
    } finally {
        $env:RELEASE_TEST_ORIGIN = $savedReleaseOrigin
        $env:FIRST_SUPERUSER = $savedReleaseAccount
        $env:FIRST_SUPERUSER_PASSWORD = $savedReleasePassword
        Pop-Location
    }
    "Linux image and isolated startup validated. Local candidate image is $image."
} finally {
    if ($startedApp) { & docker stop $app | Out-Null }
    if ($startedDatabase) { & docker stop $database | Out-Null }
    if ($createdNetwork) { & docker network rm $network | Out-Null }
    foreach ($file in @($appEnv, $databaseEnv)) {
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
    }
    if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch }
}
