"""Run the combined app checks from test_postgres.py --release-check."""

import shutil
import socket
import subprocess
import sys
from pathlib import Path


def check_release(backend: Path, work: Path, env: dict[str, str]) -> int:
    app = work / "app"
    shutil.copytree(
        backend / "app", app, ignore=shutil.ignore_patterns("frontend", "__pycache__")
    )
    env = {**env, "PYTHONPATH": str(work), "DATABASE_URL": env["TEST_DATABASE_URL"]}
    env.pop("FASTAPI_ENV", None)
    env.update(
        FRONTEND_HOST="https://assetorbit-release.example",
        VITE_PUBLIC_APP_URL="https://assetorbit-release.example",
        VITE_API_URL="",
        RELEASE_BUILD_DIR=str(app / "frontend"),
        GEMINI_ENABLED="false",
    )
    frontend = backend.parent / "frontend"
    subprocess.run(
        [
            "node",
            "--input-type=module",
            "-e",
            "import {build} from 'vite'; await build({envDir:false,build:{outDir:process.env.RELEASE_BUILD_DIR,emptyOutDir:false}});",
        ],
        cwd=frontend,
        env=env,
        check=True,
        stdout=subprocess.DEVNULL,
    )
    subprocess.run(
        [sys.executable, "-m", "app.initial_data"], cwd=work, env=env, check=True
    )
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    env["RELEASE_TEST_ORIGIN"] = f"http://127.0.0.1:{port}"
    with subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--workers",
            "1",
            "--no-proxy-headers",
            "--no-access-log",
        ],
        cwd=work,
        env=env,
    ) as server:
        try:
            return subprocess.run(
                ["node", "tests/release/combined-smoke.mjs"],
                cwd=frontend,
                env=env,
            ).returncode
        finally:
            if server.poll() is None:
                server.terminate()
