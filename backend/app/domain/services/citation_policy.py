from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, List, Optional

from app.domain.value_objects.document import Document


@dataclass(slots=True, frozen=True)
class Citation:
    """Where one retrieved passage came from.

    ``number`` matches the ``[n]`` marker the model writes in its answer.
    """

    source: str
    number: int = 0
    document_id: Optional[str] = None
    chunk_index: Optional[int] = None
    page_number: Optional[int] = None
    line_from: Optional[int] = None
    line_to: Optional[int] = None
    text: str = ""
    score: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @property
    def location(self) -> str:
        parts = [self.source]
        if self.page_number is not None:
            parts.append(f"page {self.page_number}")
        if self.line_from is not None:
            if self.line_to is None or self.line_to == self.line_from:
                parts.append(f"line {self.line_from}")
            else:
                parts.append(f"lines {self.line_from}-{self.line_to}")
        return ", ".join(parts)


def _as_int(value: Any) -> Optional[int]:
    # Pinecone returns every number as a float.
    return int(value) if value is not None else None


def citation_for(chunk: Document, number: int = 0) -> Citation:
    metadata = chunk.metadata or {}
    document_id = metadata.get("document_id")
    return Citation(
        source=metadata.get("file_name") or "Unknown",
        number=number,
        document_id=str(document_id) if document_id else None,
        chunk_index=_as_int(metadata.get("chunk_index")),
        page_number=_as_int(metadata.get("page_number")),
        line_from=_as_int(metadata.get("line_from")),
        line_to=_as_int(metadata.get("line_to")),
        text=chunk.text,
        score=chunk.score,
    )


def extract_citations_from_chunks(chunks: List[Document]) -> List[Citation]:
    """One citation per passage, numbered from 1 in the order given."""
    return [citation_for(chunk, number) for number, chunk in enumerate(chunks, 1)]
