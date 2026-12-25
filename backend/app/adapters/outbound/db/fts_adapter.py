from __future__ import annotations

from uuid import UUID

from sqlalchemy import func, select

from app.adapters.outbound.db.sqlalchemy_models import DocumentChunkORM, DocumentORM
from app.domain.ports.outbound.full_text_search import FullTextSearch
from app.domain.services.passage import passage_metadata, vector_id
from app.domain.value_objects.document import Document


class FTSAdapter(FullTextSearch):
    def __init__(self, *, session_factory) -> None:
        self._session_factory = session_factory

    async def search(
        self,
        *,
        query: str,
        org_id: str,
        top_k: int = 5,
        document_ids: list[str] | None = None,
    ) -> list[Document]:
        ts_query = func.plainto_tsquery("english", query)
        # Flag 32 maps the rank into 0..1.
        score = func.ts_rank_cd(DocumentChunkORM.search_vector, ts_query, 32)
        stmt = (
            select(DocumentChunkORM, DocumentORM.title, score.label("score"))
            .join(DocumentORM, DocumentORM.id == DocumentChunkORM.document_id)
            .where(
                DocumentChunkORM.org_id == UUID(str(org_id)),
                DocumentChunkORM.search_vector.op("@@")(ts_query),
            )
            .order_by(score.desc())
            .limit(top_k)
        )
        if document_ids:
            stmt = stmt.where(
                DocumentChunkORM.document_id.in_([UUID(i) for i in document_ids])
            )
        async with self._session_factory() as session:
            rows = (await session.execute(stmt)).all()

        return [
            self._to_document(chunk, title, float(rank or 0.0))
            for chunk, title, rank in rows
            if (chunk.content or "").strip()
        ]

    @staticmethod
    def _to_document(chunk: DocumentChunkORM, title: str, score: float) -> Document:
        score = min(max(score, 0.0), 1.0)
        return Document(
            id=vector_id(chunk.document_id, chunk.chunk_index),
            text=chunk.content.strip(),
            score=score,
            source="key",
            metadata=passage_metadata(
                document_id=chunk.document_id,
                file_name=title,
                chunk_index=chunk.chunk_index,
                page_number=chunk.citation_page_start,
                line_from=chunk.citation_line_start,
                line_to=chunk.citation_line_end,
            ),
            key_score=score,
            retrieval_sources=["key"],
        )
