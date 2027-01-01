# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Prepares an action. Only a person can release it."""
from typing import Any, Dict, Union

from neuro_san.interfaces.coded_tool import CodedTool

from coded_tools.orbitbin.client import call

FIELD = {"notice": "spot", "clean": "spot", "cover": "yard"}


class ProposeAction(CodedTool):
    """
    The human in the loop. The client puts the action that a person clicked into sly_data. The model
    cannot write there, so it cannot approve its own idea.
    """

    async def async_invoke(self, args: Dict[str, Any], sly_data: Dict[str, Any]) -> Union[Dict[str, Any], str]:
        """
        :param args: "action" and "target".
        :param sly_data: "approved": {"action", "target"} when a person has clicked Approve.
        :return: The result, or a note that the action waits for a person.
        """
        wanted = {"action": args.get("action"), "target": args.get("target")}
        if wanted["action"] not in FIELD:
            return "Error: unknown action."
        if sly_data.get("approved") != wanted:
            return {"status": "waiting for approval", "proposal": wanted}
        sly_data["approved"] = None  # one click, one action
        return {"status": "done", "result": await call(sly_data, "/api/act", {"type": wanted["action"], "payload": {FIELD[wanted["action"]]: wanted["target"]}})}
