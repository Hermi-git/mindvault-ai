from __future__ import annotations
from abc import ABC, abstractmethod
from uuid import UUID

from app.domain.entities.document_chunk import DocumentChunk
from app.domain.services.topic_map import MapDocument


class ChunkRepository(ABC):
    @abstractmethod
    async def add_many(self, chunks: list[DocumentChunk]) -> None: ...

    @abstractmethod
    async def list_by_document(self, *, document_id: UUID) -> list[DocumentChunk]: ...

    @abstractmethod
    async def delete_by_document(self, *, document_id: UUID) -> None: ...

    @abstractmethod
    async def count_by_org(self, org_id: str) -> int: ...

    @abstractmethod
    async def list_texts_by_org(
        self, *, org_id: UUID, max_documents: int, max_characters: int
    ) -> list[MapDocument]: ...


class SyncChunkRepository(ABC):
    @abstractmethod
    def add_many(self, chunks: list[DocumentChunk]) -> None: ...

    @abstractmethod
    def delete_by_document(self, *, document_id: UUID) -> None: ...
