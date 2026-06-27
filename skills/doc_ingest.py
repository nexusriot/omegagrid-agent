from __future__ import annotations

from typing import Any, Dict, List

from skills.base import BaseSkill


class DocumentIngestSkill(BaseSkill):
    name = "doc_ingest"
    description = (
        "Chunk a text document and store each chunk in vector memory for semantic search. "
        "Use to load notes, documentation, or any knowledge base into memory. "
        "Returns how many chunks were added vs. skipped as duplicates."
    )
    parameters = {
        "text": {
            "type": "string",
            "description": "The full document text to ingest",
            "required": True,
        },
        "source": {
            "type": "string",
            "description": "Label or filename identifying the document (default 'document')",
            "required": False,
        },
        "chunk_size": {
            "type": "integer",
            "description": "Max characters per chunk (default 500)",
            "required": False,
        },
    }

    def __init__(self, vector_store):
        self._vector = vector_store

    def execute(self, text: str, source: str = "document", chunk_size: int = 500, **kwargs) -> Dict[str, Any]:
        text = (text or "").strip()
        if not text:
            return {"error": "No text provided"}

        chunk_size = max(100, int(chunk_size))
        chunks = _split_text(text, chunk_size)
        if not chunks:
            return {"error": "No chunks produced", "text_len": len(text)}

        added = skipped = errors = 0
        for i, chunk in enumerate(chunks):
            try:
                r = self._vector.add_text(chunk, meta={
                    "source": source,
                    "chunk_index": i,
                    "total_chunks": len(chunks),
                    "type": "document",
                })
                if r.get("skipped"):
                    skipped += 1
                else:
                    added += 1
            except Exception:
                errors += 1

        return {
            "source": source,
            "total_chunks": len(chunks),
            "added": added,
            "skipped_duplicates": skipped,
            "errors": errors,
        }


def _split_text(text: str, chunk_size: int) -> List[str]:
    """Split on paragraph boundaries first; hard-cut any paragraph that still exceeds chunk_size."""
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    chunks: List[str] = []
    for para in paragraphs:
        if len(para) <= chunk_size:
            chunks.append(para)
        else:
            for i in range(0, len(para), chunk_size):
                piece = para[i: i + chunk_size].strip()
                if piece:
                    chunks.append(piece)
    return chunks
