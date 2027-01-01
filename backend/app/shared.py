# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Settings, wards and demo people. tools/export_config.mjs writes shared.json from shared/core."""
import json
import math
from pathlib import Path

_data = json.loads((Path(__file__).parent / "shared.json").read_text("utf-8"))
CONFIG, AGENTS, PEOPLE, WARDS = (_data[k] for k in ("config", "agents", "people", "wards"))
DAY = 1440


def js_round(x: float) -> int:
    """Round halves up, as JavaScript does, so both engines agree."""
    return math.floor(x + 0.5)


def km(a, b) -> float:
    r = math.radians
    h = math.sin(r(b[0] - a[0]) / 2) ** 2 + math.cos(r(a[0])) * math.cos(r(b[0])) * math.sin(r(b[1] - a[1]) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def ward_at(lat: float, lon: float):
    for w in WARDS:
        ring, hit, j = w["ring"], False, len(w["ring"]) - 1
        for i, (xi, yi) in enumerate(ring):
            xj, yj = ring[j]
            if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                hit = not hit
            j = i
        if hit:
            return w
    return None


def nearest_airfield(lat: float, lon: float):
    return min(({"name": n, "km": js_round(km((lat, lon), (a, b)) * 10) / 10} for n, a, b in CONFIG["airfields"]), key=lambda x: x["km"])


def clock(t: int) -> str:
    return f"{t % DAY // 60:02d}:{t % 60:02d}"


def day_of(t: int) -> int:
    return t // DAY + 1


def when(t: int) -> str:
    return f"Day {day_of(t)}, {clock(t)}"


def num(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def whole(n, most: int) -> bool:
    return num(n) and n == int(n) and 0 <= n <= most
