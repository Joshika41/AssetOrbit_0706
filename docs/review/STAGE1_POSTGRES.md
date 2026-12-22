# Stage 1 PostgreSQL baseline

From the repository root, run `uv run --directory backend --frozen python scripts/test_postgres.py`.
Use a complete PostgreSQL 17 installation with its bin directory first on PATH.
The client tools alone lack the server bootstrap files.

The runner creates a temporary cluster on loopback with a random port and
password. It runs Alembic against the new cluster, then runs the unit, API
and CRUD suites with the application default pointed at an unused database
name and the fixture bound to the migrated database. The child processes
run outside the repository with an environment allowlist. No project
environment file edits or existing database credentials are needed.

## Results from the branch based on 429fcde

On Windows with PostgreSQL 17.12, Alembic upgraded an empty cluster through
`f33fda11f5f5`. The initial run returned 86 passes, eight fixture setup
errors and one failure. Seeding before API requests and reading templates
as UTF-8 left one email configuration failure. Both email tests now check
the route's delivery call without contacting an SMTP server.

The final fresh run passed 95 tests (36 unit and 59 API/CRUD), with one
warning in 9.30 seconds. PostgreSQL stopped and the runner exited zero.
Coverage includes the existing organization isolation and RBAC workflow.
This result does not establish browser or full lifecycle acceptance.
