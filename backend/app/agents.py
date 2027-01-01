# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""The machine agents: plain rules, the same as in shared/core/agents.js."""
from .kit import Bus, find_route
from .shared import CONFIG, clock, js_round, nearest_airfield

STREAMS = list(CONFIG["streams"])
PATHS = {"truck": ["tower", "satbroad", "satiot"], "robot": ["hub>truck", "phone>phone", "tower", "satiot"], "drone": ["hub>truck", "phone>phone", "tower", "satiot"], "phone": ["tower", "satiot"]}


def bags(items):
    return sum(items.get(s) or 0 for s in STREAMS)


def say(items):
    return ", ".join(f"{items[s]} {CONFIG['streams'][s]['label'].lower()}" for s in STREAMS if items.get(s)) or "no bags"


def route(device, kb, net):
    return find_route(device, kb, net, CONFIG["links"], PATHS)


def check_picture(p):
    """Every reason here sends the job to a person."""
    if not p["photo"]:
        return ["There is no picture"]
    found, light, gps, why = p["photo"]["found"], p["photo"]["light"], p["photo"]["gps"], []
    if light < 0.13:
        why.append("The picture is too dark to check")
    for s in STREAMS:
        want, got = p["items"].get(s) or 0, found[s]
        name = f"{CONFIG['streams'][s]['bag']} {CONFIG['streams'][s]['label'].lower()}"
        if not want and got:
            why.append(f"A {name} bag is in the picture but not in the booking")
        elif got > want:
            why.append(f"{got} {name} bags in the picture, {want} booked")
        elif got < want and light >= 0.13:
            why.append(f"Only {got} of {want} {name} bags can be seen")
    if p["items"]["special"] or found["special"]:
        why.append("Special care waste always needs a person")
    if any(p["sell"].values()):
        why.append("A person counts paper and bottles before money is paid")
    if gps and gps["metres"] > 60:
        why.append(f"The photo was taken {gps['metres']} m from the pin")
    return why


def choose_machine(p, w):
    if p["access"] == "stairs":
        return "crew", "Stairs, so a crew member goes."
    i = p["items"]
    light = bags(i) == 1 and not i["sanitary"] and not i["special"] and not any(p["sell"].values())
    if w["dronesApproved"] and w["net"]["hub"] and light and nearest_airfield(p["lat"], p["lon"])["km"] >= 8:
        return "drone", "One light bag, flights approved, no airport within 8 km."
    return "robot", "The pickup robot goes."


def dispatch(m, w, t):
    p = t.job
    if not p:
        return
    p["machine"], why = choose_machine(p, w)
    p["status"] = "on the way"
    t.post("dispatch", "truck", "ROUTE", m["job"], f"Collect {say(p['items'])} in {p['ward']}. {why}")


def truck(m, w, t):
    p, job = t.job, m["job"]
    if not p:
        return
    if m["type"] == "ROUTE":
        minutes = CONFIG["onDemand"]["travelMin"]
        p["leftAt"], p["eta"] = w["now"], w["now"] + minutes
        t.post("truck", "user", "NOTICE", job, f"The truck has left the depot. It arrives at {clock(p['eta'])}.")
        t.later(minutes - 5, "truck", "user", "NOTICE", job, "The truck is 5 minutes away. You do not have to come down.")
        t.later(minutes, "truck", "truck", "PARK", job, "Driving to the pin.")
    elif m["type"] == "PARK":
        p["status"], p["arrivedAt"] = "at the gate", w["now"]
        t.post("truck", "control", "ARRIVED", job, f"At {p['lat']:.4f}, {p['lon']:.4f}.")
        t.post("truck", "user", "NOTICE", job, "The truck is at your gate.")
        crew = p["machine"] == "crew"
        t.later(2, "truck", "human" if crew else p["machine"], "REVIEW" if crew else "COLLECT", job, "Stairs: please collect by hand." if crew else "Go to the bag and check it.")
    elif m["type"] == "LOAD":
        p["status"], p["doneAt"] = "collected", w["now"]
        t.post("truck", "wallet", "SETTLE", job, "Loaded into closed compartments.")
        r = CONFIG["regions"][p["region"]]
        wet = p["final"].get("wet") or 0
        rest = bags(p["final"]) - wet
        if wet:
            t.later(50, "truck", "energy", "DELIVER", job, f"{wet} wet bag(s) to compost.", {"plant": r["compost"], "bags": wet})
        if rest:
            t.later(70, "truck", "energy", "DELIVER", job, f"{rest} other bag(s) to sorting, then the energy plant.", {"plant": r["energy"], "bags": rest})
    elif m["type"] == "LEAVE":
        p["status"], p["doneAt"] = "left at the gate", w["now"]


