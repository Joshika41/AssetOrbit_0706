# AssetOrbit pre-deployment checklist

Stage 5D checkpoint `023e9c388a9a48d4b73aaccb2764ca2557077f1b` was pushed to the existing feature branch and verified against local HEAD. This checklist applies to the combined Render Docker service and a separate Supabase demo project. Use the [Stage 5D security and deployment guide](SECURITY_AND_DEPLOYMENT_READINESS.md) for configuration details.

## Stage 5E evidence

| Check | Result |
| --- | --- |
| Production bundle and actual combined FastAPI startup | Passed on native Windows with a migrated disposable PostgreSQL cluster and hosted settings. The original short startup probe timed out, then passed with a longer readiness wait. |
| Routing and QR | Same-origin API, unauthenticated deep-link sign-in, authenticated Passport reload and an actual decoded HTTPS Passport URL passed in Chromium. |
| Production gates | Database-backed health, JSON API 404, unauthenticated 401, fixed CORS origin, closed registration, unavailable recovery, development endpoint exclusion, private storage fail-closed and rule-based OrbitBrief passed. |
| Linux Docker image build/startup | Blocked. Docker Desktop's installed CLI selected `desktop-linux`, startup timed out, WSL reported `WSL/CallMsi/Install/REGDB_E_CLASSNOTREG`, and the Linux engine pipe failed to answer a bounded ping. Restore a working supported WSL 2 backend and start Docker Desktop in Linux-container mode before running the gate. |
| Static verification | Ruff and mypy passed for the changed Python files, Biome passed for the smoke, and the Linux gate PowerShell script parsed successfully. Container execution remains pending. |
| Persistent UAT | The original UAT service was still running on port 8081. The release test used its own database and temporary build. |

The security review focused on the Stage 5D release gates. Cloud Data API permissions, stored-object access, TLS, proxy rate limits, cold starts and backup restoration require the separately authorized demo project. The established 161 backend and five Chromium regression results are recorded in the Stage 5D guide.

## Local release gate

1. Confirm Docker Desktop is using Linux containers. In PowerShell, `docker info --format '{{.OSType}} {{.ServerVersion}}'` must return `linux` and a server version. On the WSL 2 backend, Windows must also have a working Docker-supported WSL 2 installation and hardware virtualization. See [Docker Desktop Windows requirements](https://docs.docker.com/desktop/setup/install/windows-install/) and [Docker's WSL 2 guidance](https://docs.docker.com/desktop/features/wsl/).
2. Run `./backend/scripts/verify-linux-release.ps1` from the repository root. It builds the Linux image, starts a fresh PostgreSQL container with no published database port, applies and checks Alembic migrations, and exposes the app on a temporary loopback port. The smoke verifies the same-origin app, readiness, authentication and the decoded HTTPS Passport QR. It stops its containers afterward.
3. Record the image build and smoke result against the release commit. The Windows-native fallback below checks the application and bundle. The Linux image remains a separate approval gate.

The fallback uses the existing disposable PostgreSQL runner. It compiles Vite with production settings and serves the bundle through the actual FastAPI entry point. It uses generated credentials and a reserved example origin.

```powershell
$env:Path = "$env:LOCALAPPDATA\AssetOrbit-UAT\runtime\bin;$env:Path"
.venv\Scripts\python.exe backend\scripts\test_postgres.py --release-check
```

## Hosting steps · require your approval

1. Choose the approved release commit and verify the Render and Supabase plan limits. Create a **separate Supabase demo project** and private object bucket. Use synthetic equipment and separate accounts. Disable the Data API and automatic browser-role grants for application tables. Verify the bucket remains private and client roles lack table and object access. [Supabase data security](https://supabase.com/docs/guides/database/secure-data) · [Private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)
2. In Render, create one Docker web service, with the repository root as build context and `backend/Dockerfile` as the Dockerfile. Set **Auto-Deploy → Off**, select the reviewed commit, and set the health path to `/api/v1/utils/health-check/`. Map the website's exact HTTPS origin to `FRONTEND_HOST` without a trailing slash. Leave the Vite API URL empty for same-origin requests. Print labels from the canonical HTTPS address or set the public frontend build argument to that address. [Render web services](https://render.com/docs/web-services) · [Render deploy controls](https://render.com/docs/deploys)
3. Transfer the names from [render.env.example](../../render.env.example) into Render's environment UI. Use fresh private credentials, keep signup closed, and leave Gemini and email off initially. Confirm the backend DSN targets the **new demo project**. Use TLS and the IPv4 session pooler if the direct IPv6 host is unreachable. [Supabase connection options](https://supabase.com/docs/guides/database/connecting-to-postgres)
4. Using the private runtime settings on a trusted machine, apply existing migrations to the verified demo database with `alembic upgrade head`, then `alembic current --check-heads` and `python -m app.initial_data`. Back up the database and copy the private objects separately before further migrations. Confirm a restore into a different destination before sharing the link. [Supabase database and object backup limits](https://supabase.com/docs/guides/platform/backups)
5. Manually deploy the approved commit. Check HTTPS login, a direct Passport link, health, a QR encoded with the public domain, authorized file access and persistence after a controlled redeploy. Verify unreachable database behavior, cold start, and wrong-tenant or logged-out file denial. Switch to the previous reviewed image if a compatible rollout fails. Use the separately verified restore target if a schema rollback is needed.

The deployment authorization still includes account linking, project and bucket creation, cloud credentials, migration, and the first manual deploy. Test the cloud-only perimeter there, including forwarding behavior, the shared peer rate limit, TLS and private storage credentials. Keep the demo restricted to approved accounts and synthetic data.
