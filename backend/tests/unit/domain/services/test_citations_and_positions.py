"""Citations must point at the right file, page, and lines."""

from __future__ import annotations

from uuid import uuid4

import pytest

from app.domain.services.chunking_policy import ChunkingConfig, chunk_document
from app.domain.services.citation_policy import extract_citations_from_chunks
from app.domain.services.passage import passage_metadata, vector_id
from app.domain.services.result_fusion import apply_reciprocal_rank_fusion
from app.domain.value_objects.document import Document

pytestmark = pytest.mark.unit


def _passage(document_id, file_name: str, page: float, source="vector", **scores):
    return Document(
        id=vector_id(document_id, 0),
        text=f"text of {file_name}",
        score=0.5,
        source=source,
        metadata=passage_metadata(
            document_id=document_id,
            file_name=file_name,
            chunk_index=0,
            page_number=page,
        ),
        **scores,
    )


def test_same_page_of_two_files_gives_two_citations() -> None:
    first, second = uuid4(), uuid4()
    citations = extract_citations_from_chunks(
        [_passage(first, "Policy.pdf", 4.0), _passage(second, "Guide.pdf", 4.0)]
    )
    assert [(c.number, c.source, c.document_id) for c in citations] == [
        (1, "Policy.pdf", str(first)),
        (2, "Guide.pdf", str(second)),
    ]
    assert citations[0].page_number == 4
    assert isinstance(citations[0].page_number, int)
    assert citations[0].location == "Policy.pdf, page 4"


def test_pdf_passages_stay_on_their_page() -> None:
    # Short pages used to be merged into one passage cited as page 1.
    pages = ["a1\na2", "", "c1\nc2\nc3 target"]
    chunks = chunk_document(
        "\n\f\n".join(pages), source_type="pdf", config=ChunkingConfig()
    )
    assert [(c.content, c.page, c.line_start, c.line_end) for c in chunks] == [
        ("a1\na2", 1, 1, 2),
        ("c1\nc2\nc3 target", 3, 1, 3),
    ]


def test_long_pdf_page_keeps_line_numbers() -> None:
    page = "\n".join(f"line {n}" for n in range(1, 21))
    chunks = chunk_document(
        page,
        source_type="pdf",
        config=ChunkingConfig(chunk_size_chars=40, chunk_overlap_chars=0),
    )
    for chunk in chunks:
        assert chunk.content.startswith(f"line {chunk.line_start}")
        assert chunk.content.endswith(f"line {chunk.line_end}")


def test_text_lines_skip_leading_blank_lines() -> None:
    (chunk,) = chunk_document(
        "\n\nthird\nfourth\n", source_type="markdown", config=ChunkingConfig()
    )
    assert (chunk.line_start, chunk.line_end, chunk.page) == (3, 4, None)


def test_word_positions_are_left_out() -> None:
    (chunk,) = chunk_document("text", source_type="docx", config=ChunkingConfig())
    assert (chunk.page, chunk.line_start) == (None, None)


def test_fusion_merges_one_passage_found_both_ways() -> None:
    document_id = uuid4()
    found = apply_reciprocal_rank_fusion(
        [_passage(document_id, "Old title.pdf", 2, vector_score=0.9)],
        [_passage(document_id, "New title.pdf", 2, source="key", key_score=0.4)],
    )
    assert len(found) == 1
    assert found[0].retrieval_sources == ["key", "vector"]
    assert (found[0].vector_score, found[0].key_score) == (0.9, 0.4)
    assert found[0].metadata["file_name"] == "New title.pdf"
