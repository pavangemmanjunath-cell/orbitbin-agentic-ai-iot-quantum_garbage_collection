# OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
"""Starts the quantum-inspired route planner on the server."""
from typing import Any, Dict, Union

from neuro_san.interfaces.coded_tool import CodedTool

from coded_tools.orbitbin.client import call


class PlanRoutes(CodedTool):
    """
    Plans all open stops. Regions are planned in parallel, one process each.
    """

    async def async_invoke(self, args: Dict[str, Any], sly_data: Dict[str, Any]) -> Union[Dict[str, Any], str]:
        """
        :param args: none.
        :param sly_data: "orbitbin_session": the person's session with the server.
        :return: The number of stops and the kilometres before and after.
        """
        return await call(sly_data, "/api/act", {"type": "plan", "payload": {}})
