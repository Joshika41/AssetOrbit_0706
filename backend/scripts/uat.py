"""Windows-only local UAT supervisor. Never import application settings before isolation."""

import argparse
import asyncio
import json
import msvcrt
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import time
from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from urllib.request import ProxyHandler, build_opener

import psycopg

SCRIPT = Path(__file__).resolve()
BACKEND = SCRIPT.parents[1]
ROOT = Path(os.environ["LOCALAPPDATA"]) / "AssetOrbit-UAT"
TOOLS = Path(os.environ["ProgramFiles"]) / "PostgreSQL/17/bin"
BIN = ROOT / "runtime/bin"
HOST = "127.0.0.1"
SITE = "http://localhost:8081"
API = "http://127.0.0.1:8004"
DB = "assetorbit_uat"
PORT = 55481
CONTROL = ROOT / "active"
STOP = ROOT / "stop"
BUILD = ROOT / "web"
BACKUPS = ROOT / "backups"
HTTP = build_opener(ProxyHandler({}))


def say(*parts: object) -> None:
    sys.stdout.write(" ".join(map(str, parts)) + "\n")
    sys.stdout.flush()


def require(ok: bool, message: str) -> None:
    if not ok:
        raise RuntimeError(message)


def isolate() -> None:
    require(
        ROOT.is_dir() and ROOT.resolve() == ROOT and (BIN / "postgres.exe").is_file(),
        "Private runtime missing. See UAT_SETUP.md.",
    )
    # No inherited database, storage, AI, SMTP, Python or Vite settings.
    keep = {
        "SYSTEMROOT",
        "COMSPEC",
        "PATH",
        "TEMP",
        "TMP",
        "WINDIR",
        "USERPROFILE",
        "HOME",
        "LOCALAPPDATA",
        "APPDATA",
        "PROGRAMFILES",
        "SYSTEMDRIVE",
        "PATHEXT",
    }
    for name in list(os.environ):
        if name.upper() not in keep:
            del os.environ[name]
    require(BUILD.resolve() == BUILD, "Redirected website directory.")
    work = ROOT / "work"
    work.mkdir(exist_ok=True)
    os.chdir(work)
    require(not (ROOT / ".env").exists(), "Unexpected UAT .env. Refusing to start.")
    sys.path.insert(0, str(BACKEND))


