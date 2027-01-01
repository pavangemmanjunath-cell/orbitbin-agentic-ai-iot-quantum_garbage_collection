# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Reads the live state. Every call reads again, so an answer is never older than the question."""
from typing import Any, Dict, Union

from neuro_san.interfaces.coded_tool import CodedTool

from coded_tools.orbitbin.client import call


def clock(t: int) -> str:
    return f"Day {t // 1440 + 1}, {t % 1440 // 60:02d}:{t % 60:02d}"


class LiveState(CodedTool):
    """
    One small part of the city state, without personal data that the question does not need.
    """

    async def async_invoke(self, args: Dict[str, Any], sly_data: Dict[str, Any]) -> Union[Dict[str, Any], str]:
        """
        :param args: "part": overview, pickups, street, events, cases, yards or messages.
        :param sly_data: "orbitbin_session": the person's session with the server.
        :return: The part, with the time of the data.
        """
        v = await call(sly_data, "/api/state")
        if not v.get("who") or v["who"]["role"] != "control":
            return "Error: the control desk must sign in first."
        keep = lambda row, *names: {n: row.get(n) for n in names}
        parts = {
            "overview": lambda: {**v["totals"], "waitingForPerson": sum(p["status"] == "waiting for a person" for p in v["pickups"]), "eventsToCount": sum(e["status"] == "waiting for the count" for e in v["events"]), "openCases": sum(c["status"] == "waiting for an officer" for c in v["cases"]), "links": v["net"], "messagesWaiting": v["held"]},
            "pickups": lambda: [{**keep(p, "id", "ward", "status", "items", "eta"), "reasons": (p["review"] or {}).get("reasons")} for p in v["pickups"] if not p.get("doneAt")][:30],
            "street": lambda: [keep(s, "id", "ward", "left", "torn", "handed", "peak", "noticeOn") for s in sorted(v["spots"], key=lambda s: -s["left"])],
            "events": lambda: [keep(e, "id", "name", "kind", "guests", "ward", "status", "quote", "count", "bill") for e in v["events"][:20]],
            "cases": lambda: [keep(c, "id", "ward", "bags", "vehicle", "from", "before", "status") for c in v["cases"][:20]],
            "yards": lambda: [keep(y, "id", "name", "full", "temp_c", "methane_pct", "alerts") for y in v["yards"]],
            "messages": lambda: [{**keep(m, "from", "to", "type", "text", "via", "late"), "at": clock(m["at"])} for m in v["bus"][:20]],
        }
        part = args.get("part")
        return {"time": clock(v["now"]), part: parts[part]()} if part in parts else "Error: unknown part."
