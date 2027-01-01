# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""The world and the only ways to change it, the same rules as shared/core/engine.js.

backend/tests/test_parity.py runs both engines side by side and compares every step.
"""
import copy
import math
import re

from .agents import BUS, STREAMS, bags, say, yard_report
from .quantum import plan_all
from .shared import CONFIG, DAY, PEOPLE, WARDS, clock, day_of, js_round, km, num, ward_at, when, whole

send, deliver = BUS.send, BUS.deliver
SELL = list(CONFIG["sell"])


def no(reason):
    return {"ok": False, "reason": reason}


def find(rows, key):
    return next((x for x in rows if x["id"] == key), None)


def new_world():
    spots = [{"id": s["id"], "ward": s["ward"], "region": s["region"], "lat": s["lat"], "lon": s["lon"], "perDay": s["bags"], "habit": s["habit"], "camera": True, **_empty_spot()} for s in CONFIG["spots"]]
    return {
        "v": 3, "now": 270, "next": 1,
        "wallets": {p["id"]: {"balance": CONFIG["startBalance"], "ledger": []} for p in PEOPLE if p["role"] == "resident"},
        "homes": {"arjun": {"lat": 12.9116, "lon": 77.6389}, "lakshmi": {"lat": 13.0035, "lon": 77.5709}},
        "providers": copy.deepcopy(CONFIG["providers"]), "yards": copy.deepcopy(CONFIG["yards"]), "spots": spots, "act": CONFIG["street"]["act"],
        "cases": [], "seen": {}, "events": [], "pickups": [], "queue": [], "bus": [], "delivered": {}, "keptFromYard": 0,
        "net": {"tower": True, "hub": True, "phone": True, "satellite": True}, "plan": None, "dronesApproved": False,
    }


def _empty_spot():
    return {"left": 0, "handed": 0, "owed": 0, "hours": [0] * 24, "noticeUntil": 0, "told": False, "torn": 0}


def next_times(w):
    base = w["now"] // DAY * DAY
    return [t for d in (0, 1) for r in CONFIG["rounds"] if (t := base + d * DAY + r) > w["now"] + 5][:4]


def _provider(w, r, key, ward):
    p = find(w["providers"], key)
    if not p or not p["approved"]:
        return None, no("This provider is not approved by the city right now.")
    if ward["r"] not in p["regions"]:
        return None, no(f"{p['name']} does not serve the {CONFIG['regions'][ward['r']]['label']} region.")
    return p, None


def check_booking(w, user, r):
    if user not in w["wallets"]:
        return no("Sign in as a resident first.")
    if not num(r.get("lat")) or not num(r.get("lon")):
        return no("Set the pickup point first.")
    ward = ward_at(r["lat"], r["lon"])
    if not ward:
        return no("This point is outside the service area.")
    items, sell = {}, {}
    for s in STREAMS:
        n = (r.get("items") or {}).get(s)
        items[s] = 0 if n is None else n
        if not whole(items[s], 6):
            return no("Use 0 to 6 bags of each kind.")
    for s in SELL:
        n = (r.get("sell") or {}).get(s)
        sell[s] = 0 if n is None else n
        if not whole(sell[s], 20):
            return no("Use 0 to 20 bundles.")
    if not bags(items) and not any(sell.values()):
        return no("Add at least one bag, or something to sell.")
    mode = "demand" if r.get("mode") == "demand" else "round"
    provider, bad = _provider(w, r, "city" if mode == "round" else r.get("provider") or "city", ward)
    if bad:
        return bad
    at, price = r.get("at"), 0
    if mode == "round":
        at = next_times(w)[0] if at is None else at
        if at not in next_times(w):
            return no("Pick one of the next rounds.")
    else:
        o = CONFIG["onDemand"]
        at = w["now"] if at is None else at
        if not num(at) or at != int(at) or at < w["now"] or at > w["now"] + 2 * DAY:
            return no("Pick a time in the next two days.")
        if at % DAY < o["from"]:
            at += o["from"] - at % DAY
        if at % DAY > o["to"]:
            return no(f"On-demand pickup runs from {clock(o['from'])} to {clock(o['to'])}.")
        price = provider["price"] + max(0, bags(items) - o["includedBags"]) * o["extraBag"]
        free = w["wallets"][user]["balance"] - sum(p["price"] for p in w["pickups"] if p["user"] == user and p["status"] != "cancelled" and not p.get("doneAt"))
        if free < price:
            return no(f"This pickup costs ₹{price} and your free wallet balance is ₹{free}. Top up, sell paper or bottles, or use a free round.")
    credit = sum(n * CONFIG["sell"][k]["pay"] for k, n in sell.items())
    return {"ok": True, "ward": ward["name"], "region": ward["r"], "items": items, "sell": sell, "mode": mode, "provider": provider["id"], "providerName": provider["name"], "at": at, "when": when(at), "price": price, "credit": credit}


def open_stops(w):
    out = {r: [] for r in CONFIG["regions"]}
    for rows, what, wanted in ((w["pickups"], "pickup", lambda x: x["status"] == "booked"), (w["spots"], "street", lambda x: x["left"]), (w["events"], "event", lambda x: x["status"] == "waiting for the count")):
        for x in rows:
            if wanted(x):
                out[x["region"]].append({"lat": x["lat"], "lon": x["lon"], "what": what})
    return out


def event_bill(c):
    e = CONFIG["events"]
    return e["base"] + c["bins"] * e["bin"] + c["street"] * e["street"] + c["flowers"] * e["flowers"]


def check_event(w, user, r):
    if user not in w["wallets"]:
        return no("Sign in as a resident first.")
    kind = CONFIG["events"]["kinds"].get(str(r.get("kind")))
    if not kind:
        return no("Choose what kind of event it is.")
    ward = ward_at(r["lat"], r["lon"]) if num(r.get("lat")) and num(r.get("lon")) else None
    if not ward:
        return no("Set a point inside the service area.")
    guests, start, end = r.get("guests"), r.get("start"), r.get("end")
    if not whole(guests, 20000) or guests < 10:
        return no("Use 10 to 20,000 guests.")
    if not all(num(t) and t == int(t) for t in (start, end)) or start < w["now"] or end <= start or end - start > DAY or start > w["now"] + 30 * DAY:
        return no("Choose a start in the next 30 days and an end after it, within one day.")
    provider, bad = _provider(w, r, r.get("provider") or "city", ward)
    if bad:
        return bad
    estimate = {k: math.ceil(guests * kind[k] / 100) for k in ("bins", "street", "flowers")}
    return {"ok": True, "kind": r["kind"], "name": str(r.get("name") or kind["label"])[:60], "guests": guests, "ward": ward["name"], "region": ward["r"], "start": start, "end": end, "when": f"{when(start)} to {clock(end)}", "provider": provider["id"], "providerName": provider["name"], "estimate": estimate, "quote": event_bill(estimate)}


# ---- actions ---------------------------------------------------------------
def book(w, who, r):
    c = check_booking(w, who["id"], r)
    if not c["ok"]:
        return c
    photo = _clean_photo(r.get("photo"), r)
    p = {
        "id": f"P{w['next']}", "user": who["id"], "lat": r["lat"], "lon": r["lon"], "ward": c["ward"], "region": c["region"], "note": str(r.get("note") or "")[:140],
        "access": "stairs" if r.get("access") == "stairs" else "gate", "items": c["items"], "sell": c["sell"], "mode": c["mode"], "provider": c["provider"], "at": c["at"], "price": c["price"],
        "photo": photo, "status": "booked", "leftAt": None, "eta": None, "arrivedAt": None, "machine": None, "review": None, "final": None, "notices": [], "madeAt": w["now"],
    }
    w["next"] += 1
    w["pickups"].insert(0, p)
    w["homes"][who["id"]] = {"lat": p["lat"], "lon": p["lon"]}
    send(w, "user", "dispatch", "BOOK", p["id"], f"{say(p['items'])} at {p['ward']}, {when(p['at'])}.", None, None, max(w["now"], p["at"] - CONFIG["onDemand"]["travelMin"]))
    return {**c, "ok": True, "id": p["id"]}


def _own(w, who, r):
    return next((x for x in w["pickups"] if x["id"] == r.get("id") and x["user"] == who["id"]), None)


def photo(w, who, r):
    p = _own(w, who, r)
    if not p:
        return no("No such pickup.")
    if p["status"] not in ("booked", "on the way"):
        return no("It is too late to change the picture.")
    clean = _clean_photo(r.get("photo"), p)
    if not clean:
        return no("This picture could not be read.")
    p["photo"] = clean
    return {"ok": True, "id": p["id"]}


def cancel(w, who, r):
    p = _own(w, who, r)
    if not p:
        return no("No such pickup.")
    if p["status"] != "booked":
        return no("The truck has already started, so this pickup cannot be cancelled.")
    p["status"] = "cancelled"
    w["queue"] = [m for m in w["queue"] if m["job"] != p["id"]]
    return {"ok": True, "id": p["id"]}


def decide(w, who, r):
    p, choice = find(w["pickups"], r.get("id")), r.get("choice")
    if not p or not p["review"] or p["review"].get("by"):
        return no("This pickup is not waiting for a person.")
    if choice not in ("load", "leave"):
        return no("Choose load or leave.")
    text = str(r.get("message") or "")[:200]
    if choice == "leave" and not text:
        return no("Tell the resident why the bag stays.")
    pick = lambda new, old, keys: {k: old[k] if (new or {}).get(k) is None else new[k] for k in keys}
    counts, sold = pick(r.get("items"), p["items"], STREAMS), pick(r.get("sell"), p["sell"], SELL)
    if not all(whole(n, 12) for n in counts.values()) or not all(whole(n, 20) for n in sold.values()):
        return no("Use whole numbers for the counts.")
    p["review"].update(by=who["name"], choice=choice, at=w["now"], message=text)
    p["status"] = "being loaded" if choice == "load" else "being left"
    p["final"], p["sellFinal"] = (counts, sold) if choice == "load" else ({}, {})
    if text:
        send(w, "human", "user", "NOTICE", p["id"], text)
    device = "truck" if p["machine"] == "crew" else p["machine"]
    send(w, "human", device, choice.upper() if device == "truck" else f"DO_{choice.upper()}", p["id"], f"{who['name']}: {'load it' if choice == 'load' else 'leave it'}.")
    deliver(w)
    return {"ok": True, "id": p["id"], "choice": choice}


def topup(w, who, r):
    n = r.get("amount")
    if who["id"] not in w["wallets"] or not whole(n, 500) or not n:
        return no("Top up between ₹1 and ₹500.")
    a = w["wallets"][who["id"]]
    a["balance"] += n
    a["ledger"].insert(0, {"at": w["now"], "amount": n, "text": "Demo top-up, no real payment"})
    return {"ok": True, "balance": a["balance"]}


def links(w, who, r):
    for k in ("tower", "hub", "phone", "satellite"):
        if isinstance(r.get(k), bool):
            w["net"][k] = r[k]
    deliver(w)
    return {"ok": True, "net": w["net"]}


def plan(w, who, r):
    regions = plan_all(open_stops(w))
    n = sum(len(x["stops"]) for x in regions.values())
    if not n:
        return no("There are no open stops to plan.")
    w["plan"] = {"at": w["now"], "regions": regions}
    after, before = (sum(x["km"][k] for x in regions.values()) for k in ("quantum", "nearest"))
    send(w, "dispatch", "optimiser", "STOPS", None, f"{n} open stops in {len(regions)} regions.")
    send(w, "optimiser", "truck", "PLAN", None, f"New order for all trucks: {after:.1f} km instead of {before:.1f} km.")
    deliver(w)
    return {"ok": True, "stops": n, "km": js_round(after * 10) / 10, "before": js_round(before * 10) / 10}


def drones(w, who, r):
    w["dronesApproved"] = r.get("approved") is True
    return {"ok": True}


def provider(w, who, r):
    p = find(w["providers"], r.get("id"))
    if not p:
        return no("No such provider.")
    p["approved"] = r.get("approved") is True
    return {"ok": True}


def cover(w, who, r):
    y = find(w["yards"], r.get("yard"))
    if not y:
        return no("No such yard.")
    y["temp_c"], y["methane_pct"] = min(y["temp_c"], 42), min(y["methane_pct"], 0.6)
    send(w, "control", "yard", "COVERED", None, f"{y['name']}: crew covered the hot spot and opened the gas wells.")
    deliver(w)
    return {"ok": True}


def notice(w, who, r):
    s = find(w["spots"], r.get("spot"))
    if not s:
        return no("No such street spot.")
    s["noticeUntil"] = w["now"] + CONFIG["street"]["noticeDays"] * DAY
    send(w, "control", "user", "AREA_NOTICE", None, f"To everyone within {CONFIG['street']['noticeKm']} km: {notice_text(w, s)}")
    deliver(w)
    return {"ok": True, "ward": s["ward"]}


def clean(w, who, r):
    s = find(w["spots"], r.get("spot"))
    if not s:
        return no("No such street spot.")
    taken = s["left"]
    s["left"], s["torn"], s["told"] = 0, 0, False
    send(w, "control", "dispatch", "CLEAN", None, f"Crew takes {taken} bag(s) from the street near {s['ward']}.")
    deliver(w)
    return {"ok": True, "bags": taken}


def plate(w, who, r):
    c, why = find(w["cases"], r.get("id")), str(r.get("reason") or "").strip()[:100]
    if not c:
        return no("No such case.")
    if len(why) < 4:
        return no("Write why you need the number plate.")
    c["open"] = True
    c["log"].append({"at": w["now"], "text": f"{who['name']} opened the plate: {why}"})
    return {"ok": True}


def judge(w, who, r):
    c, choice = find(w["cases"], r.get("id")), r.get("choice")
    if not c or c["status"] != "waiting for an officer":
        return no("This case is closed or does not exist.")
    if choice not in ("warn", "fine", "drop"):
        return no("Choose warn, fine or drop.")
    if choice != "drop" and not c.get("open"):
        return no("Open the number plate first, so the letter goes to the right owner.")
    if choice == "fine" and not c["before"]:
        return no("A first case gets a warning with a pickup offer. A fine comes with the second case.")
    if choice != "drop":
        w["seen"][c["plate"]] = w["seen"].get(c["plate"], 0) + 1
    c["status"] = {"warn": "warning sent", "fine": "fine sent", "drop": "dropped"}[choice]
    c["amount"] = CONFIG["street"]["fine"] if choice == "fine" else 0
    tail = {"fine": f", ₹{c['amount']}, appeal within {CONFIG['street']['appealDays']} days", "warn": ", with an offer to book a pickup", "drop": ""}[choice]
    c["log"].append({"at": w["now"], "text": f"{who['name']}: {c['status']}{tail}"})
    send(w, "control", "user", "CASE", None, f"Case {c['id']}: {c['status']}.")
    deliver(w)
    return {"ok": True, "status": c["status"]}


def book_event(w, who, r):
    c = check_event(w, who["id"], r)
    if not c["ok"]:
        return c
    e = {"id": f"E{w['next']}", "user": who["id"], "lat": r["lat"], "lon": r["lon"], **{k: c[k] for k in ("kind", "name", "guests", "ward", "region", "start", "end", "provider", "estimate", "quote")}, "status": "booked", "count": None, "bill": None, "by": None}
    w["next"] += 1
    w["events"].insert(0, e)
    send(w, "user", "event", "START", None, f"{e['name']}, {e['guests']} guests, near {e['ward']}.", {"event": e["id"]}, None, e["start"])
    return {**c, "id": e["id"]}


def cancel_event(w, who, r):
    e = next((x for x in w["events"] if x["id"] == r.get("id") and x["user"] == who["id"]), None)
    if not e:
        return no("No such event.")
    if e["status"] != "booked":
        return no("The event has started, so it cannot be cancelled.")
    e["status"] = "cancelled"
    w["queue"] = [m for m in w["queue"] if (m["data"] or {}).get("event") != e["id"]]
    return {"ok": True, "id": e["id"]}


def count_event(w, who, r):
    e = find(w["events"], r.get("id"))
    if not e or e["status"] != "waiting for the count":
        return no("This event is not waiting for a count.")
    c = {k: r.get(k) for k in ("bins", "street", "flowers")}
    if not all(whole(n, 2000) for n in c.values()):
        return no("Use whole numbers for the counts.")
    e.update(count=c, bill=event_bill(c), by=who["name"], status="bill sent")
    plant = CONFIG["regions"][e["region"]]["compost"]
    w["delivered"][plant] = w["delivered"].get(plant, 0) + c["flowers"]
    send(w, "human", "event", "COUNTED", None, f"{who['name']} counted {sum(c.values())} bags after {e['name']}. Bill: ₹{e['bill']}.", {"event": e["id"]})
    deliver(w)
    return {"ok": True, "bill": e["bill"]}


def share(w, who, r):
    if not num(r.get("act")) or not 0 <= r["act"] <= 0.9:
        return no("Use a share from 0 to 90%.")
    w["act"] = r["act"]
    return {"ok": True}


def report(w, who, r):
    lat, lon, n = r.get("lat"), r.get("lon"), r.get("bags")
    ward = ward_at(lat, lon) if num(lat) and num(lon) else None
    if not ward:
        return no("This point is outside the service area.")
    if not whole(n, 50) or not n:
        return no("Say how many bags, from 1 to 50.")
    s = next((x for x in w["spots"] if km((x["lat"], x["lon"]), (lat, lon)) < 0.3), None)
    if not s:
        if len(w["spots"]) >= 60:
            return no("The list is full. Please tell the control room.")
        s = {"id": f"S{w['next']}", "ward": ward["name"], "region": ward["r"], "lat": lat, "lon": lon, "perDay": 0, "habit": "none", "camera": False, **_empty_spot(), "told": True}
        w["next"] += 1
        w["spots"].append(s)
    s["left"] += n
    s["hours"][w["now"] // 60 % 24] += n
    send(w, "user", "control", "REPORT", None, f"{n} bag(s) reported near {s['ward']}.")
    deliver(w)
    return {"ok": True, "spot": s["id"], "ward": s["ward"]}


def tick(w, who, r):
    minutes = r.get("minutes")
    end = w["now"] + max(0, min(DAY, js_round(minutes) if num(minutes) else 0))
    while w["now"] < end:
        midnight, hour = (w["now"] // DAY + 1) * DAY, (w["now"] // 60 + 1) * 60
        w["now"] = min([end, hour, *(m["due"] for m in w["queue"] if m["due"] > w["now"])])
        if w["now"] == hour:
            _new_hour(w)
        if w["now"] == midnight:
            _new_day(w)
        deliver(w)
    return {"ok": True, "now": w["now"]}


def _new_hour(w):
    c, h = CONFIG["street"], (w["now"] // 60 + 23) % 24
    v = c["vehicles"][day_of(w["now"]) % len(c["vehicles"])]
    if v["hour"] == h:
        _vehicle(w, v)
    for s in w["spots"]:
        s["owed"] += s["perDay"] * c["habit"].get(s["habit"], {}).get(str(h), 0)
        n = math.floor(s["owed"] + 1e-9)
        s["owed"] -= n
        for _ in range(n):
            s["share"] = s.get("share", 0) + (w["act"] if w["now"] <= s["noticeUntil"] else 0)
            if s["share"] >= 1:
                s["share"] -= 1
                s["handed"] += 1
            else:
                s["left"] += 1
                s["hours"][h] += 1
        if h == c["dogHour"] and s["left"] > s["torn"]:
            torn = math.ceil((s["left"] - s["torn"]) * c["dogShare"])
            s["torn"] += torn
            send(w, "camera", "control", "DOGS", None, f"Street dogs tore {torn} bag(s) near {s['ward']}. Send a crew before the morning.")
        if s["left"] >= c["alertAt"] and not s["told"]:
            s["told"] = True
            send(w, "camera", "control", "SPOT", None, f"{s['left']} bags are lying near {s['ward']}. Most come around {peak(s)}.")


def _vehicle(w, v):
    s, side = find(w["spots"], v["spot"]), CONFIG["regions"][v["from"]]["label"]
    s["left"] += v["bags"]
    s["hours"][v["hour"]] += v["bags"]
    w["cases"].insert(0, {"id": f"V{w['next']}", "at": w["now"], "spot": s["id"], "ward": s["ward"], "bags": v["bags"], "vehicle": v["kind"], "from": side, "plate": v["plate"], "before": w["seen"].get(v["plate"], 0), "status": "waiting for an officer", "log": []})
    w["next"] += 1
    del w["cases"][40:]
    send(w, "camera", "control", "VEHICLE", None, f"A {v['kind']} left {v['bags']} bags near {s['ward']}. It came from the {side} side.")


def peak(s):
    day = CONFIG["street"]["habit"].get(s["habit"])
    return f"{int(max(sorted(day, key=int), key=lambda k: day[k])):02d}:00" if day else "no fixed hour"


def notice_text(w, s):
    return f"Bags are being left on the street near {s['ward']}. Nobody has to wait for the truck: book the free round at {clock(next_times(w)[0])}, or pay on demand and choose your own time."


def _new_day(w):
    c = CONFIG["city"]
    to_yard, part = c["wet"] - c["wetProcessed"] + c["dry"] - c["dryProcessed"], {"Y1": 0.45, "Y2": 0.2, "Y3": 0.35}
    for y in w["yards"]:
        y["height_m"] = js_round((y["height_m"] + to_yard * part[y["id"]] / (0.8 * y["area_ha"] * 10000)) * 1000) / 1000
        y["temp_c"] = js_round((y["temp_c"] + (1.5 if y["temp_c"] > 50 else 0.3)) * 10) / 10
    send(w, "satellite", "yard", "SURVEY", None, "Daily height and heat picture of every yard.")


def _clean_photo(photo, r):
    if not isinstance(photo, dict) or not isinstance(photo.get("found"), dict):
        return None
    found = {s: max(0, min(20, js_round(v))) if num(v := photo["found"].get(s)) else 0 for s in STREAMS}
    pic = photo.get("picture")
    good = isinstance(pic, str) and (re.fullmatch(r"data:image/jpeg;base64,[A-Za-z0-9+/=]{100,120000}", pic) or re.fullmatch(r"img/sample-[a-z]+\.jpg", pic))
    g, gps = photo.get("gps"), None
    if isinstance(g, dict) and num(g.get("lat")) and num(g.get("lon")):
        gps = {"lat": g["lat"], "lon": g["lon"], "metres": js_round(km((g["lat"], g["lon"]), (r["lat"], r["lon"])) * 1000)}
    boxes = [{k: b[k] for k in ("stream", "x", "y", "w", "h")} for b in (photo.get("boxes") if isinstance(photo.get("boxes"), list) else [])[:20]
             if isinstance(b, dict) and b.get("stream") in STREAMS and all(num(b.get(k)) and 0 <= b[k] <= 1 for k in "xywh")]
    light = photo.get("light")
    return {"found": found, "light": max(0, min(1, light)) if num(light) else 0, "picture": pic if good else None, "gps": gps, "boxes": boxes}


R, O, C = "resident", "operator", "control"
ACTS = {
    "book": (book, [R]), "photo": (photo, [R]), "cancel": (cancel, [R]), "topup": (topup, [R]), "bookEvent": (book_event, [R]), "cancelEvent": (cancel_event, [R]),
    "decide": (decide, [O]), "countEvent": (count_event, [O]), "links": (links, [C]), "plan": (plan, [C]), "drones": (drones, [C]), "provider": (provider, [C]),
    "cover": (cover, [C]), "notice": (notice, [C]), "clean": (clean, [C]), "plate": (plate, [C]), "judge": (judge, [C]), "share": (share, [C]),
    "report": (report, [R, O, C]), "tick": (tick, [C, O, R]),
}


def act(w, who, kind, payload=None):
    if kind not in ACTS:
        return no("Unknown action.")
    run, roles = ACTS[kind]
    if not who or who["role"] not in roles:
        return no(f"Only {' or '.join(roles)} accounts can do this.")
    return run(w, who, payload or {})


def until_next(w):
    due = [m["due"] for m in w["queue"] if m["due"] > w["now"]]
    return min(due) - w["now"] if due else 0


def view_for(w, who):
    """What one person may see. Residents see only their own data; visitors see none."""
    uid, staff = (who or {}).get("id"), bool(who) and who["role"] != R
    mine = w["pickups"] if staff else [p for p in w["pickups"] if who and p["user"] == uid]
    ids, home = {p["id"] for p in mine}, w["homes"].get(uid)
    near = [s for s in w["spots"] if w["now"] <= s["noticeUntil"] and km((s["lat"], s["lon"]), (home["lat"], home["lon"])) <= CONFIG["street"]["noticeKm"]] if home else []
    return {
        "v": w["v"], "now": w["now"], "who": who, "net": w["net"], "dronesApproved": w["dronesApproved"], "providers": w["providers"], "yards": yard_report(w),
        "wallet": w["wallets"].get(uid), "home": home, "pickups": mine, "times": next_times(w),
        "bus": [m for m in w["bus"] if staff or m["job"] in ids], "held": sum(1 for m in w["queue"] if m["due"] <= w["now"] and (staff or m["job"] in ids)),
        "spots": [{**s, "peak": peak(s), "noticeOn": w["now"] <= s["noticeUntil"]} for s in w["spots"]], "act": w["act"], "plan": w["plan"] if staff else None,
        "cases": [{**c, "plate": c["plate"] if c.get("open") else None} for c in w["cases"]] if who and who["role"] == C else [], "caseCount": len(w["cases"]),
        "events": [e for e in w["events"] if staff or e["user"] == uid] if who else [],
        "areaNotices": [notice_text(w, s) for s in near],
        "totals": {"active": sum(1 for p in w["pickups"] if not p.get("doneAt") and p["status"] != "cancelled"), "done": sum(1 for p in w["pickups"] if p["status"] == "collected"), "keptFromYard": w["keptFromYard"], "delivered": w["delivered"]},
        "next": until_next(w),
    }


def region_report(w, key):
    r, c = CONFIG["regions"][key], CONFIG["city"]
    wards = sum(1 for x in WARDS if x["r"] == key)
    t = lambda n: js_round(n * (wards / len(WARDS)))
    name = lambda k: find(CONFIG["plants"], k)["name"]
    return {
        "id": key, "region": r["label"], "wards": wards, "wetTonnes": t(c["wet"]), "dryTonnes": t(c["dry"]), "processedTonnes": t(c["wetProcessed"] + c["dryProcessed"]), "toYardTonnes": t(c["wet"] - c["wetProcessed"] + c["dry"] - c["dryProcessed"]),
        "yard": find(CONFIG["yards"], r["yard"])["name"], "compost": name(r["compost"]), "energy": name(r["energy"]),
        "providers": [{"name": p["name"], "kind": p["kind"], "approved": p["approved"], "price": p["price"]} for p in w["providers"] if key in p["regions"]],
    }
