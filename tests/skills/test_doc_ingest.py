"""Tests for DocumentIngestSkill.

The vector store is mocked so these tests run without ChromaDB.
"""
from unittest.mock import MagicMock, call

import pytest

from skills.doc_ingest import DocumentIngestSkill, _split_text



def _vector(*, skipped=False, error=False):
    """Return a mock vector store whose add_text behaves as requested."""
    vs = MagicMock()
    if error:
        vs.add_text.side_effect = RuntimeError("db error")
    else:
        vs.add_text.return_value = {"skipped": skipped, "memory_id": "abc"}
    return vs


@pytest.fixture
def skill():
    return DocumentIngestSkill(vector_store=_vector())



class TestSplitText:
    def test_short_text_stays_one_chunk(self):
        chunks = _split_text("Hello world.", chunk_size=500)
        assert chunks == ["Hello world."]

    def test_paragraphs_become_separate_chunks(self):
        text = "First paragraph.\n\nSecond paragraph.\n\nThird."
        chunks = _split_text(text, chunk_size=500)
        assert len(chunks) == 3
        assert chunks[0] == "First paragraph."
        assert chunks[2] == "Third."

    def test_long_paragraph_hard_cut(self):
        para = "x" * 1200
        chunks = _split_text(para, chunk_size=500)
        assert len(chunks) == 3
        assert all(len(c) <= 500 for c in chunks)

    def test_empty_text_returns_empty_list(self):
        assert _split_text("", chunk_size=500) == []

    def test_blank_paragraphs_skipped(self):
        text = "A\n\n\n\nB"
        chunks = _split_text(text, chunk_size=500)
        assert chunks == ["A", "B"]

    def test_mixed_short_and_long_paragraphs(self):
        short = "Short para."
        long = "y" * 600
        text = f"{short}\n\n{long}"
        chunks = _split_text(text, chunk_size=500)
        assert chunks[0] == short
        # long para gets split into two pieces
        assert len(chunks) == 3
        assert all(len(c) <= 500 for c in chunks)



class TestBasicIngest:
    def test_empty_text_returns_error(self, skill):
        out = skill.execute(text="")
        assert "error" in out

    def test_whitespace_only_returns_error(self, skill):
        out = skill.execute(text="   \n  ")
        assert "error" in out

    def test_single_chunk_adds_once(self):
        vs = _vector()
        skill = DocumentIngestSkill(vector_store=vs)
        out = skill.execute(text="Short note.", source="test")
        assert out["added"] == 1
        assert out["total_chunks"] == 1
        assert out["skipped_duplicates"] == 0
        assert out["errors"] == 0
        vs.add_text.assert_called_once()

    def test_source_label_in_metadata(self):
        vs = _vector()
        skill = DocumentIngestSkill(vector_store=vs)
        skill.execute(text="Some text.", source="my-doc")
        _, kwargs = vs.add_text.call_args
        # add_text("text", meta={...})
        meta = vs.add_text.call_args[1].get("meta") or vs.add_text.call_args[0][1]
        assert meta["source"] == "my-doc"

    def test_chunk_index_in_metadata(self):
        vs = _vector()
        skill = DocumentIngestSkill(vector_store=vs)
        text = "Para one.\n\nPara two.\n\nPara three."
        skill.execute(text=text, source="x")
        calls = vs.add_text.call_args_list
        assert len(calls) == 3
        for i, c in enumerate(calls):
            meta = c[1].get("meta") or c[0][1]
            assert meta["chunk_index"] == i
            assert meta["type"] == "document"

    def test_multi_paragraph_adds_each(self):
        vs = _vector()
        skill = DocumentIngestSkill(vector_store=vs)
        text = "Alpha.\n\nBeta.\n\nGamma."
        out = skill.execute(text=text, source="book")
        assert out["total_chunks"] == 3
        assert out["added"] == 3
        assert vs.add_text.call_count == 3


class TestDuplicateHandling:
    def test_skipped_counted_separately(self):
        vs = _vector(skipped=True)
        skill = DocumentIngestSkill(vector_store=vs)
        out = skill.execute(text="A.\n\nB.\n\nC.")
        assert out["added"] == 0
        assert out["skipped_duplicates"] == 3
        assert out["errors"] == 0

    def test_mixed_added_and_skipped(self):
        vs = MagicMock()
        vs.add_text.side_effect = [
            {"skipped": False, "memory_id": "1"},
            {"skipped": True, "memory_id": "2"},
            {"skipped": False, "memory_id": "3"},
        ]
        skill = DocumentIngestSkill(vector_store=vs)
        out = skill.execute(text="A.\n\nB.\n\nC.")
        assert out["added"] == 2
        assert out["skipped_duplicates"] == 1


class TestErrorHandling:
    def test_vector_store_error_counted(self):
        vs = _vector(error=True)
        skill = DocumentIngestSkill(vector_store=vs)
        out = skill.execute(text="A.\n\nB.")
        assert out["errors"] == 2
        assert out["added"] == 0

    def test_chunk_size_clamped_to_100(self):
        vs = _vector()
        skill = DocumentIngestSkill(vector_store=vs)
        # chunk_size below min; "x"*50 < 100, so it stays one chunk
        out = skill.execute(text="Hello.", chunk_size=5)
        assert out["total_chunks"] == 1
