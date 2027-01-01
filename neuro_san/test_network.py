# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Checks the network with neuro-san's own loader, and the tools against a running OrbitBin server.

    cd neuro_san && PYTHONPATH=. python test_network.py
"""
import asyncio
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

os.environ.setdefault("ORBITBIN_URL", "http://127.0.0.1:8097")
import httpx
from neuro_san.internals.graph.persistence.agent_network_restorer import AgentNetworkRestorer

from coded_tools.orbitbin.live_state import LiveState
from coded_tools.orbitbin.plan_routes import PlanRoutes
from coded_tools.orbitbin.propose_action import ProposeAction


async def main():
    net = AgentNetworkRestorer().restore(file_reference="registries/orbitbin_city_ops.hocon")
    assert net.find_front_man() == "city_desk"
    names = {t["name"] for t in net.get_config()["tools"]}
    for t in net.get_config()["tools"]:
        assert set(t.get("tools", [])) <= names, t["name"]
    print("network:", len(names), "agents and tools, front man city_desk")

    with tempfile.TemporaryDirectory() as tmp:
        env = {**os.environ, "DATA": f"{tmp}/t.db", "PYTHONUNBUFFERED": "1", "PYTHONPATH": ""}
        server = subprocess.Popen([os.environ.get("SERVER_PYTHON", sys.executable), "-m", "uvicorn", "backend.app.main:app", "--port", "8097", "--log-level", "warning"], cwd=Path(__file__).parents[1], env=env, stdout=subprocess.PIPE, text=True)
        try:
            password = next(m[1] for line in server.stdout if (m := re.search(r"user control\s+password (\S+)", line)))
            async with httpx.AsyncClient(base_url=os.environ["ORBITBIN_URL"]) as c:
                for _ in range(50):
                    try:
                        r = await c.post("/api/login", json={"id": "control", "password": password})
                        break
                    except httpx.ConnectError:
                        time.sleep(0.2)
                assert r.json()["ok"]
                await c.post("/api/act", json={"type": "tick", "payload": {"minutes": 1440}})
                sly = {"orbitbin_session": c.cookies["orbitbin"]}
            for part in ("overview", "pickups", "street", "events", "cases", "yards", "messages"):
                got = await LiveState().async_invoke({"part": part}, sly)
                assert part in got, got
                assert "KA 00" not in str(got)
            street = (await LiveState().async_invoke({"part": "street"}, sly))["street"]
            assert (await PlanRoutes().async_invoke({}, sly))["ok"]
            want = {"action": "clean", "target": street[0]["id"]}
            assert (await ProposeAction().async_invoke(want, sly))["status"] == "waiting for approval"
            sly["approved"] = dict(want)
            assert (await ProposeAction().async_invoke(want, sly))["result"]["bags"] == street[0]["left"]
            assert (await ProposeAction().async_invoke(want, sly))["status"] == "waiting for approval"
            assert str(await LiveState().async_invoke({"part": "street"}, {})).startswith("Error")
            print("tools: live data read, routes planned, action only after approval")
        finally:
            server.terminate()


asyncio.run(main())
