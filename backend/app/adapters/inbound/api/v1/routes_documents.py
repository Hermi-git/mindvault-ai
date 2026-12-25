from __future__ import annotations

import asyncio
import logging
import mimetypes
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)

from app.application.dto.document_schemas import (
    DocumentChunkResponse,
    DocumentChunksResponse,
    DocumentListResponse,
    DocumentResponse,
    TopicMapResponse,
)
from app.domain.entities.document import Document
from app.domain.exceptions import (
    DocumentEmptyError,
    DocumentTooLargeError,
    UnsupportedSourceTypeError,
)
from app.domain.ports.inbound.ingestion_use_case import IngestDocumentCommand
from app.domain.services.chunking_policy import estimate_token_count
from app.domain.services.topic_map import build_topic_map
from app.infrastructure.config import settings
from app.infrastructure.di.providers import (
    get_chunk_repository,
    get_document_repository,
    get_ingest_document_service,
    get_object_storage,
    get_usage_service,
    get_vector_store,
)
from app.infrastructure.security.auth import get_current_claims
from app.infrastructure.security.permissions import requires_role
from app.infrastructure.security.rate_limit import rate_limit

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/documents", tags=["documents"])


def _to_response(document: Document) -> DocumentResponse:
    return DocumentResponse(
        id=str(document.id),
        org_id=str(document.org_id),
        title=document.title,
        source_type=document.source_type,
        status=document.status.value,
        chunk_count=document.chunk_count,
        token_count=document.token_count,
        checksum=document.checksum,
        error_message=document.error_message,
        created_at=document.created_at,
        updated_at=document.updated_at,
    )


_DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

_CONTENT_TYPE_MAP = {
    "application/pdf": "pdf",
    _DOCX_MIME: "docx",
    "text/markdown": "markdown",
    "text/x-markdown": "markdown",
}
_EXTENSION_MAP = {
    ".pdf": "pdf",
    ".docx": "docx",
    ".md": "markdown",
    ".markdown": "markdown",
    ".txt": "text",
    ".text": "text",
    ".log": "text",
}


def _infer_from_content_type(content_type: str | None) -> str | None:
    if not content_type:
        return None
    ct = content_type.lower()
    mapped = _CONTENT_TYPE_MAP.get(ct)
    if mapped:
        return mapped
    if ct.startswith("text/"):
        return "text"
    return None


def _infer_from_filename(filename: str | None) -> str | None:
    if not filename:
        return None
    guessed, _ = mimetypes.guess_type(filename)
    if guessed:
        mapped = _CONTENT_TYPE_MAP.get(guessed)
        if mapped:
            return mapped
        if guessed.startswith("text/"):
            return "text"
    lower = filename.lower()
    for ext, source in _EXTENSION_MAP.items():
        if lower.endswith(ext):
            return source
    return None


def _infer_source_type(filename: str | None, content_type: str | None) -> str:
    return (
        _infer_from_content_type(content_type)
        or _infer_from_filename(filename)
        or "text"
    )


@router.post(
    "",
    response_model=DocumentResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Upload a document for asynchronous chunking",
    dependencies=[
        Depends(
            rate_limit(
                scope="upload",
                limit=settings.upload_rate_limit_per_min,
                window=settings.rate_limit_window_seconds,
            )
        )
    ],
)
async def upload_document(
    file: UploadFile = File(..., description="The document file to ingest"),
    title: str | None = Form(
        default=None, description="Optional title (defaults to filename)"
    ),
    source_type: str | None = Form(
        default=None,
        description="Override detected source type (e.g. text, markdown)",
    ),
    claims: dict = Depends(get_current_claims),
):
    org_id_str = claims.get("org_id")
    user_id_str = claims.get("sub")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )

    raw = await file.read()

    inferred_type = (
        source_type or _infer_source_type(file.filename, file.content_type)
    ).lower()
    final_title = (title or file.filename or "document").strip()

    command = IngestDocumentCommand(
        org_id=UUID(org_id_str),
        uploaded_by_user_id=UUID(user_id_str) if user_id_str else None,
        title=final_title,
        source_type=inferred_type,
        content_type=file.content_type,
        data=raw,
    )

    service = get_ingest_document_service()
    try:
        document = await service.execute(command)
    except DocumentEmptyError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except DocumentTooLargeError as exc:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=str(exc)
        ) from exc
    except UnsupportedSourceTypeError as exc:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail=str(exc)
        ) from exc

    try:
        await get_usage_service().record(
            org_id=UUID(org_id_str),
            event_type="upload",
            document_count=1,
            user_id=UUID(user_id_str) if user_id_str else None,
        )
    except Exception:
        logger.exception("Failed to record upload usage for org %s", org_id_str)

    return _to_response(document)


