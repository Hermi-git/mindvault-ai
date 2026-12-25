from __future__ import annotations

import asyncio
import json
import logging
import math
from contextlib import aclosing
from datetime import datetime, timezone
from typing import AsyncGenerator
from uuid import UUID

from app.adapters.outbound.db.repositories.chat_session_repository_implementation import (  # noqa: E501
    NotFound as SessionNotFound,
)
from app.application.services.hybrid_search_service import HybridSearchService
from app.application.services.model_service import ModelService
from app.domain.entities.chat_message import ChatMessage
from app.domain.entities.chat_session import ChatSession
from app.domain.exceptions import ChatSessionNotFoundError, LLMError
from app.domain.ports.outbound.reranker import Reranker
from app.domain.services.citation_policy import (
    citation_for,
    extract_citations_from_chunks,
)
from app.domain.services.context_builder import build_context, count_tokens
from app.domain.value_objects.document import Document
from app.infrastructure.prompts.loader import SYSTEM_PROMPT_TEMPLATE

logger = logging.getLogger(__name__)

_TITLE_MAX_CHARS = 80
_MAX_SEARCHED_ONE_BY_ONE = 5

_STYLES = {
    "balanced": "",
    "brief": "Answer in one or two sentences.",
    "detailed": (
        "Answer thoroughly: cover every relevant passage, with headings where they "
        "help, and mention conditions and exceptions."
    ),
    "steps": "Answer as a numbered list of steps, in the order they should be done.",
}


