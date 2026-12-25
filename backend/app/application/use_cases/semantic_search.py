from __future__ import annotations

from typing import Any

from app.application.services.hybrid_search_service import HybridSearchService
from app.domain.ports.outbound.reranker import Reranker
from app.domain.services.citation_policy import extract_citations_from_chunks
from app.domain.value_objects.document import Document


class SemanticSearchService:
    def __init__(
        self,
        *,
        hybrid_search: HybridSearchService,
        reranker: Reranker,
        candidate_pool: int = 20,
    ) -> None:
        self._hybrid_search = hybrid_search
        self._reranker = reranker
        self._candidate_pool = candidate_pool

    async def execute(
        self,
        *,
        org_id: str,
        query: str,
        top_k: int = 5,
    ) -> dict[str, Any]:
        if not query or not query.strip():
            raise ValueError("query must be a non-empty string")

        # Pull a wider pool than requested so the reranker can reorder before
        # we trim to the caller's top_k.
        pool = max(self._candidate_pool, top_k)
        results = await self._hybrid_search.search(
            user_query=query,
            org_id=org_id,
            top_k=pool,
        )
        if not results:
            return {"items": [], "citations": [], "total": 0}

        reranked = await self._reranker.rerank(
            query=query,
            documents=results,
            top_k=top_k,
        )

        citation_dicts = [c.to_dict() for c in extract_citations_from_chunks(reranked)]
        items = [
            self._to_item(doc, citation)
            for doc, citation in zip(reranked, citation_dicts)
        ]
        return {"items": items, "citations": citation_dicts, "total": len(items)}

    def _to_item(self, doc: Document, citation: dict[str, Any]) -> dict[str, Any]:
        metadata = doc.metadata or {}
        return {
            "id": doc.id,
            "text": doc.text,
            "score": doc.score,
            "source": doc.source,
            "metadata": metadata,
            "vector_score": doc.vector_score,
            "key_score": doc.key_score,
            "rerank_score": doc.rerank_score,
            "retrieval_sources": doc.retrieval_sources,
            "citation": citation,
        }
