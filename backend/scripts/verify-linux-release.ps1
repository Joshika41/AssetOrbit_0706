# Run against a local Linux Docker engine with frontend dependencies and Chromium installed.
param(
    [string]$Repository = (Join-Path $PSScriptRoot "../.."),
    [switch]$CheckUpgrade
)
$ErrorActionPreference = "Stop"

function Invoke-ReleaseDocker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw "Docker release-check command failed" }
}

$endpoint = Invoke-ReleaseDocker context inspect --format '{{.Endpoints.docker.Host}}'
$localEndpoint = if ($env:OS -eq "Windows_NT") { '^npipe:' } else { '^unix:///' }
if ($env:DOCKER_HOST -or $env:DOCKER_CONTEXT -or $endpoint -notmatch $localEndpoint) {
    throw "Select a local Linux Docker engine and clear Docker endpoint overrides."
}
$engine = Invoke-ReleaseDocker info --format '{{.OSType}}'
if ($engine -ne "linux") { throw "A running Linux Docker engine is required." }

$repository = (Resolve-Path -LiteralPath $Repository).Path
$id = "assetorbit-rc-" + [guid]::NewGuid().ToString("N").Substring(0, 10)
$network = "$id-net"
$database = "$id-db"
$app = "$id-app"
$image = "${id}:local"
$scratch = Join-Path ([System.IO.Path]::GetTempPath()) $id
$databaseEnv = Join-Path $scratch "pg.env"
$appEnv = Join-Path $scratch "app.env"
$upgradeEnv = Join-Path $scratch "upgrade.env"
$databasePassword = [guid]::NewGuid().ToString("N")
$bootstrapPassword = [guid]::NewGuid().ToString("N")
$signingSecret = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
if ($env:GITHUB_ACTIONS -eq "true") {
    foreach ($generated in @($databasePassword, $bootstrapPassword, $signingSecret)) {
        Write-Host "::add-mask::$generated"
    }
}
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
    "Fresh PostgreSQL schema migrated to head and bootstrap account created."

    if ($CheckUpgrade) {
        Invoke-ReleaseDocker exec $database createdb -U postgres assetorbit_release_upgrade
        (Get-Content -LiteralPath $appEnv) -replace '/assetorbit_release_check$', '/assetorbit_release_upgrade' |
            Set-Content -LiteralPath $upgradeEnv -Encoding ascii

        Invoke-ReleaseDocker run --rm --network $network --env-file $upgradeEnv $image sh -c `
            'alembic upgrade ab7012e4cf81 && python -m app.initial_data'
        $baseline = Invoke-ReleaseDocker exec $database psql -XAt -U postgres -d assetorbit_release_upgrade -c 'SELECT version_num FROM alembic_version'
        if ($baseline -ne 'ab7012e4cf81') { throw "Expected the Stage 5E schema before the upgrade." }

        $fixture = @'
INSERT INTO organization (id, name, slug, is_active, created_by_user_id, created_at, updated_at)
SELECT '10000000-0000-4000-8000-000000000001', 'Legacy release fixture', 'legacy-upgrade', true, id, now(), now()
FROM "user" WHERE email = 'release-check@example.com';

INSERT INTO asset (id, organization_id, created_by_user_id, asset_code, name, currency, purchase_cost, criticality, status, created_at, updated_at)
SELECT '10000000-0000-4000-8000-000000000002', id, created_by_user_id, 'RC-LEGACY', 'Legacy pump', 'USD', 123.45, 'medium', 'active', now(), now()
FROM organization WHERE slug = 'legacy-upgrade';

INSERT INTO assettransfer (id, organization_id, asset_id, to_custodian_user_id, requested_by_user_id, approved_by_user_id, reason, status, approved_at, created_at, updated_at)
SELECT '10000000-0000-4000-8000-000000000003', organization_id, id, created_by_user_id, created_by_user_id, created_by_user_id, 'Legacy transfer', 'approved', now(), now(), now()
FROM asset WHERE asset_code = 'RC-LEGACY';
'@
        $fixture | & docker exec -i $database psql -X -v ON_ERROR_STOP=1 -U postgres -d assetorbit_release_upgrade
        if ($LASTEXITCODE -ne 0) { throw "The Stage 5E fixture could not be inserted." }

        Invoke-ReleaseDocker run --rm --network $network --env-file $upgradeEnv $image sh -c `
            'alembic upgrade head && alembic current --check-heads'
        $verify = @'
SELECT v.version_num, a.asset_code, a.currency, a.purchase_cost, t.reason, t.status,
       t.approved_at IS NOT NULL, t.to_custodian_user_id = a.created_by_user_id,
       t.from_custodian_user_id IS NULL, t.custodian_snapshot_recorded,
       t.destination_custodian_requested, t.cancellation_reason IS NULL
FROM assettransfer t JOIN asset a ON a.id = t.asset_id CROSS JOIN alembic_version v
WHERE t.id = '10000000-0000-4000-8000-000000000003';
'@
        $actual = $verify | & docker exec -i $database psql -XAt -v ON_ERROR_STOP=1 -U postgres -d assetorbit_release_upgrade
        if ($LASTEXITCODE -ne 0) { throw "The upgraded fixture could not be verified." }
        if ($actual -ne '3b5ed2015cc4|RC-LEGACY|USD|123.45|Legacy transfer|approved|t|t|t|f|f|t') {
            throw "Upgrade did not preserve the legacy asset and transfer with safe migration defaults."
        }
        "Stage 5E schema upgraded to 3b5ed2015cc4. Legacy asset and approved transfer verified."
    }

    $startupEnv = if ($CheckUpgrade) { $upgradeEnv } else { $appEnv }
    Invoke-ReleaseDocker run --detach --rm --name $app --network $network --env-file $startupEnv `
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
    foreach ($file in @($appEnv, $upgradeEnv, $databaseEnv)) {
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
    }
    if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch }
}