class ChatService:
    def __init__(
        self,
        hybrid_search: HybridSearchService,
        reranker: Reranker,
        models: ModelService,
        uow_factory: type,
        *,
        candidate_pool: int = 20,
        final_top_k: int = 5,
        context_max_tokens: int = 3000,
        usage_service=None,
    ) -> None:
        self._hybrid_search = hybrid_search
        self._reranker = reranker
        self._models = models
        self._uow_factory = uow_factory
        self._candidate_pool = candidate_pool
        self._final_top_k = final_top_k
        self._context_max_tokens = context_max_tokens
        self._usage_service = usage_service
        # Keeps a reference: asyncio may drop a task nobody holds.
        self._saving: set[asyncio.Task] = set()

    async def create_session(
        self,
        *,
        org_id: UUID,
        user_id: UUID,
        title: str,
    ) -> ChatSession:
        session = ChatSession.create(org_id=org_id, user_id=user_id, title=title)
        async with self._uow_factory() as uow:
            await uow.sessions.create_chat_session(session)
            await uow.commit()
        return session

    async def list_sessions(
        self, *, org_id: UUID, user_id: UUID, page: int = 1, page_size: int = 20
    ) -> tuple[list[ChatSession], int]:
        async with self._uow_factory() as uow:
            return await uow.sessions.list_chat_sessions(
                org_id=org_id, user_id=user_id, page=page, page_size=page_size
            )

    async def get_session_with_messages(
        self, *, session_id: UUID, org_id: UUID, user_id: UUID
    ) -> tuple[ChatSession, list[ChatMessage]]:
        async with self._uow_factory() as uow:
            session = await self._get_owned_session(
                uow, session_id=session_id, org_id=org_id, user_id=user_id
            )
            return session, await uow.messages.list_messages(session_id)

    async def delete_session(
        self, *, session_id: UUID, org_id: UUID, user_id: UUID
    ) -> None:
        async with self._uow_factory() as uow:
            await self._get_owned_session(
                uow, session_id=session_id, org_id=org_id, user_id=user_id
            )
            await uow.sessions.delete_chat_session(session_id)
            await uow.commit()

    async def rename_session(
        self, *, session_id: UUID, org_id: UUID, user_id: UUID, title: str
    ) -> ChatSession:
        async with self._uow_factory() as uow:
            session = await self._get_owned_session(
                uow, session_id=session_id, org_id=org_id, user_id=user_id
            )
            session.title = title
            await uow.sessions.update_chat_session(session)
            await uow.commit()
            return session

    async def save_answer(
        self,
        *,
        session_id: UUID,
        message_id: UUID,
        org_id: UUID,
        user_id: UUID,
        saved: bool,
    ) -> None:
        """Keep an answer in the person's notebook, or take it out again."""
        async with self._uow_factory() as uow:
            await self._get_owned_session(
                uow, session_id=session_id, org_id=org_id, user_id=user_id
            )
            messages = await uow.messages.list_messages(session_id)
            message = next(
                (m for m in messages if m.id == message_id and m.role == "assistant"),
                None,
            )
            if message is None:
                raise ChatSessionNotFoundError("Answer not found")
            metadata = {k: v for k, v in message.metadata.items() if k != "saved_at"}
            if saved:
                metadata["saved_at"] = datetime.now(timezone.utc).isoformat()
                metadata.setdefault("question", _question_before(messages, message))
            message.metadata = metadata
            await uow.messages.update_metadata(message)
            await uow.commit()

    async def list_saved_answers(
        self, *, org_id: UUID, user_id: UUID
    ) -> list[ChatMessage]:
        async with self._uow_factory() as uow:
            return await uow.messages.list_saved(org_id=org_id, user_id=user_id)

    @staticmethod
    async def _get_owned_session(
        uow, *, session_id: UUID, org_id: UUID, user_id: UUID
    ) -> ChatSession:
        """Load a session only for the person and organisation it belongs to.

        Someone else's session is reported as missing, so ids cannot be probed.
        """
        try:
            session = await uow.sessions.get_chat_session(session_id)
        except SessionNotFound as exc:
            raise ChatSessionNotFoundError("Chat not found") from exc
        if session.org_id != org_id or session.user_id != user_id:
            raise ChatSessionNotFoundError("Chat not found")
        return session

    async def _open_session(
        self, *, session_id: UUID, org_id: UUID, user_id: UUID, question: str
    ) -> list[ChatMessage]:
        """Check access (creating the session if it is new), return its history."""
        async with self._uow_factory() as uow:
            try:
                await uow.sessions.get_chat_session(session_id)
            except SessionNotFound:
                now = datetime.now(timezone.utc)
                await uow.sessions.create_chat_session(
                    ChatSession(
                        id=session_id,
                        org_id=org_id,
                        user_id=user_id,
                        title=_title_from(question),
                        created_at=now,
                        updated_at=now,
                    )
                )
                await uow.commit()
                return []
            await self._get_owned_session(
                uow, session_id=session_id, org_id=org_id, user_id=user_id
            )
            return await uow.messages.get_recent_by_session(session_id, limit=6)

    async def ask_question(
        self,
        *,
        session_id: UUID,
        org_id: UUID,
        user_id: UUID,
        user_query: str,
        document_ids: list[str] | None = None,
        style: str = "balanced",
        model: str | None = None,
    ) -> AsyncGenerator[str, None]:
        # Access and the model are settled before anything is searched or stored.
        answering = await self._models.open(user_id=user_id, choice=model)
        history = await self._open_session(
            session_id=session_id,
            org_id=org_id,
            user_id=user_id,
            question=user_query,
        )

        reranked = await self._find_passages(
            user_query=user_query, org_id=org_id, document_ids=document_ids or []
        )

        # Trim to a token budget so we never overflow the context window. The
        # number written before each passage is the one the model cites.
        context_text, used_chunks = build_context(
            reranked,
            max_tokens=self._context_max_tokens,
            model=answering.model_id,
            label=lambda number, chunk: f"[{number}] {citation_for(chunk).location}",
        )
        citations = [c.to_dict() for c in extract_citations_from_chunks(used_chunks)]

        async with self._uow_factory() as uow:
            await uow.messages.add_message(
                ChatMessage.create_user_message(
                    session_id=session_id,
                    org_id=org_id,
                    user_id=user_id,
                    content=user_query,
                )
            )
            await uow.commit()

        system_prompt = SYSTEM_PROMPT_TEMPLATE.format(context=context_text)
        if _STYLES[style]:
            system_prompt = f"{_STYLES[style]}\n\n{system_prompt}"
        messages = [
            {"role": "system", "content": system_prompt},
            *[{"role": m.role, "content": m.content} for m in history],
            {"role": "user", "content": user_query},
        ]

        # Sources go first so [n] markers can be opened while text streams in.
        yield _sse_event(
            {
                "type": "citations",
                "citations": citations,
                "model": answering.model_id,
            }
        )

        full_response = ""

        async def save(*, stopped: bool = False) -> UUID:
            tokens = count_tokens(
                context_text + user_query, model=answering.model_id
            ) + count_tokens(full_response, model=answering.model_id)
            message_id = await self._persist_answer(
                session_id=session_id,
                org_id=org_id,
                user_id=user_id,
                content=full_response,
                citations=citations,
                model_id=answering.model_id,
                token_count=tokens,
                metadata={"question": user_query, "stopped": stopped},
            )
            await self._record_usage(org_id=org_id, user_id=user_id, token_count=tokens)
            return message_id

        try:
            # Closed at once on stop, so the provider stops writing (and billing).
            async with aclosing(
                answering.llm.generate_response_stream(messages=messages)
            ) as answer:
                async for chunk in answer:
                    full_response += chunk
                    yield _sse_event({"type": "token", "content": chunk})
        except (asyncio.CancelledError, GeneratorExit):
            # The person pressed stop or left. Nothing can be awaited in here any
            # more, so what was written so far is saved by a task of its own.
            if full_response:
                task = asyncio.create_task(save(stopped=True))
                self._saving.add(task)
                task.add_done_callback(self._saving.discard)
            raise

        if not full_response:
            raise LLMError(
                "The model sent back an empty answer. Try again or choose another "
                "model.",
                reason="model",
            )

        # Save before signalling the end: clients disconnect on [DONE], which
        # stops this generator.
        message_id = await save()
        yield _sse_event({"type": "saved", "message_id": str(message_id)})
        yield "data: [DONE]\n\n"

    async def _find_passages(
        self, *, user_query: str, org_id: UUID, document_ids: list[str]
    ) -> list[Document]:
        """Retrieve a wide candidate pool, then rerank down to the few best
        passages so the cross-encoder has real choices to work with."""

        async def best(documents: list[str] | None, top_k: int) -> list[Document]:
            candidates = await self._hybrid_search.search(
                user_query=user_query,
                org_id=str(org_id),
                top_k=self._candidate_pool,
                document_ids=documents,
            )
            return await self._reranker.rerank(
                query=user_query, documents=candidates, top_k=top_k
            )

        if not 2 <= len(document_ids) <= _MAX_SEARCHED_ONE_BY_ONE:
            return await best(document_ids or None, self._final_top_k)

        # Someone who picks a few documents expects each to be read. Searched
        # together, one of them could take every place.
        share = max(2, math.ceil(self._final_top_k / len(document_ids)))
        found = await asyncio.gather(*(best([d], share) for d in document_ids))
        return [passage for passages in found for passage in passages]

    async def _record_usage(
        self, *, org_id: UUID, user_id: UUID, token_count: int
    ) -> None:
        if self._usage_service is None:
            return
        try:
            await self._usage_service.record(
                org_id=org_id,
                event_type="chat",
                token_count=token_count,
                user_id=user_id,
            )
        except Exception:
            logger.exception("Failed to record chat usage for org %s", org_id)

    async def _persist_answer(
        self,
        *,
        session_id: UUID,
        org_id: UUID,
        user_id: UUID,
        content: str,
        citations: list[dict],
        model_id: str,
        token_count: int,
        metadata: dict,
    ) -> UUID:
        async with self._uow_factory() as uow:
            ai_msg = ChatMessage.create_assistant_message(
                session_id=session_id,
                org_id=org_id,
                user_id=user_id,
                content=content,
                citations=citations,
                model_id=model_id,
                token_count=token_count,
            )
            ai_msg.metadata = metadata
            await uow.messages.add_message(ai_msg)

            session = await uow.sessions.get_chat_session(session_id)
            session.last_message_at = datetime.now(timezone.utc)
            await uow.sessions.update_chat_session(session)
            await uow.commit()
            return ai_msg.id


def _question_before(messages: list[ChatMessage], answer: ChatMessage) -> str:
    earlier = messages[: messages.index(answer)]
    return next((m.content for m in reversed(earlier) if m.role == "user"), "")


def _title_from(question: str) -> str:
    title = " ".join(question.split())
    if len(title) <= _TITLE_MAX_CHARS:
        return title
    return title[: _TITLE_MAX_CHARS - 1].rstrip() + "…"


def _sse_event(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"
