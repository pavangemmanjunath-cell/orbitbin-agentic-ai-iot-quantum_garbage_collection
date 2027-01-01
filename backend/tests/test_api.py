# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
import json
import re

import pytest
from fastapi.testclient import TestClient

from backend.app.main import make_app

PIN = {"lat": 12.9116, "lon": 77.6389}


@pytest.fixture()
def site():
    lines = []
    app = make_app(log=lines.append)
    words = dict(re.search(r"user (\w+)\s+password (\S+)", x).groups() for x in lines)
    return app, words


def sign_in(app, key, password, **more):
    c = TestClient(app)
    r = c.post("/api/login", json={"id": key, "password": password, **more})
    return c, r


def act(c, kind, **payload):
    return c.post("/api/act", json={"type": kind, "payload": payload}).json()


def test_pickup_goes_to_the_crew_phone_and_back(site):
    app, words = site
    me, r = sign_in(app, "Ravi", "long enough", create=True, name="Ravi")
    assert r.json()["ok"] and "httponly" in r.headers["set-cookie"].lower()
    crew, _ = sign_in(app, "meena", words["meena"])
    assert act(me, "book", **PIN, items={"wet": 1}, mode="demand")["ok"]
    while not crew.get("/api/state").json()["pickups"][0]["review"]:
        act(me, "tick", minutes=me.get("/api/state").json()["next"])
    job = crew.get("/api/state").json()["pickups"][0]
    assert not act(me, "decide", id=job["id"], choice="load")["ok"]
    assert act(crew, "decide", id=job["id"], choice="load")["ok"]
    other, _ = sign_in(app, "arjun", words["arjun"])
    assert other.get("/api/state").json()["pickups"] == [] == TestClient(app).get("/api/state").json()["pickups"]
    me.post("/api/logout", json={})
    assert me.get("/api/state").json()["who"] is None


def test_what_is_refused(site):
    app, words = site
    eve, _ = sign_in(app, "eve", "long enough", create=True, name="Eve", role="control")
    assert eve.get("/api/state").json()["who"]["role"] == "resident"
    assert TestClient(app).post("/api/act", json={"type": "topup"}).status_code == 401
    assert eve.post("/api/act", content="{}", headers={"content-type": "text/plain"}).status_code == 415
    assert eve.post("/api/act", content="[1]", headers={"content-type": "application/json"}).status_code == 400
    assert sign_in(app, "arjun", "wrong")[1].status_code == 401
    for bad in ({"items": 5}, {"items": {"wet": "x"}}, {"lat": "a"}, {"photo": 3, "items": {"wet": 1}, "at": "x"}):
        r = eve.post("/api/act", json={"type": "book", "payload": {**PIN, **bad}})
        assert r.status_code in (200, 400) and not r.json()["ok"]
    for path in ("/..%2fbackend/app/main.py", "/%2e%2e/package.json", "/orbitbin.db", "/a%00b"):
        assert TestClient(app).get(path).status_code == 404
    for _ in range(12):
        last = sign_in(app, "arjun", "wrong")[1].status_code
    assert last == 429


def test_mcp(site):
    c = TestClient(site[0])
    call = lambda method, **p: c.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": method, "params": p}).json()["result"]
    assert len(call("tools/list")["tools"]) == 4
    assert json.loads(call("tools/call", name="region_waste", arguments={"region": "east"})["content"][0]["text"])["region"] == "East"
    assert call("tools/call", name="region_waste", arguments={"region": "moon"})["isError"]
