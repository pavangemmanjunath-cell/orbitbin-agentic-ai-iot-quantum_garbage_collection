# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Talks to the OrbitBin server with the session of the person who asked."""
import os
from typing import Any, Dict

import httpx

BASE = os.environ.get("ORBITBIN_URL", "http://localhost:8080")


async def call(sly_data: Dict[str, Any], path: str, body: Dict[str, Any] = None) -> Dict[str, Any]:
    """Use the person's own session, so an agent can never see or do more than that person."""
    cookies = {"orbitbin": str(sly_data.get("orbitbin_session") or "")}
    async with httpx.AsyncClient(base_url=BASE, cookies=cookies, timeout=60) as http:
        r = await (http.get(path) if body is None else http.post(path, json=body))
        return r.json()
