from __future__ import annotations

import json
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse

from app.application.dto.requests import (
    ChatRequest,
    CreateSessionRequest,
    RenameSessionRequest,
    SaveAnswerRequest,
)
from app.application.dto.responses import (
    ChatMessageItem,
    ChatSessionDetailResponse,
    ChatSessionItem,
    ChatSessionsListResponse,
    SavedAnswerItem,
    SavedAnswersResponse,
    SessionResponse,
)
from app.domain.entities.chat_session import ChatSession
from app.domain.exceptions import ChatSessionNotFoundError, LLMError
from app.infrastructure.config import settings
from app.infrastructure.di.container import Container
from app.infrastructure.security.auth import get_current_claims
from app.infrastructure.security.rate_limit import rate_limit

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chats", tags=["chats"])


def _iso(value) -> str | None:
    return value.isoformat() if value else None


def _session_item(session: ChatSession) -> ChatSessionItem:
    return ChatSessionItem(
        id=str(session.id),
        title=session.title,
        created_at=_iso(session.created_at),
        last_message_at=_iso(session.last_message_at),
    )


def _not_found(exc: ChatSessionNotFoundError) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


@router.get("", response_model=ChatSessionsListResponse, summary="My recent chats")
async def list_sessions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> ChatSessionsListResponse:
    sessions, total = await chat_service.list_sessions(
        org_id=UUID(claims["org_id"]),
        user_id=UUID(claims["sub"]),
        page=page,
        page_size=page_size,
    )
    return ChatSessionsListResponse(
        items=[_session_item(s) for s in sessions],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/saved", response_model=SavedAnswersResponse, summary="My saved answers")
async def list_saved_answers(
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> SavedAnswersResponse:
    messages = await chat_service.list_saved_answers(
        org_id=UUID(claims["org_id"]), user_id=UUID(claims["sub"])
    )
    return SavedAnswersResponse(
        items=[
            SavedAnswerItem(
                id=str(m.id),
                session_id=str(m.session_id),
                question=m.metadata.get("question", ""),
                answer=m.content,
                citations=m.citations,
                saved_at=m.metadata.get("saved_at"),
            )
            for m in messages
        ]
    )


@router.get(
    "/{session_id}",
    response_model=ChatSessionDetailResponse,
    summary="One chat with its messages",
)
async def get_session(
    session_id: UUID,
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> ChatSessionDetailResponse:
    try:
        session, messages = await chat_service.get_session_with_messages(
            session_id=session_id,
            org_id=UUID(claims["org_id"]),
            user_id=UUID(claims["sub"]),
        )
    except ChatSessionNotFoundError as exc:
        raise _not_found(exc) from exc
    return ChatSessionDetailResponse(
        session=_session_item(session),
        messages=[
            ChatMessageItem(
                id=str(m.id),
                role=m.role,
                content=m.content,
                citations=m.citations,
                created_at=_iso(m.created_at),
                saved="saved_at" in m.metadata,
                stopped=bool(m.metadata.get("stopped")),
                model=m.model_id,
            )
            for m in messages
        ],
    )


@router.patch("/{session_id}", response_model=ChatSessionItem, summary="Rename a chat")
async def rename_session(
    session_id: UUID,
    payload: RenameSessionRequest,
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> ChatSessionItem:
    try:
        session = await chat_service.rename_session(
            session_id=session_id,
            org_id=UUID(claims["org_id"]),
            user_id=UUID(claims["sub"]),
            title=payload.title,
        )
    except ChatSessionNotFoundError as exc:
        raise _not_found(exc) from exc
    return _session_item(session)


@router.patch(
    "/{session_id}/messages/{message_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Save an answer to my notebook, or take it out",
)
async def save_answer(
    session_id: UUID,
    message_id: UUID,
    payload: SaveAnswerRequest,
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> None:
    try:
        await chat_service.save_answer(
            session_id=session_id,
            message_id=message_id,
            org_id=UUID(claims["org_id"]),
            user_id=UUID(claims["sub"]),
            saved=payload.saved,
        )
    except ChatSessionNotFoundError as exc:
        raise _not_found(exc) from exc


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: UUID,
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> None:
    try:
        await chat_service.delete_session(
            session_id=session_id,
            org_id=UUID(claims["org_id"]),
            user_id=UUID(claims["sub"]),
        )
    except ChatSessionNotFoundError as exc:
        raise _not_found(exc) from exc


@router.post("", status_code=201)
async def create_session(
    payload: CreateSessionRequest,
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> SessionResponse:
    user_id = UUID(claims["sub"])
    org_id = UUID(claims["org_id"])
    session = await chat_service.create_session(
        org_id=org_id,
        user_id=user_id,
        title=payload.title,
    )
    return SessionResponse(
        id=str(session.id),
        title=session.title,
        created_at=session.created_at.isoformat() if session.created_at else None,
    )


@router.post(
    "/{session_id}/ask",
    dependencies=[
        Depends(
            rate_limit(
                scope="chat",
                limit=settings.chat_rate_limit_per_min,
                window=settings.rate_limit_window_seconds,
            )
        )
    ],
)
async def chat(
    session_id: UUID,
    payload: ChatRequest,
    claims: dict = Depends(get_current_claims),
    chat_service=Depends(Container.get_chat_service),
) -> StreamingResponse:
    user_id = UUID(claims["sub"])
    org_id = UUID(claims["org_id"])

    events = chat_service.ask_question(
        session_id=session_id,
        org_id=org_id,
        user_id=user_id,
        user_query=payload.message,
        document_ids=payload.document_ids,
        style=payload.style,
        model=payload.model,
    )
    # Wait for the first event before answering, so access and search failures
    # come back as a proper HTTP status instead of a broken stream.
    try:
        first = await anext(events, None)
    except ChatSessionNotFoundError as exc:
        raise _not_found(exc) from exc
    except LLMError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"message": str(exc), "reason": exc.reason},
        ) from exc

    async def event_generator():
        if first is None:
            return
        yield first
        try:
            async for event in events:
                yield event
        except LLMError as exc:
            error = {"type": "error", "message": str(exc), "reason": exc.reason}
            yield f"data: {json.dumps(error)}\n\n"
        except Exception:
            logger.exception("Chat streaming failed")
            error = {"type": "error", "message": "The answer could not be finished."}
            yield f"data: {json.dumps(error)}\n\n"
        finally:
            # Tells the service at once when the reader has gone.
            await events.aclose()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
