from __future__ import annotations

from dataclasses import dataclass


@dataclass(slots=True, frozen=True)
class ChunkingConfig:
    chunk_size_chars: int = 1500
    chunk_overlap_chars: int = 200

    def __post_init__(self) -> None:
        if self.chunk_size_chars <= 0:
            raise ValueError("chunk_size_chars must be > 0")
        if (
            self.chunk_overlap_chars < 0
            or self.chunk_overlap_chars >= self.chunk_size_chars
        ):
            raise ValueError("chunk_overlap_chars must be in [0, chunk_size_chars)")


PAGE_BREAK = "\f"

_PAGED_TYPES = {"pdf", "application/pdf"}
_LINED_TYPES = {"text", "txt", "text/plain", "markdown", "md", "text/markdown"}


@dataclass(slots=True, frozen=True)
class TextChunk:
    """A passage plus where it sits in the source document."""

    content: str
    page: int | None = None
    line_start: int | None = None
    line_end: int | None = None


def chunk_text(text: str, *, config: ChunkingConfig) -> list[str]:
    source = text or ""
    return [source[start:end] for start, end in _chunk_spans(source, config=config)]


def chunk_document(
    text: str, *, source_type: str, config: ChunkingConfig
) -> list[TextChunk]:
    """Chunk extracted text and record the page and lines of every passage.

    PDFs are chunked page by page, so a passage never spans two pages and its
    citation is exact. Lines are counted within the page for PDFs and within
    the file for plain text. Word files have neither once extracted, so their
    position is left out rather than guessed.
    """
    source = text or ""
    kind = (source_type or "").lower()
    if kind in _PAGED_TYPES:
        return [
            chunk
            for page, page_text in enumerate(source.split(PAGE_BREAK), start=1)
            # Pages are joined by "\n\f\n": drop the newline that follows a break.
            for chunk in _chunks_with_lines(
                page_text if page == 1 else page_text.removeprefix("\n"),
                config=config,
                page=page,
            )
        ]
    if kind in _LINED_TYPES:
        return _chunks_with_lines(source, config=config)
    return [TextChunk(content=content) for content in chunk_text(source, config=config)]


def _chunks_with_lines(
    source: str, *, config: ChunkingConfig, page: int | None = None
) -> list[TextChunk]:
    return [
        TextChunk(
            content=source[start:end],
            page=page,
            line_start=source.count("\n", 0, start) + 1,
            line_end=source.count("\n", 0, end) + 1,
        )
        for start, end in _chunk_spans(source, config=config)
    ]


def _chunk_spans(source: str, *, config: ChunkingConfig) -> list[tuple[int, int]]:
    """Trimmed ``(start, end)`` offsets of each chunk within ``source``."""
    normalized = source.strip()
    if not normalized:
        return []
    offset = len(source) - len(source.lstrip())

    size = config.chunk_size_chars
    overlap = config.chunk_overlap_chars
    spans: list[tuple[int, int]] = []
    start = 0
    n = len(normalized)
    while start < n:
        end = min(start + size, n)
        if end < n:
            window = normalized[start:end]
            split = _find_safe_break(window)
            if split > 0:
                end = start + split
        window = normalized[start:end]
        if window.strip():
            left = start + len(window) - len(window.lstrip())
            right = start + len(window.rstrip())
            spans.append((offset + left, offset + right))
        if end == n:
            break
        start = max(end - overlap, start + 1)
    return spans


def _find_safe_break(window: str) -> int:
    paragraph = window.rfind("\n\n")
    if paragraph > len(window) * 0.5:
        return paragraph + 2
    newline = window.rfind("\n")
    if newline > len(window) * 0.5:
        return newline + 1
    for marker in (". ", "? ", "! "):
        sentence = window.rfind(marker)
        if sentence > len(window) * 0.5:
            return sentence + len(marker)
    return 0


def estimate_token_count(text: str) -> int:
    if not text:
        return 0
    return max(1, (len(text) + 3) // 4)
