"""Tests for DelegateSkill.

The agent is mocked — these tests only verify the skill's protocol:
that it wires correctly, passes the right args, and handles errors.
"""
from unittest.mock import MagicMock

import pytest

from skills.delegate import DelegateSkill



def _agent(answer="Sub-agent result.", step_count=2, session_id=99, *, raise_exc=False):
    agent = MagicMock()
    if raise_exc:
        agent.run.side_effect = RuntimeError("LLM unavailable")
    else:
        agent.run.return_value = {
            "answer": answer,
            "session_id": session_id,
            "meta": {"step_count": step_count},
        }
    return agent


@pytest.fixture
def skill():
    s = DelegateSkill()
    s.set_agent(_agent())
    return s



class TestUninitialised:
    def test_execute_before_set_agent_returns_error(self):
        s = DelegateSkill()
        out = s.execute(goal="do something")
        assert "error" in out
        assert "not initialized" in out["error"].lower()

    def test_set_agent_enables_execution(self):
        s = DelegateSkill()
        s.set_agent(_agent(answer="hello"))
        out = s.execute(goal="say hello")
        assert out["answer"] == "hello"



class TestDelegationContract:
    def test_goal_passed_as_query(self, skill):
        skill._agent = _agent()
        skill.execute(goal="What is 2+2?")
        skill._agent.run.assert_called_once()
        call_kwargs = skill._agent.run.call_args[1] or {}
        call_args = skill._agent.run.call_args[0]
        query = call_kwargs.get("query") or (call_args[0] if call_args else None)
        assert query == "What is 2+2?"

    def test_remember_is_always_false(self, skill):
        skill._agent = _agent()
        skill.execute(goal="some goal")
        kwargs = skill._agent.run.call_args.kwargs
        assert kwargs.get("remember") is False

    def test_default_max_steps_is_6(self, skill):
        skill._agent = _agent()
        skill.execute(goal="goal")
        kwargs = skill._agent.run.call_args.kwargs
        assert kwargs.get("max_steps") == 6

    def test_custom_max_steps_forwarded(self, skill):
        skill._agent = _agent()
        skill.execute(goal="goal", max_steps=3)
        kwargs = skill._agent.run.call_args.kwargs
        assert kwargs.get("max_steps") == 3

    def test_max_steps_coerced_to_int(self, skill):
        skill._agent = _agent()
        skill.execute(goal="goal", max_steps="4")
        kwargs = skill._agent.run.call_args.kwargs
        assert kwargs.get("max_steps") == 4



class TestReturnValues:
    def test_answer_extracted(self):
        s = DelegateSkill()
        s.set_agent(_agent(answer="The capital is Paris."))
        out = s.execute(goal="What is the capital of France?")
        assert out["answer"] == "The capital is Paris."

    def test_session_id_extracted(self):
        s = DelegateSkill()
        s.set_agent(_agent(session_id=42))
        out = s.execute(goal="any")
        assert out["session_id"] == 42

    def test_step_count_extracted(self):
        s = DelegateSkill()
        s.set_agent(_agent(step_count=5))
        out = s.execute(goal="any")
        assert out["step_count"] == 5



class TestErrors:
    def test_empty_goal_returns_error(self, skill):
        out = skill.execute(goal="")
        assert "error" in out
        assert "goal" in out["error"].lower()

    def test_whitespace_goal_returns_error(self, skill):
        out = skill.execute(goal="   ")
        assert "error" in out

    def test_agent_exception_returns_error_dict(self):
        s = DelegateSkill()
        s.set_agent(_agent(raise_exc=True))
        out = s.execute(goal="do stuff")
        assert "error" in out
        assert "LLM unavailable" in out["error"]

    def test_error_does_not_propagate_as_exception(self):
        s = DelegateSkill()
        s.set_agent(_agent(raise_exc=True))
        # Must not raise
        out = s.execute(goal="anything")
        assert isinstance(out, dict)
