# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Run the JavaScript engine and the Python engine side by side on random work and compare everything."""
import json
import random
import subprocess
from pathlib import Path

from backend.app.engine import act, new_world, region_report, view_for
from backend.app.shared import CONFIG, PEOPLE, WARDS

ROOT = Path(__file__).parents[2]
NODE = """
import { act, newWorld, viewFor, regionReport } from "./shared/core/engine.js";
let raw = ""; for await (const c of process.stdin) raw += c;
const w = newWorld(); const out = [];
for (const [who, type, payload] of JSON.parse(raw).steps) { const r = act(w, who, type, payload); out.push([structuredClone(r), structuredClone(viewFor(w, who))]); }
console.log(JSON.stringify({ out, world: w, region: regionReport(w, "east") }));
"""


def steps(seed, n=70):
    r = random.Random(seed)
    spots, ids = [s["id"] for s in CONFIG["spots"]], [f"{k}{i}" for k in "PEV" for i in range(1, 60)]
    place = lambda: dict(zip(("lat", "lon"), r.choice(WARDS)["c"])) if r.random() > 0.05 else {"lat": 1, "lon": 2}
    for _ in range(n):
        kind = r.choice(["book"] * 5 + ["tick"] * 7 + ["decide"] * 5 + ["judge", "plate", "bookEvent", "bookEvent", "countEvent", "countEvent", "notice", "clean", "report", "links", "links", "drones", "provider", "topup", "cancel", "cover", "share", "cancelEvent", "plan"])
        who = r.choice(PEOPLE) if r.random() < 0.1 else {"decide": PEOPLE[2], "countEvent": PEOPLE[2]}.get(kind, PEOPLE[r.randrange(2)] if kind in ("book", "topup", "cancel", "bookEvent", "cancelEvent", "report") else PEOPLE[3])
        found = {s: r.choice([0, 0, 1, 2]) for s in CONFIG["streams"]}
        start = 300 + r.randrange(6000)
        yield [who, kind, {
            "book": {**place(), "items": {s: r.choice([n, n, r.randrange(4)]) for s, n in found.items()}, "sell": {"newspaper": r.choice([0, 0, 3])}, "mode": r.choice(["demand", "round"]), "provider": r.choice(["city", "greenlane", "cleancart"]), "access": r.choice(["gate", "gate", "stairs"]), "photo": r.choice([None, {"found": found, "light": r.choice([0.05, 0.5]), "gps": r.choice([None, place()]), "boxes": [{"stream": "wet", "x": 0.1, "y": 0.1, "w": 0.2, "h": 0.2}]}])},
            "tick": {"minutes": r.choice([5, 20, 60, 240, 1440])}, "decide": {"id": r.choice(ids), "choice": r.choice(["load", "load", "leave"]), "items": {"dry": r.randrange(3)}, "message": "Sorry"},
            "judge": {"id": r.choice(ids), "choice": r.choice(["warn", "fine", "drop"])}, "plate": {"id": r.choice(ids), "reason": "Letter"},
            "bookEvent": {**place(), "kind": r.choice(["procession", "wedding", "ground"]), "guests": r.randrange(5, 900), "start": start, "end": start + r.randrange(-50, 400)}, "countEvent": {"id": r.choice(ids), "bins": 3, "street": 4, "flowers": 5},
            "notice": {"spot": r.choice(spots)}, "clean": {"spot": r.choice(spots)}, "report": {**place(), "bags": r.randrange(8)}, "links": {r.choice(["tower", "hub", "phone", "satellite"]): r.random() < 0.6},
            "drones": {"approved": True}, "provider": {"id": "greenlane", "approved": r.random() < 0.7}, "topup": {"amount": r.choice([50, 900])}, "cancel": {"id": r.choice(ids)}, "cancelEvent": {"id": r.choice(ids)}, "cover": {"yard": "Y3"}, "share": {"act": r.choice([0.2, 0.7, 2])}, "plan": {},
        }[kind]]


def same(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        a, b = ({k: v for k, v in x.items() if v is not None} for x in (a, b))
        assert a.keys() == b.keys(), f"{path}: {a.keys() ^ b.keys()}"
        for k in a:
            same(a[k], b[k], f"{path}.{k}")
    elif isinstance(a, list) and isinstance(b, list):
        assert len(a) == len(b), path
        for i, (x, y) in enumerate(zip(a, b)):
            same(x, y, f"{path}[{i}]")
    elif isinstance(a, float) or isinstance(b, float):
        assert abs(a - b) < 1e-6, f"{path}: {a} {b}"
    else:
        assert a == b, f"{path}: {a!r} {b!r}"


def test_parity():
    for seed in range(40):
        work = list(steps(seed))
        # Ids are guesses, so aim half of them at things that wait.
        w = new_world()
        for i, (who, kind, payload) in enumerate(work):
            waiting = {"decide": [p["id"] for p in w["pickups"] if p["review"] and not p["review"].get("by")], "judge": [c["id"] for c in w["cases"]], "plate": [c["id"] for c in w["cases"]], "countEvent": [e["id"] for e in w["events"] if e["status"] == "waiting for the count"]}.get(kind)
            if waiting and i % 5:
                payload["id"] = waiting[0]
            act(w, who, kind, payload)
        js = json.loads(subprocess.run(["node", "--input-type=module", "-e", NODE], input=json.dumps({"steps": work}), capture_output=True, text=True, encoding="utf-8", check=True, cwd=ROOT).stdout)
        w = new_world()
        for i, (who, kind, payload) in enumerate(work):
            r = act(w, who, kind, payload)
            same(json.loads(json.dumps(r)), js["out"][i][0], f"seed {seed} step {i} {kind}")
            same(json.loads(json.dumps(view_for(w, who))), js["out"][i][1], f"seed {seed} step {i} {kind} view")
        same(json.loads(json.dumps(w)), js["world"], f"seed {seed} world")
        same(region_report(w, "east"), js["region"], "region")
