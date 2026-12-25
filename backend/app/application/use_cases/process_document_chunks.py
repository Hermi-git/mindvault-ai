from __future__ import annotations

import asyncio
import hashlib
import logging
from uuid import UUID, uuid4

from app.domain.entities.document import DocumentStatus
from app.domain.entities.document_chunk import DocumentChunk
from app.domain.ports.inbound.ingestion_use_case import ProcessDocumentChunksUseCase
from app.domain.ports.outbound.chunk_repository import SyncChunkRepository
from app.domain.ports.outbound.document_loader import DocumentLoaderRegistry
from app.domain.ports.outbound.document_repository import SyncDocumentRepository
from app.domain.ports.outbound.embedding_provider import SyncEmbeddingProvider
from app.domain.ports.outbound.object_storage import ObjectStorage
from app.domain.ports.outbound.vector_store import VectorStore
from app.domain.services.passage import passage_metadata, vector_id
from app.domain.services.chunking_policy import (
    ChunkingConfig,
    chunk_document,
    estimate_token_count,
)

logger = logging.getLogger(__name__)


class ProcessDocumentChunksService(ProcessDocumentChunksUseCase):
    def __init__(
        self,
        *,
        document_repository: SyncDocumentRepository,
        chunk_repository: SyncChunkRepository,
        object_storage: ObjectStorage,
        loader_registry: DocumentLoaderRegistry,
        chunking_config: ChunkingConfig,
        embedding_provider: SyncEmbeddingProvider,
        vector_store: VectorStore,
    ) -> None:
        self._documents = document_repository
        self._chunks = chunk_repository
        self._storage = object_storage
        self._loaders = loader_registry
        self._chunking = chunking_config
        self._embedder = embedding_provider
        self._vector_store = vector_store

    def execute(self, *, document_id: UUID) -> int:
        document = self._documents.get_by_id(document_id=document_id)
        if document is None:
            logger.warning("Document %s vanished before processing", document_id)
            return 0

        if document.status == DocumentStatus.READY:
            logger.info("Document %s already READY; skipping reprocess", document_id)
            return document.chunk_count

        self._documents.update_status(
            document_id=document_id,
            status=DocumentStatus.PROCESSING.value,
            error_message=None,
        )

        try:
            raw = self._storage.get_object(key=document.storage_url)
            text = self._loaders.load_text(data=raw, source_type=document.source_type)
            pieces = chunk_document(
                text, source_type=document.source_type, config=self._chunking
            )
            if not pieces:
                self._documents.update_status(
                    document_id=document_id,
                    status=DocumentStatus.READY.value,
                    chunk_count=0,
                    token_count=0,
                    error_message=None,
                )
                logger.info(
                    "Document %s produced 0 chunks (empty after normalization)",
                    document_id,
                )
                return 0

            self._chunks.delete_by_document(document_id=document_id)
            if document.chunk_count:
                # Reprocessing: the new run may produce fewer passages.
                asyncio.run(
                    self._vector_store.delete_by_document_id(
                        document_id=str(document.id), org_id=str(document.org_id)
                    )
                )
            chunks = [
                DocumentChunk(
                    id=uuid4(),
                    org_id=document.org_id,
                    document_id=document.id,
                    chunk_index=i,
                    content=piece.content,
                    content_hash=hashlib.sha256(
                        piece.content.encode("utf-8")
                    ).hexdigest(),
                    embedding_id=vector_id(document.id, i),
                    metadata={"source_type": document.source_type},
                    citation_page_start=piece.page,
                    citation_page_end=piece.page,
                    citation_line_start=piece.line_start,
                    citation_line_end=piece.line_end,
                )
                for i, piece in enumerate(pieces)
            ]
            self._chunks.add_many(chunks)

            chunk_texts = [c.content for c in chunks]
            embeddings = self._embedder.embed_texts(chunk_texts)

            vectors = [
                {
                    "id": vector_id(document.id, c.chunk_index),
                    "values": emb,
                    "metadata": {
                        "org_id": str(document.org_id),
                        "text": c.content,
                        **passage_metadata(
                            document_id=document.id,
                            file_name=document.title,
                            chunk_index=c.chunk_index,
                            page_number=c.citation_page_start,
                            line_from=c.citation_line_start,
                            line_to=c.citation_line_end,
                        ),
                    },
                }
                for c, emb in zip(chunks, embeddings)
            ]

            asyncio.run(
                self._vector_store.upsert(
                    vectors=vectors,
                    namespace=str(document.org_id),
                )
            )

            token_count = sum(estimate_token_count(p.content) for p in pieces)
            self._documents.update_status(
                document_id=document_id,
                status=DocumentStatus.READY.value,
                chunk_count=len(chunks),
                token_count=token_count,
                error_message=None,
            )
            logger.info(
                "Document %s processed: %d chunks, ~%d tokens",
                document_id,
                len(chunks),
                token_count,
            )
            return len(chunks)
        except Exception as exc:
            logger.exception("Failed to process document %s", document_id)
            self._documents.update_status(
                document_id=document_id,
                status=DocumentStatus.FAILED.value,
                error_message=str(exc)[:2000],
            )
            raise
