# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""The OrbitBin server: FastAPI, one shared world for all phones, accounts, live updates and MCP.

    pip install -r backend/requirements.txt && npm run build
    uvicorn backend.app.main:app --port 8080

Settings: DATA (database file), CLOCK=demo|real, HTTPS=1 behind an https address.
"""
import asyncio
import copy
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response, StreamingResponse
from starlette.concurrency import run_in_threadpool

from .engine import act, new_world, region_report, view_for
from .shared import CONFIG, PEOPLE

ROOT = Path(os.environ.get("ORBITBIN_DIST") or Path(__file__).parents[2] / "dist").resolve()
# The same page policy as the public Vercel sites (tools/vercel_config.mjs), for one origin.
# Visitors choose their own AI provider, so the chat may call any https address.
PAGE_CSP = "; ".join([
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://tile.openstreetmap.org",
    "connect-src 'self' https: http://localhost:* http://127.0.0.1:*", "font-src 'self'",
    "worker-src 'self' blob:", "manifest-src 'self'", "media-src 'self' blob:",
    "frame-src 'self' https://bezen-reader.netlify.app", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
])
HOURS = 12


class Problem(Exception):
    def __init__(self, code, reason):
        self.code, self.reason = code, reason


def scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=64)


class Service:
    """The database, the world and the rules for who may do what."""

    def __init__(self, file=":memory:", real=False, log=print):
        self.real, self.lock, self.listeners, self.tries = real, threading.RLock(), set(), {}
        self.db = sqlite3.connect(file, check_same_thread=False, isolation_level=None)
        self.db.executescript("""PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS world (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, salt BLOB NOT NULL, hash BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, person TEXT NOT NULL, until INTEGER NOT NULL);""")
        row = self.db.execute("SELECT json FROM world WHERE id = 1").fetchone()
        self.world = json.loads(row[0]) if row else new_world()
        if real and not row:
            t = datetime.now(timezone(timedelta(hours=5, minutes=30)))
            self.world["now"] = t.hour * 60 + t.minute
        # First start: make the demo accounts and show their passwords once, here only.
        for p in PEOPLE:
            if not self.person(p["id"]):
                password = secrets.token_urlsafe(9)
                self.add(p["id"], p["name"], p["role"], password)
                log(f"  {p['role']:9} user {p['id']:8} password {password}")
        self.save()

    def person(self, key):
        r = self.db.execute("SELECT id, name, role, salt, hash FROM people WHERE id = ?", (key,)).fetchone()
        return dict(zip(("id", "name", "role", "salt", "hash"), r)) if r else None

    def add(self, key, name, role, password):
        salt = secrets.token_bytes(16)
        self.db.execute("INSERT INTO people VALUES (?, ?, ?, ?, ?)", (key, name, role, salt, scrypt(password, salt)))

    def save(self):
        self.db.execute("INSERT INTO world VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json", (json.dumps(self.world),))

    def change(self, who, kind, payload):
        with self.lock:
            world = copy.deepcopy(self.world)
            result = act(world, who, kind, payload)
            if result["ok"]:
                self.world = world
                self.save()
                for q, loop in list(self.listeners):
                    loop.call_soon_threadsafe(q.put_nowait, 1)
            return result

    def who(self, token):
        r = token and self.db.execute("SELECT person FROM sessions WHERE token = ? AND until > ?", (token, int(time.time()))).fetchone()
        p = self.person(r[0]) if r else None
        return {k: p[k] for k in ("id", "name", "role")} if p else None

    def login(self, address, body):
        now = time.time()
        recent = [t for t in self.tries.get(address, []) if now - t < 600]
        if len(self.tries) > 5000:
            self.tries.clear()
        self.tries[address] = [*recent, now]
        if len(recent) >= 10:
            raise Problem(429, "Too many tries. Wait ten minutes.")
        key, password = str(body.get("id") or "").strip().lower(), str(body.get("password") or "")[:200]
        with self.lock:
            if body.get("create"):
                name = str(body.get("name") or "").strip()[:40]
                if not re.fullmatch(r"[a-z][a-z0-9_.-]{2,23}", key):
                    raise Problem(400, "Use 3 to 24 letters or numbers for the user name.")
                if len(password) < 8:
                    raise Problem(400, "Use at least 8 characters for the password.")
                if not name:
                    raise Problem(400, "Write your name.")
                if self.person(key):
                    raise Problem(409, "This user name is taken.")
                self.add(key, name, "resident", password)  # people can only make resident accounts
                self.world["wallets"][key] = {"balance": CONFIG["startBalance"], "ledger": []}
                self.save()
            else:
                p = self.person(key)
                good = hmac.compare_digest(scrypt(password, p["salt"] if p else bytes(16)), p["hash"] if p else bytes(64))
                if not p or not good:
                    raise Problem(401, "User name or password is wrong.")
            token = secrets.token_urlsafe(32)
            self.db.execute("DELETE FROM sessions WHERE until < ?", (int(now),))
            self.db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (token, key, int(now) + HOURS * 3600))
        return token


# Read-only MCP tools with public facts, for any agent in any framework.
REGION = {"type": "object", "properties": {"region": {"type": "string", "enum": list(CONFIG["regions"])}}, "required": ["region"]}
NONE = {"type": "object", "properties": {}}
MCP = {
    "list_providers": ("Pickup providers, their prices and whether the city approves them.", NONE, lambda w, a: w["providers"]),
    "region_waste": ("Waste figures of one region and where its waste goes.", REGION, lambda w, a: region_report(w, a["region"])),
    "yard_status": ("Height, heat, methane and alerts of every demo yard.", NONE, lambda w, a: view_for(w, None)["yards"]),
    "street_spots": ("Where bags are left on the street, how many, and the busiest hour.", NONE, lambda w, a: [{k: s[k] for k in ("ward", "region", "left", "torn", "handed", "peak", "noticeOn")} for s in view_for(w, None)["spots"]]),
}


def mcp(world, m):
    method, params = m.get("method"), m.get("params") or {}
    ok = lambda result: {"jsonrpc": "2.0", "id": m.get("id"), "result": result}
    if method == "initialize":
        return ok({"protocolVersion": params.get("protocolVersion") or "2025-06-18", "capabilities": {"tools": {}}, "serverInfo": {"name": "orbitbin", "version": "2.0.0"}})
    if method == "ping":
        return ok({})
    if method == "tools/list":
        return ok({"tools": [{"name": n, "description": d, "inputSchema": s} for n, (d, s, _) in MCP.items()]})
    if method == "tools/call" and params.get("name") in MCP:
        try:
            return ok({"content": [{"type": "text", "text": json.dumps(MCP[params["name"]][2](world, params.get("arguments") or {}))}]})
        except (KeyError, TypeError):
            return ok({"isError": True, "content": [{"type": "text", "text": "Unknown or missing argument."}]})
    return {"jsonrpc": "2.0", "id": m.get("id"), "error": {"code": -32601, "message": "Unknown method or tool."}}


def make_app(file=":memory:", real=False, log=print) -> FastAPI:
    s = Service(file, real, log)

    @asynccontextmanager
    async def life(_):
        async def minutes():
            while True:
                await asyncio.sleep(60)
                await run_in_threadpool(s.change, PEOPLE[3], "tick", {"minutes": 1})
        task = asyncio.create_task(minutes()) if real else None
        yield
        if task:
            task.cancel()

    app = FastAPI(title="OrbitBin", version="2.0.0", lifespan=life, docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
    app.state.service = s

    @app.exception_handler(Problem)
    async def problem(_, e):
        return JSONResponse({"ok": False, "reason": e.reason}, e.code)

    async def body(request: Request):
        # A JSON content type cannot be sent by a plain form on another site.
        if not request.headers.get("content-type", "").startswith("application/json"):
            raise Problem(415, "Send JSON.")
        raw = b""
        async for part in request.stream():
            raw += part
            if len(raw) > 300_000:
                raise Problem(413, "Too large.")
        try:
            value = json.loads(raw or b"{}", parse_constant=lambda _: None)
        except (ValueError, RecursionError):
            raise Problem(400, "Not JSON.") from None
        if not isinstance(value, dict):
            raise Problem(400, "Send a JSON object.")
        return value

    def who(request: Request):
        return s.who(request.cookies.get("orbitbin"))

    @app.get("/api/state")
    def state(request: Request):
        return JSONResponse({**view_for(s.world, who(request)), **({"realClock": True} if real else {})}, headers={"Cache-Control": "no-store"})

    @app.get("/api/events")
    async def events():
        q: asyncio.Queue = asyncio.Queue()
        entry = (q, asyncio.get_running_loop())
        s.listeners.add(entry)

        async def stream():
            try:
                yield ": hi\n\n"
                while True:
                    try:
                        await asyncio.wait_for(q.get(), 20)
                        yield "data: 1\n\n"
                    except TimeoutError:
                        yield ": still here\n\n"
            finally:
                s.listeners.discard(entry)
        return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})

    @app.post("/api/login")
    async def login(request: Request):
        token = await run_in_threadpool(s.login, request.client.host if request.client else "", await body(request))
        r = JSONResponse({"ok": True})
        r.set_cookie("orbitbin", token, max_age=HOURS * 3600, httponly=True, samesite="strict", secure=bool(os.environ.get("HTTPS")))
        return r

    @app.post("/api/logout")
    async def logout(request: Request):
        await body(request)
        s.db.execute("DELETE FROM sessions WHERE token = ?", (request.cookies.get("orbitbin") or "",))
        r = JSONResponse({"ok": True})
        r.delete_cookie("orbitbin")
        return r

    @app.post("/api/act")
    async def do(request: Request):
        b, person = await body(request), who(request)
        if not person:
            raise Problem(401, "Sign in first.")
        if real and b.get("type") == "tick":
            raise Problem(403, "This server runs on real time.")
        payload = b.get("payload")
        try:
            return await run_in_threadpool(s.change, person, str(b.get("type")), payload if isinstance(payload, dict) else {})
        except (TypeError, AttributeError, ValueError, KeyError, OverflowError):
            raise Problem(400, "These values cannot be used.") from None

    @app.api_route("/mcp", methods=["POST", "OPTIONS"])
    async def mcp_endpoint(request: Request):
        cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, OPTIONS"}
        if request.method == "OPTIONS":
            return Response(status_code=204, headers=cors)
        m = await body(request)
        return Response(status_code=202, headers=cors) if "id" not in m else JSONResponse(mcp(s.world, m), headers=cors)

    @app.get("/{path:path}")
    @app.head("/{path:path}", include_in_schema=False)
    def files(path: str):
        # Pages learn here that they talk to a server instead of keeping the world in the browser.
        if re.fullmatch(r"((energy|hauler)/)?js/ui/server\.js", path):
            return Response('export const API = "/api";\n', media_type="text/javascript", headers={"Cache-Control": "no-cache"})
        try:
            file = (ROOT / path).resolve()
            if not file.is_relative_to(ROOT):
                raise Problem(404, "Not found.")
            if file.is_dir():
                if path and not path.endswith("/"):
                    return RedirectResponse(f"/{path}/", 301)
                file = file / "index.html"
            if not file.is_file():
                raise Problem(404, "Not found.")
        except (ValueError, OSError):
            raise Problem(404, "Not found.") from None
        head = {"Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"}
        if file.suffix == ".json":
            head["Access-Control-Allow-Origin"] = "*"
        if file.suffix == ".html":
            # Partner pages frame the bridge; nothing frames the other pages.
            bridge = "/bridge/" in f"/{path}"
            head.update({
                "Content-Security-Policy": PAGE_CSP + ("" if bridge else "; frame-ancestors 'none'"),
                "Referrer-Policy": "strict-origin-when-cross-origin",
                "Permissions-Policy": "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()",
            })
        if file.name == "sandbox-worker.js":
            head["Content-Security-Policy"] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"
        kind = {".js": "text/javascript", ".webmanifest": "application/manifest+json", ".glb": "model/gltf-binary", ".woff2": "font/woff2"}.get(file.suffix)
        return FileResponse(file, media_type=kind, headers=head)

    return app


def __getattr__(name):
    """uvicorn asks for "app"; tests import make_app and never open the real database."""
    if name != "app":
        raise AttributeError(name)
    globals()["app"] = make_app(os.environ.get("DATA", "orbitbin.db"), os.environ.get("CLOCK") == "real")
    return globals()["app"]
