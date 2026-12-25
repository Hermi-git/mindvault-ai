"""Pinecone deletes must target the namespace that uploads write to."""

from __future__ import annotations

from uuid import uuid4

import pytest

from app.adapters.outbound.vector.pinecone_store import PineconeVectorStore


class FakeIndex:
    def __init__(self, pages: list[list[str]]) -> None:
        self.pages = pages
        self.listed: list[dict] = []
        self.deleted: list[dict] = []

    def list(self, **kwargs):
        self.listed.append(kwargs)
        yield from self.pages

    def delete(self, **kwargs) -> None:
        self.deleted.append(kwargs)


@pytest.mark.unit
@pytest.mark.asyncio
async def test_delete_uses_document_prefix_and_org_namespace() -> None:
    document_id, org_id = uuid4(), uuid4()
    store = PineconeVectorStore.__new__(PineconeVectorStore)
    store._index = FakeIndex([["a", "b"], ["c"]])
    await store.delete_by_document_id(document_id=document_id, org_id=org_id)
    assert store._index.listed == [
        {"prefix": f"doc_{document_id}_", "namespace": str(org_id)}
    ]
    assert store._index.deleted == [
        {"ids": ["a", "b"], "namespace": str(org_id)},
        {"ids": ["c"], "namespace": str(org_id)},
    ]


@pytest.mark.unit
@pytest.mark.asyncio
async def test_query_can_be_limited_to_chosen_documents() -> None:
    asked: dict = {}

    class Index:
        def query(self, **kwargs):
            asked.update(kwargs)
            return type("Response", (), {"matches": []})()

    store = PineconeVectorStore.__new__(PineconeVectorStore)
    store._index = Index()
    await store.query_by_similarity(
        query_vector=[0.1], org_id="org", namespace="org", document_ids=["a", "b"]
    )
    assert asked["filter"] == {
        "org_id": {"$eq": "org"},
        "document_id": {"$in": ["a", "b"]},
    }
