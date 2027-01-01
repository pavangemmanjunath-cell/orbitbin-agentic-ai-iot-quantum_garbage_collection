# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""OrbitBin Agent Kit in Python: the message bus that knows nothing about waste. See documentation/ARCHITECTURE.md."""


def find_route(device, kb, net, links, paths):
    for step in paths[device]:
        link, _, via = step.partition(">")
        if not (net["satellite"] if link.startswith("sat") else net[link]):
            continue
        if links[link].get("maxKb") and kb > links[link]["maxKb"]:
            continue
        rest = find_route(via, kb, net, links, paths) if via else None
        if rest and not rest["path"]:
            continue
        path = [link, *rest["path"]] if rest else [link]
        ms = sum(links[q]["ms"] for q in path) + kb * 8000 / min(links[q]["kbps"] for q in path)
        return {"path": path, "ms": int(ms + 0.5)}
    return {"path": [], "ms": None}


class Bus:
    def __init__(self, handlers, field, desk, links, paths, find, kb=lambda m: 0.2, keep=120):
        self.handlers, self.field, self.desk, self.links = handlers, field, desk, links
        self.paths, self.find, self.kb, self.keep = paths, find, kb, keep

    def _crosses(self, m):
        return (m["from"] in self.field and m["to"] in self.desk) or (m["to"] in self.field and m["from"] in self.desk)

    def _route(self, m, w):
        return find_route(m["from"] if m["from"] in self.field else m["to"], self.kb(m), w["net"], self.links, self.paths)

    @staticmethod
    def send(w, src, to, kind, job, text, data=None, extra=None, due=None):
        w["queue"].append({"n": w["next"], "due": w["now"] if due is None else due, "from": src, "to": to, "type": kind, "job": job, "text": text, "data": data, **(extra or {})})
        w["next"] += 1

    def deliver(self, w):
        """Deliver everything that is due. A field message with no link stays in the queue."""
        for _ in range(500):
            w["queue"].sort(key=lambda m: (m["due"], m["n"]))
            i = next((i for i, m in enumerate(w["queue"]) if m["due"] <= w["now"] and not (self._crosses(m) and not self._route(m, w)["path"])), None)
            if i is None:
                return
            m = w["queue"].pop(i)
            way = self._route(m, w) if self._crosses(m) else None
            w["bus"].insert(0, {"at": w["now"], "from": m["from"], "to": m["to"], "type": m["type"], "text": m["text"], "job": m["job"], "via": way["path"] if way else [], "ms": way["ms"] if way else None, "late": bool(way and w["now"] > m["due"])})
            del w["bus"][self.keep:]
            handler = self.handlers.get(m["to"])
            if handler:
                handler(m, w, Tools(self, w, m))


class Tools:
    """What an agent may use while it handles one message."""

    def __init__(self, bus, w, m):
        self.bus, self.w = bus, w
        self.job = bus.find(w, m["job"])

    def post(self, src, to, kind, job, text, data=None, extra=None):
        self.bus.send(self.w, src, to, kind, job, text, data, extra)

    def later(self, minutes, src, to, kind, job, text, data=None):
        self.bus.send(self.w, src, to, kind, job, text, data, None, self.w["now"] + minutes)
