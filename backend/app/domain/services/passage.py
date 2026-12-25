from __future__ import annotations

from typing import Any
from uuid import UUID


def vector_id(document_id: UUID | str, chunk_index: int) -> str:
    """Id shared by a passage's vector and its keyword hit, so both can be merged."""
    return f"{vector_id_prefix(document_id)}{chunk_index}"


def vector_id_prefix(document_id: UUID | str) -> str:
    return f"doc_{document_id}_"


def passage_metadata(
    *,
    document_id: UUID | str,
    file_name: str,
    chunk_index: int,
    page_number: int | None = None,
    line_from: int | None = None,
    line_to: int | None = None,
) -> dict[str, Any]:
    """Citation details for a passage. Unknown values are left out because
    Pinecone rejects nulls in metadata."""
    details = {
        "document_id": str(document_id),
        "file_name": file_name,
        "chunk_index": chunk_index,
        "page_number": page_number,
        "line_from": line_from,
        "line_to": line_to,
    }
    return {key: value for key, value in details.items() if value is not None}