def collect(device):
    def handle(m, w, t):
        p, job = t.job, m["job"]
        if m["type"] == "COLLECT":
            p["status"] = "being checked"
            why = check_picture(p)
            if why:
                t.post(device, "human", "REVIEW", job, why[0] + (f", and {len(why) - 1} more" if len(why) > 1 else "") + ".", None, {"reasons": why})
            else:
                p["final"], p["sellFinal"] = dict(p["items"]), {}
                t.later(3, device, "truck", "LOAD", job, f"Picture matches the booking: {say(p['items'])}.")
        elif m["type"] == "DO_LOAD":
            t.later(3, device, "truck", "LOAD", job, f"Loading {say(p['final'])}.")
        elif m["type"] == "DO_LEAVE":
            t.post(device, "truck", "LEAVE", job, "Bag left where it was.")
    return handle


def event(m, w, t):
    e = next((x for x in w["events"] if x["id"] == m["data"]["event"]), None)
    if m["type"] == "START":
        e["status"] = "running"
        t.later(e["end"] - w["now"], "event", "event", "END", None, f"{e['name']}: the event is over.", {"event": e["id"]})
    elif m["type"] == "END":
        e["status"] = "waiting for the count"
        t.post("event", "human", "COUNT", None, f"{e['name']} near {e['ward']} is over. Please clean up and count the bags.", {"event": e["id"]})


def human(m, w, t):
    if t.job:
        t.job["status"] = "waiting for a person"
        t.job["review"] = {"since": w["now"], "reasons": m.get("reasons") or [m["text"]]}


def wallet(m, w, t):
    p = t.job
    account = w["wallets"][p["user"]]

    def pay(amount, text):
        account["balance"] += amount
        account["ledger"].insert(0, {"at": w["now"], "amount": amount, "text": text, "job": p["id"]})
    o = CONFIG["onDemand"]
    extra = max(0, bags(p["final"]) - max(o["includedBags"], bags(p["items"])))
    fee = p["price"] + extra * (o["extraBag"] if p["mode"] == "demand" else 0)
    if fee:
        pay(-fee, f"Pickup by {next(x['name'] for x in CONFIG['providers'] if x['id'] == p['provider'])}")
    credit = sum(n * CONFIG["sell"][k]["pay"] for k, n in (p.get("sellFinal") or {}).items())
    if credit:
        pay(credit, "Paper and bottles sold")
    p["paid"] = {"fee": fee, "credit": credit}
    t.post("wallet", "user", "NOTICE", m["job"], "Collected." + (f" Fee ₹{fee}." if fee else " This round is free.") + (f" ₹{credit} was added to your wallet for your next pickup." if credit else ""))


def energy(m, w, t):
    plant = next(x for x in CONFIG["plants"] if x["id"] == m["data"]["plant"])
    n = m["data"]["bags"]
    w["delivered"][plant["id"]] = w["delivered"].get(plant["id"], 0) + n
    t.job["went"] = [*(t.job.get("went") or []), plant["name"]]
    t.post("energy", "impact", "RECORD", m["job"], f"{plant['name']} received {n} bag(s).", {"bags": n})


def impact(m, w, t):
    w["keptFromYard"] += m["data"]["bags"]


def yard(m, w, t):
    for y in yard_report(w):
        for a in y["alerts"]:
            t.post("yard", "control", "ALERT", None, f"{y['name']}: {a}")


def user(m, w, t):
    if t.job:
        t.job["notices"].append({"at": w["now"], "text": m["text"]})


def yard_report(w):
    lim, out = CONFIG["yardAlerts"], []
    for y in w["yards"]:
        full, alerts = js_round(y["height_m"] / y["limit_m"] * 100), []
        if y["temp_c"] >= lim["temp_c"]:
            alerts.append(f"hot spot of {js_round(y['temp_c'])} °C, fire risk. Send a crew and cover it with soil.")
        if y["methane_pct"] >= lim["methane_pct"]:
            alerts.append(f"methane at {y['methane_pct']:.1f}%. Open the gas wells and keep flames away.")
        if full >= lim["height_share"] * 100:
            alerts.append(f"{full}% of its safe height. Send new loads to another region.")
        out.append({**y, "full": full, "alerts": alerts})
    return out


BUS = Bus(
    handlers={"dispatch": dispatch, "truck": truck, "robot": collect("robot"), "drone": collect("drone"), "event": event, "human": human, "wallet": wallet, "energy": energy, "impact": impact, "yard": yard, "user": user},
    field=["truck", "robot", "drone"], desk=["dispatch", "human", "control", "wallet", "user", "energy"], links=CONFIG["links"], paths=PATHS,
    find=lambda w, i: next((p for p in w["pickups"] if p["id"] == i), None), kb=lambda m: 0.4 if m["type"] == "REVIEW" else 0.2,
)
