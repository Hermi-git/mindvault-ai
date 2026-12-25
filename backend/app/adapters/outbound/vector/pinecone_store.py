from __future__ import annotations

import asyncio
import logging
from typing import Any
from uuid import UUID

from pinecone import Pinecone

from app.domain.ports.outbound.vector_store import VectorStore
from app.domain.services.passage import vector_id_prefix

logger = logging.getLogger(__name__)


class PineconeVectorStore(VectorStore):
    def __init__(self, api_key: str, index_name: str) -> None:
        logger.info("Initializing Pinecone vector store with index: %s", index_name)
        self._pc = Pinecone(api_key=api_key)
        self._index = self._pc.Index(index_name)
        self._index_name = index_name
        logger.info("Pinecone vector store initialized")

    async def upsert(
        self, *, vectors: list[dict[str, Any]], namespace: str | None = None
    ) -> None:
        if not vectors:
            logger.debug("No vectors to upsert")
            return

        try:
            await asyncio.to_thread(
                self._index.upsert, vectors=vectors, namespace=namespace
            )
            logger.debug("Upserted %d vectors to Pinecone", len(vectors))
        except Exception:
            logger.exception("Failed to upsert vectors to Pinecone")
            raise

    async def query_by_similarity(
        self,
        *,
        query_vector: list[float],
        org_id: str,
        top_k: int = 5,
        limit: int = 50,
        alpha: float = 0.5,
        user_reranker: bool = True,
        namespace: str | None = None,
        document_ids: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        if not query_vector or not len(query_vector):
            logger.warning("Empty query vector provided")
            return []

        where: dict[str, Any] = {"org_id": {"$eq": str(org_id)}}
        if document_ids:
            where["document_id"] = {"$in": document_ids}

        try:
            response = await asyncio.to_thread(
                self._index.query,
                vector=query_vector,
                top_k=top_k,
                namespace=namespace,
                filter=where,
                include_metadata=True,
            )

            results = []
            for match in response.matches:
                results.append(
                    {
                        "id": match.id,
                        "score": match.score,
                        "metadata": match.metadata or {},
                    }
                )

            logger.debug(
                "Query returned %d matches for org_id=%s", len(results), org_id
            )
            return results
        except Exception:
            logger.exception("Failed to query vector store")
            raise

    async def delete_by_document_id(
        self, *, document_id: UUID | str, org_id: UUID | str
    ) -> None:
        # Vectors live in the organisation's namespace, with ids that start with
        # the document id (see ``vector_id``).
        try:
            deleted = await asyncio.to_thread(
                self._delete_by_prefix, vector_id_prefix(document_id), str(org_id)
            )
            logger.info(
                "Deleted %d vectors for document_id=%s, org_id=%s",
                deleted,
                document_id,
                org_id,
            )
        except Exception:
            logger.exception("Failed to delete vectors for document_id=%s", document_id)
            raise

    def _delete_by_prefix(self, prefix: str, namespace: str) -> int:
        deleted = 0
        for ids in self._index.list(prefix=prefix, namespace=namespace):
            if ids:
                self._index.delete(ids=ids, namespace=namespace)
                deleted += len(ids)
        return deleted
