from __future__ import annotations

import pytest

from app.domain.services.topic_map import MapDocument, build_topic_map


def _document(id: str, text: str) -> MapDocument:
    return MapDocument(id=id, title=id, source_type="text", chunk_count=1, text=text)


@pytest.mark.unit
def test_documents_about_the_same_thing_are_linked() -> None:
    result = build_topic_map(
        [
            _document(
                "leave", "Parental leave is paid. Parental leave lasts 16 weeks."
            ),
            _document("benefits", "Benefits include parental leave and a pension."),
            _document("servers", "Restart the database server, then check the logs."),
        ]
    )
    assert [(link["source"], link["target"]) for link in result["links"]] == [
        ("leave", "benefits")
    ]
    assert "leave" in " ".join(result["links"][0]["topics"])
    assert result["documents"][0]["topics"][0] == "parental leave"


@pytest.mark.unit
def test_empty_and_wordless_documents_are_harmless() -> None:
    assert build_topic_map([]) == {"documents": [], "links": []}
    result = build_topic_map([_document("a", "12 34"), _document("b", "")])
    assert result["links"] == []
    assert [d["topics"] for d in result["documents"]] == [[], []]