@router.get(
    "", response_model=DocumentListResponse, summary="List documents in active org"
)
async def list_documents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(
        default=None,
        alias="status",
        pattern="^(pending|processing|ready|failed)$",
    ),
    title: str | None = Query(default=None, max_length=255),
    claims: dict = Depends(get_current_claims),
):
    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    repo = get_document_repository()
    items, total = await repo.list_by_org_id(
        org_id=UUID(org_id_str),
        page=page,
        page_size=page_size,
        status=status_filter,
        title=title.strip() if title else None,
    )
    return DocumentListResponse(
        items=[_to_response(d) for d in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/map",
    response_model=TopicMapResponse,
    summary="How the documents of the active org relate, by shared topics",
)
async def get_topic_map(claims: dict = Depends(get_current_claims)):
    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    documents = await get_chunk_repository().list_texts_by_org(
        org_id=UUID(org_id_str), max_documents=60, max_characters=40_000
    )
    # Counting words is CPU work: keep it off the event loop.
    return await asyncio.to_thread(build_topic_map, documents)


@router.get(
    "/{document_id}", response_model=DocumentResponse, summary="Fetch document by id"
)
async def get_document(document_id: UUID, claims: dict = Depends(get_current_claims)):
    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    repo = get_document_repository()
    doc = await repo.get_by_id(document_id=document_id, org_id=UUID(org_id_str))
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    return _to_response(doc)


@router.get(
    "/{document_id}/chunks",
    response_model=DocumentChunksResponse,
    summary="List chunks produced for a document",
)
async def list_document_chunks(
    document_id: UUID, claims: dict = Depends(get_current_claims)
):
    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    doc_repo = get_document_repository()
    doc = await doc_repo.get_by_id(document_id=document_id, org_id=UUID(org_id_str))
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    chunk_repo = get_chunk_repository()
    chunks = await chunk_repo.list_by_document(document_id=document_id)
    return DocumentChunksResponse(
        document_id=str(document_id),
        items=[
            DocumentChunkResponse(
                id=str(c.id),
                chunk_index=c.chunk_index,
                content=c.content,
                content_hash=c.content_hash,
                token_count_estimate=estimate_token_count(c.content),
                page_start=c.citation_page_start,
                page_end=c.citation_page_end,
                line_start=c.citation_line_start,
                line_end=c.citation_line_end,
            )
            for c in chunks
        ],
        total=len(chunks),
    )


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a document",
)
async def delete_document(
    document_id: UUID, claims: dict = Depends(requires_role("OWNER", "ADMIN"))
):
    """Delete a document everywhere it lives.

    The chain purges the three stores the document touches so the AI truly
    forgets it: vectors in Pinecone (so it can no longer surface in answers),
    the Postgres row (cascading its chunks), and the raw bytes in object
    storage. Vectors are purged first; external-store failures are logged but
    do not block removal of the application record.
    """
    import asyncio

    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    org_id = UUID(org_id_str)
    repo = get_document_repository()
    doc = await repo.get_by_id(document_id=document_id, org_id=org_id)
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )

    # 1) Purge vectors first so a stale document can never answer a question.
    try:
        await get_vector_store().delete_by_document_id(
            document_id=str(document_id), org_id=str(org_id)
        )
    except Exception:
        logger.exception("Failed to purge vectors for document %s", document_id)

    # 2) Delete the DB row (cascades chunks via FK ondelete=CASCADE).
    await repo.delete(document_id=document_id, org_id=org_id)

    # 3) Remove the stored bytes (best effort).
    storage = get_object_storage()
    try:
        await asyncio.to_thread(storage.delete_object, key=doc.storage_url)
    except Exception:
        logger.exception("Failed to delete stored bytes for document %s", document_id)

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{document_id}/reprocess",
    response_model=DocumentResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Read a document again, e.g. after a failure",
)
async def reprocess_document(
    document_id: UUID, claims: dict = Depends(requires_role("OWNER", "ADMIN"))
):
    document = await get_ingest_document_service().reprocess(
        document_id=document_id, org_id=UUID(claims["org_id"])
    )
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    return _to_response(document)


@router.get(
    "/{document_id}/status",
    response_model=DocumentResponse,
    summary="Get document processing status",
)
async def get_document_status(
    document_id: UUID, claims: dict = Depends(get_current_claims)
):
    """Get the current processing status of a document.

    Returns pending/processing/ready/failed.
    """
    org_id_str = claims.get("org_id")
    if not org_id_str:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="No active organization"
        )
    repo = get_document_repository()
    doc = await repo.get_by_id(document_id=document_id, org_id=UUID(org_id_str))
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found"
        )
    return _to_response(doc)


_ = settings
