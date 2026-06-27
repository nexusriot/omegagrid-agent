"""Tests for the vector memory save behaviour in AgentService.run() / run_stream().

Both entry points should call vector_store.add_text() with a Q&A summary
when remember=True, and must NOT call it when remember=False.

The LLM client is mocked to immediately return a final answer so we don't
need a running model.
"""
import json
from unittest.mock import MagicMock, call

import pytest

from core.agent import AgentService



def _history_store(session_id: int = 1):
    hs = MagicMock()
    hs.create_session.return_value = session_id
    hs.load_tail.return_value = []
    return hs


def _vector_store(search_hits=None):
    vs = MagicMock()
    vs.search_with_timings.return_value = (search_hits or [], {})
    vs.add_text.return_value = {"memory_id": "abc", "skipped": False}
    return vs


def _chat_client(answer: str = "Here is the answer."):
    cc = MagicMock()
    payload = json.dumps({"type": "final", "answer": answer})
    cc.complete_json.return_value = (payload, 0.1)
    cc.model = "mock-model"
    return cc


def _agent(vs=None, hs=None, cc=None):
    vs = vs or _vector_store()
    hs = hs or _history_store()
    cc = cc or _chat_client()
    return AgentService(
        history_store=hs,
        vector_store=vs,
        chat_client=cc,
        tool_registry=MagicMock(),
        skill_registry=None,
    ), vs, hs



class TestRunMemorySave:
    def test_remember_true_calls_vector_add(self):
        agent, vs, _ = _agent()
        agent.run(query="What is 2+2?", remember=True)
        vs.add_text.assert_called_once()

    def test_remember_false_skips_vector_add(self):
        agent, vs, _ = _agent()
        agent.run(query="What is 2+2?", remember=False)
        vs.add_text.assert_not_called()

    def test_saved_text_contains_query_and_answer(self):
        agent, vs, _ = _agent(cc=_chat_client(answer="The answer is four."))
        agent.run(query="What is 2+2?", remember=True)
        saved_text: str = vs.add_text.call_args[0][0]
        assert "What is 2+2?" in saved_text
        assert "The answer is four." in saved_text

    def test_saved_metadata_has_session_id(self):
        agent, vs, hs = _agent(hs=_history_store(session_id=77))
        agent.run(query="hello", session_id=77, remember=True)
        meta = vs.add_text.call_args[1].get("meta") or vs.add_text.call_args[0][1]
        assert meta.get("session_id") == 77

    def test_saved_metadata_type_is_qa_summary(self):
        agent, vs, _ = _agent()
        agent.run(query="hello", remember=True)
        meta = vs.add_text.call_args[1].get("meta") or vs.add_text.call_args[0][1]
        assert meta.get("type") == "qa_summary"

    def test_vector_add_error_does_not_propagate(self):
        vs = _vector_store()
        vs.add_text.side_effect = RuntimeError("chromadb crashed")
        agent, _, _ = _agent(vs=vs)
        # Should complete without raising
        result = agent.run(query="hi", remember=True)
        assert result["answer"]

    def test_empty_answer_skips_vector_add(self):
        cc = MagicMock()
        cc.complete_json.return_value = (json.dumps({"type": "final", "answer": ""}), 0.1)
        cc.model = "mock"
        agent, vs, _ = _agent(cc=cc)
        agent.run(query="hi", remember=True)
        vs.add_text.assert_not_called()



class TestRunStreamMemorySave:
    def _collect(self, agent, **kwargs):
        return list(agent.run_stream(**kwargs))

    def test_remember_true_calls_vector_add(self):
        agent, vs, _ = _agent()
        self._collect(agent, query="Test?", remember=True)
        vs.add_text.assert_called_once()

    def test_remember_false_skips_vector_add(self):
        agent, vs, _ = _agent()
        self._collect(agent, query="Test?", remember=False)
        vs.add_text.assert_not_called()

    def test_final_event_emitted_after_save(self):
        agent, vs, _ = _agent()
        events = self._collect(agent, query="hi", remember=True)
        final = [e for e in events if e.get("event") == "final"]
        assert len(final) == 1
        assert final[0]["answer"]

    def test_saved_text_contains_answer(self):
        agent, vs, _ = _agent(cc=_chat_client(answer="Streaming answer."))
        self._collect(agent, query="stream?", remember=True)
        saved_text: str = vs.add_text.call_args[0][0]
        assert "Streaming answer." in saved_text
