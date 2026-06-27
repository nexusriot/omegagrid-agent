from __future__ import annotations

from typing import Any, Dict

from skills.base import BaseSkill


class DelegateSkill(BaseSkill):
    name = "delegate"
    description = (
        "Spawn a fresh sub-agent to solve a self-contained goal and return its answer. "
        "Use to break complex tasks into independent sub-tasks — each sub-agent has full "
        "access to all tools and skills. The caller sees only the final answer."
    )
    parameters = {
        "goal": {
            "type": "string",
            "description": "The specific sub-task or question for the sub-agent to solve",
            "required": True,
        },
        "max_steps": {
            "type": "integer",
            "description": "Max reasoning steps for the sub-agent (default 6)",
            "required": False,
        },
    }

    def __init__(self):
        self._agent = None

    def set_agent(self, agent) -> None:
        """Wire the AgentService after it has been constructed (avoids circular deps)."""
        self._agent = agent

    def execute(self, goal: str, max_steps: int = 6, **kwargs) -> Dict[str, Any]:
        if not self._agent:
            return {"error": "Delegate skill not initialized — agent reference not set"}
        goal = (goal or "").strip()
        if not goal:
            return {"error": "goal is required and must not be empty"}
        try:
            result = self._agent.run(query=goal, remember=False, max_steps=int(max_steps))
            return {
                "answer": result.get("answer", ""),
                "session_id": result.get("session_id"),
                "step_count": result.get("meta", {}).get("step_count", 0),
            }
        except Exception as e:
            return {"error": f"Sub-agent failed: {e}"}
