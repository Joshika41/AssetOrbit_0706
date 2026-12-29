"""Run from backend with uv run python scripts/test_postgres.py (PostgreSQL bin on PATH)."""

import os
import secrets
import socket
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from check_release import check_release

BACKEND = Path(__file__).resolve().parents[1]


def main() -> int:
    with TemporaryDirectory(prefix="assetorbit-test-") as temp:
        root = Path(temp)
        data = str(root / "pg")
        password = secrets.token_hex(24)
        pwfile = root / "password"
        pwfile.write_text(password, encoding="ascii")
        subprocess.run(
            [
                "initdb",
                "-D",
                data,
                "-U",
                "postgres",
                "-A",
                "scram-sha-256",
                "--pwfile",
                str(pwfile),
                "--encoding=UTF8",
                "--locale=C",
            ],
            check=True,
        )
        pwfile.unlink()
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        ctl = ["pg_ctl", "-D", data, "-w"]
        subprocess.run(
            [
                *ctl,
                "-l",
                str(root / "server.log"),
                "-o",
                f"-h 127.0.0.1 -p {port}",
                "start",
            ],
            check=True,
        )
        try:
            # Keep Settings' relative ../.env lookup inside the empty workspace.
            work = root / "backend"
            work.mkdir()
            url = f"postgresql://postgres:{password}@127.0.0.1:{port}/"
            env = {
                k: v
                for k, v in os.environ.items()
                if k.upper()
                in {
                    "SYSTEMROOT",
                    "PATH",
                    "TEMP",
                    "TMP",
                    "WINDIR",
                    "USERPROFILE",
                    "HOME",
                }
            }
            env.update(
                PYTHONPATH=str(BACKEND),
                DATABASE_URL=url + "unused",
                TEST_DATABASE_URL=url + "postgres",
                PROJECT_NAME="AssetOrbit tests",
                SECRET_KEY=secrets.token_hex(32),
                FIRST_SUPERUSER="admin@example.com",
                FIRST_SUPERUSER_PASSWORD=secrets.token_hex(16),
                FASTAPI_ENV="development",
            )
            ini = (BACKEND / "alembic.ini").read_text(encoding="utf-8")
            (work / "alembic.ini").write_text(
                ini.replace("app/alembic", (BACKEND / "app/alembic").as_posix()),
                encoding="utf-8",
            )
            subprocess.run(
                [sys.executable, "-m", "alembic", "upgrade", "head"],
                cwd=work,
                env={**env, "DATABASE_URL": env["TEST_DATABASE_URL"]},
                check=True,
            )
            if sys.argv[1:] == ["--demo"]:
                env["DEMO_PORT"] = os.environ.get("DEMO_PORT", "8000")
                env["FRONTEND_HOST"] = "http://localhost:8080"
                return subprocess.run(
                    [sys.executable, str(BACKEND / "scripts/serve_demo.py")],
                    cwd=work,
                    env={**env, "DATABASE_URL": env["TEST_DATABASE_URL"]},
                ).returncode
            if sys.argv[1:] == ["--release-check"]:
                return check_release(BACKEND, work, env)
            suites = [
                str(BACKEND / "tests" / suite) for suite in ("unit", "api", "crud")
            ]
            options = ["-q", "--tb=short"]
            if sys.argv[1:] == ["--benchmark"]:
                suites = [str(BACKEND / "tests" / "performance")]
                options.append("-s")
            elif sys.argv[1:]:
                raise SystemExit(
                    "Use --demo, --benchmark, --release-check, or no arguments."
                )
            return subprocess.run(
                [sys.executable, "-m", "pytest", *options, *suites],
                cwd=work,
                env=env,
            ).returncode
        finally:
            subprocess.run([*ctl, "stop", "-m", "fast"], check=True)


if __name__ == "__main__":
    sys.exit(main())