def run(
    args: list[str], *, cwd: Path | None = None, password: str | None = None
) -> None:
    env = os.environ.copy()
    if password:
        env["PGPASSWORD"] = password
    result = subprocess.run(
        args,
        cwd=cwd,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        stdin=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    require(
        result.returncode == 0,
        f"{Path(args[0]).name} failed. Check ports, disk and runtime.",
    )


def safe_child(parent: Path, name: str) -> Path:
    require(bool(re.fullmatch(r"[a-z0-9-]+", name)), "Invalid directory name.")
    path = parent / name
    require(
        path.resolve() == path and path.is_relative_to(ROOT),
        "Unexpected storage location.",
    )
    return path


def current() -> Path:
    return safe_child(ROOT / "instances", CONTROL.read_text().strip())


def keys(home: Path) -> dict[str, str]:
    data: dict[str, str] = json.loads((home / "private.json").read_text())
    require(
        all(re.fullmatch("[0-9a-f]{64}", data[k]) for k in ("pg", "sign", "bootstrap")),
        "Private configuration unavailable.",
    )
    return data


def available(*ports: int) -> None:
    for port in ports:
        with socket.socket() as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            sock.bind((HOST, port))


def connect(home: Path, db: str = DB) -> psycopg.Connection[tuple[object, ...]]:
    require(db in (DB, "postgres"), "Invalid UAT database.")
    conn = psycopg.connect(
        host=HOST,
        port=PORT,
        user="postgres",
        password=keys(home)["pg"],
        dbname=db,
        connect_timeout=4,
        autocommit=True,
    )
    row = conn.execute(
        "select current_database(),host(inet_server_addr()),inet_server_port(),current_setting('data_directory')"
    ).fetchone()
    if (
        not row
        or row[:3] != (db, HOST, PORT)
        or Path(str(row[3])).resolve() != home / "pg"
    ):
        conn.close()
        raise RuntimeError("UAT destination mismatch.")
    return conn


def ctl(home: Path, command: str) -> list[str]:
    return [str(BIN / "pg_ctl.exe"), "-D", str(home / "pg"), "-w", "-t", "60", command]


def stop_db(home: Path) -> None:
    with connect(home, "postgres"):
        pass
    run([*ctl(home, "stop"), "-m", "fast"])


@contextmanager
def database(home: Path, create: bool = False) -> Generator[None]:
    pg = home / "pg"
    require(
        pg.resolve() == pg and (home / "vault").resolve() == home / "vault",
        "Redirected UAT storage.",
    )
    if create:
        home.mkdir(parents=True, exist_ok=False)
        (home / "vault").mkdir()
        (home / "private.json").write_text(
            json.dumps({k: secrets.token_hex(32) for k in ("pg", "sign", "bootstrap")})
        )
        pw = home / "init-password"
        pw.write_text(keys(home)["pg"])
        try:
            run(
                [
                    str(BIN / "initdb.exe"),
                    "-D",
                    str(pg),
                    "-U",
                    "postgres",
                    "-A",
                    "scram-sha-256",
                    "--pwfile",
                    str(pw),
                    "--encoding=UTF8",
                    "--locale=C",
                ]
            )
        finally:
            pw.unlink()
    require(
        (pg / "PG_VERSION").read_text().strip() == "17" and (home / "vault").is_dir(),
        "Existing UAT files missing. Refusing to initialize.",
    )
    keys(home)
    available(PORT)
    run(
        [
            *ctl(home, "start"),
            "-l",
            str(home / "postgres.log"),
            "-o",
            f"-h {HOST} -p {PORT}",
        ]
    )
    try:
        if create:
            with connect(home, "postgres") as conn:
                conn.execute("CREATE DATABASE assetorbit_uat")
        with connect(home):
            pass
        yield
    finally:
        stop_db(home)


def migrate(home: Path) -> None:
    config = keys(home)
    url = f"postgresql+psycopg://postgres:{config['pg']}@{HOST}:{PORT}/{DB}"
    os.environ.update(
        DATABASE_URL=url,
        PROJECT_NAME="AssetOrbit UAT",
        SECRET_KEY=config["sign"],
        FIRST_SUPERUSER="unused-uat@example.com",
        FIRST_SUPERUSER_PASSWORD=config["bootstrap"],
        FRONTEND_HOST=SITE,
        FASTAPI_ENV="development",
    )
    from alembic import command
    from alembic.config import Config

    from app.core.config import settings
    from app.core.db import engine
    from app.services import storage

    storage._LOCAL_VAULT_ROOT = home / "vault"
    require(
        str(settings.DATABASE_URL) == url
        and engine.url.host == HOST
        and engine.url.database == DB
        and engine.url.port == PORT
        and settings.FRONTEND_HOST == SITE
        and not settings.emails_enabled
        and not settings.GEMINI_ENABLED
        and storage._supabase_config() is None,
        "Unsafe application configuration.",
    )
    with connect(home):
        cfg = Config(str(BACKEND / "alembic.ini"))
        cfg.set_main_option("script_location", str(BACKEND / "app/alembic"))
        command.upgrade(cfg, "head")


def build() -> None:
    # Use the project's Vite configuration without its development proxy or dotenv files.
    os.environ.update(VITE_API_URL=API, VITE_PUBLIC_APP_URL=SITE, UAT_WEB=str(BUILD))
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node is required to build UAT.")
    run(
        [
            node,
            "--input-type=module",
            "-e",
            "import {build} from 'vite'; await build({envDir:false,build:{outDir:process.env.UAT_WEB,emptyOutDir:true}})",
        ],
        cwd=BACKEND.parent / "frontend",
    )
    require((BUILD / "index.html").is_file(), "UAT frontend build missing.")


async def serve() -> None:
    import uvicorn
    from starlette.applications import Starlette
    from starlette.requests import Request
    from starlette.responses import FileResponse, Response
    from starlette.routing import Route
    from starlette.staticfiles import StaticFiles
    from starlette.types import ASGIApp, Receive, Scope, Send

    from app.main import app

    files = StaticFiles(directory=BUILD)

    async def page(request: Request) -> Response:
        path = files.get_path(request.scope)
        if path.startswith("api/"):
            return Response(status_code=404)
        if request.url.path != "/" and files.lookup_path(path)[1]:
            return await files.get_response(path, request.scope)
        return FileResponse(BUILD / "index.html", headers={"Cache-Control": "no-store"})

    site = Starlette(routes=[Route("/{path:path}", page)])

    async def guarded(scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return
        request = Request(scope)
        frontend = scope["server"][1] == 8081
        expected = "localhost:8081" if frontend else "127.0.0.1:8004"
        path = request.url.path
        target: ASGIApp = site if frontend else app
        if (
            request.headers.get("host") != expected
            or request.headers.get("origin", SITE) != SITE
            or (
                not frontend
                and (
                    not path.startswith("/api/v1/")
                    or path.startswith("/api/v1/private")
                )
            )
        ):
            target = Response(status_code=403)
        elif path == "/uat-health":
            target = Response("AssetOrbit UAT")
        elif path == "/api/v1/uat-health":
            target = Response("AssetOrbit UAT")
        await target(scope, receive, send)

    servers = [
        uvicorn.Server(
            uvicorn.Config(
                guarded,
                host=HOST,
                port=p,
                access_log=False,
                timeout_graceful_shutdown=15,
                lifespan="off",
                ws="none",
                proxy_headers=False,
                log_config=None,
            )
        )
        for p in (8004, 8081)
    ]
    tasks = [asyncio.create_task(s.serve()) for s in servers]
    while not STOP.exists() and not any(t.done() for t in tasks):
        await asyncio.sleep(0.4)
    for server in servers:
        server.should_exit = True
    await asyncio.gather(*tasks)


def healthy() -> bool:
    try:
        for url in (API + "/api/v1/uat-health", SITE + "/uat-health"):
            with HTTP.open(url, timeout=2) as response:
                if response.read() != b"AssetOrbit UAT":
                    return False
        with connect(current()):
            return True
    except OSError, psycopg.Error, RuntimeError:
        return False


def activate(home: Path) -> None:
    pending = ROOT / "active-next"
    pending.write_text(home.name)
    pending.replace(CONTROL)


def worker() -> None:
    available(8081, 8004, PORT)
    new = not CONTROL.exists()
    home = safe_child(ROOT / "instances", "original") if new else current()
    with database(home, new):
        migrate(home)
        if new:
            activate(home)
        # Close pooled connections before the local cluster shuts down.
        from app.core.db import engine

        try:
            asyncio.run(serve(), loop_factory=asyncio.SelectorEventLoop)
        finally:
            engine.dispose()


def require_idle_worker() -> None:
    # A slow shutdown must never be mistaken for an abandoned database.
    with (ROOT / "worker.lock").open("a+b") as lock:
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            raise RuntimeError(
                "UAT is starting or stopping. Please retry shortly."
            ) from exc


def start(rebuild: bool) -> None:
    if healthy():
        say("Already running.", SITE)
        return
    require_idle_worker()
    available(8081, 8004)
    if CONTROL.exists() and (current() / "pg/postmaster.pid").exists():
        # Recover a surviving UAT server only after checking its exact identity.
        try:
            available(PORT)
        except OSError:
            stop_db(current())
    available(PORT)
    if rebuild or not (BUILD / "index.html").exists():
        say("Building the isolated website...")
        build()
    STOP.unlink(missing_ok=True)
    (ROOT / "stage").write_text("launch")
    proc = subprocess.Popen(
        [sys.executable, "-I", str(SCRIPT), "_serve"],
        creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for _ in range(120):
        if proc.poll() is not None:
            raise RuntimeError("UAT startup failed at " + (ROOT / "stage").read_text())
        if CONTROL.exists() and healthy():
            say("Ready:", SITE, "Database:", DB)
            return
        time.sleep(1)
    raise RuntimeError("Startup timed out. Check status before retrying.")


def stop() -> None:
    if healthy():
        STOP.touch()
        for _ in range(90):
            if not (current() / "pg/postmaster.pid").exists():
                try:
                    require_idle_worker()
                except RuntimeError:
                    continue
                say("UAT stopped. Data retained.")
                return
            time.sleep(1)
        raise RuntimeError("Still stopping. Check status.")
    available(8081, 8004, PORT)
    say("UAT is already stopped.")


def dump_tool(home: Path, archive: Path, restore: bool) -> None:
    tool = "pg_restore" if restore else "pg_dump"
    flags = (
        ["--single-transaction", "--exit-on-error", "--no-owner", str(archive)]
        if restore
        else ["-Fc", "-f", str(archive)]
    )
    with connect(home):
        run(
            [
                str(TOOLS / (tool + ".exe")),
                "-h",
                HOST,
                "-p",
                str(PORT),
                "-U",
                "postgres",
                "-d",
                DB,
                "-w",
                *flags,
            ],
            password=keys(home)["pg"],
        )


def backup() -> None:
    home = current()
    name = datetime.now(UTC).strftime("uat-%Y%m%d-%H%M%S")
    folder = safe_child(BACKUPS, name)
    folder.mkdir(parents=True, exist_ok=False)
    with database(home):
        dump_tool(home, folder / "database.dump", False)
    shutil.copytree(home / "vault", folder / "vault")
    (folder / "complete").write_text(DB)
    say("Saved", folder)


def restore(name: str, confirm: bool) -> None:
    source = safe_child(BACKUPS, name)
    require((source / "complete").read_text() == DB, "Incomplete backup.")
    home = safe_child(ROOT / "instances", "restore-" + secrets.token_hex(6))
    with database(home, True):
        dump_tool(home, source / "database.dump", True)
        shutil.copytree(source / "vault", home / "vault", dirs_exist_ok=True)
        with connect(home) as conn:
            conn.execute("select version_num from alembic_version").fetchone()
            for (key,) in conn.execute("select storage_key from documentversion"):
                path = (home / "vault" / str(key)).resolve()
                require(
                    path.is_relative_to(home / "vault") and path.is_file(),
                    "Missing restored document.",
                )
    say("Restored separate copy:", home.name)
    if confirm:
        if CONTROL.exists():
            say("Retained previous instance:", current().name)
        activate(home)
        say("New copy selected. Start UAT and sign in again.")
    else:
        say("Original UAT remains selected.")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "command", choices=["start", "stop", "status", "backup", "restore", "_serve"]
    )
    parser.add_argument("name", nargs="?", default="")
    parser.add_argument("--activate", action="store_true")
    parser.add_argument("--rebuild", action="store_true")
    args = parser.parse_args()
    isolate()
    if args.command == "_serve":
        with (ROOT / "worker.lock").open("a+b") as lock:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            worker()
        return
    with (ROOT / "command.lock").open("a+b") as lock:
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        if args.command == "start":
            start(args.rebuild)
        elif args.command == "stop":
            stop()
        elif args.command == "status":
            if healthy():
                say("Running", SITE, API, DB, current().name)
            else:
                available(8081, 8004, PORT)
                say("UAT stopped.")
        else:
            require(not healthy(), "Stop UAT before backup or restore.")
            require_idle_worker()
            available(8081, 8004, PORT)
            if args.command == "backup":
                backup()
            else:
                require(bool(args.name), "Provide the backup name.")
                restore(args.name, args.activate)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Do not emit database URLs, secrets or request contents.
        message = type(exc).__name__
        if exc.__traceback__:
            import traceback

            message += " " + " > ".join(
                Path(f.filename).name + ":" + str(f.lineno)
                for f in traceback.extract_tb(exc.__traceback__)[-5:]
            )
        if isinstance(exc, OSError):
            message += f" (Windows error {exc.winerror if hasattr(exc, 'winerror') else exc.errno})"
        if type(exc) is RuntimeError and "://" not in str(exc):
            message = str(exc)
        if "_serve" in sys.argv:
            (ROOT / "stage").write_text(message)
        else:
            say("UAT stopped or unavailable:", message)
        sys.exit(1)
