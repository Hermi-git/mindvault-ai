"""Unit tests for RAG chat application service."""

from __future__ import annotations

import asyncio
import json
from uuid import uuid4

import pytest

from app.adapters.outbound.db.repositories.chat_session_repository_implementation import (  # noqa: E501
    NotFound,
)
from app.application.services.chat_service import ChatService
from app.application.services.model_service import OpenModel
from app.domain.exceptions import ChatSessionNotFoundError
from app.domain.value_objects.document import Document
from tests.helpers.mocks import FakeUoW


def _parse_sse(events: list[str]) -> tuple[str, list, bool]:
    """Return (joined tokens, citations, done-seen) from SSE event strings."""
    tokens: list[str] = []
    citations: list = []
    done = False
    for raw in events:
        payload = raw.removeprefix("data: ").strip()
        if payload == "[DONE]":
            done = True
            continue
        data = json.loads(payload)
        if data["type"] == "token":
            tokens.append(data["content"])
        elif data["type"] == "citations":
            citations = data["citations"]
    return "".join(tokens), citations, done


class FakeHybridSearch:
    async def search(self, **kwargs) -> list[Document]:
        return [
            Document(
                id="doc-1",
                text="context snippet",
                score=0.8,
                source="hybrid",
                metadata={"document_id": "doc-1", "title": "Doc"},
            )
        ]


class FakeReranker:
    async def rerank(self, **kwargs) -> list[Document]:
        return kwargs["documents"]


class FakeLLM:
    async def generate_response_stream(self, *, messages):
        yield "Hello "
        yield "world"


class FakeModels:
    """Opens the same stand-in whatever is chosen."""

    def __init__(self, llm) -> None:
        self._llm = llm

    async def open(self, *, user_id, choice=None):
        return OpenModel(llm=self._llm, model_id=choice or "test-model")


class FakeMessageRepo:
    def __init__(self) -> None:
        self.saved: list = []

    async def get_recent_by_session(self, session_id, limit=6):
        return []

    async def list_messages(self, session_id):
        return self.saved

    async def update_metadata(self, message):
        self.updated = message

    async def list_saved(self, *, org_id, user_id):
        return [m for m in self.saved if "saved_at" in m.metadata]

    async def add_message(self, message):
        self.saved.append(message)
        self.last = message


class FakeSessionRepo:
    def __init__(self) -> None:
        self.sessions: dict = {}

    async def get_chat_session(self, session_id):
        if session_id not in self.sessions:
            raise NotFound(str(session_id))
        return self.sessions[session_id]

    async def create_chat_session(self, session):
        self.sessions[session.id] = session

    async def update_chat_session(self, session):
        self.sessions[session.id] = session

    async def delete_chat_session(self, session_id):
        self.sessions.pop(session_id)


class FakeSessionUoW(FakeUoW):
    def __init__(self) -> None:
        super().__init__()
        self.messages = FakeMessageRepo()
        self.sessions = FakeSessionRepo()


@pytest.mark.unit
@pytest.mark.asyncio
async def test_chat_service_streams_llm_tokens() -> None:
    uow = FakeSessionUoW()
    service = ChatService(
        hybrid_search=FakeHybridSearch(),
        reranker=FakeReranker(),
        models=FakeModels(FakeLLM()),
        uow_factory=lambda: uow,
    )
    chunks = []
    async for part in service.ask_question(
        session_id=uuid4(),
        org_id=uuid4(),
        user_id=uuid4(),
        user_query="What is MindVault?",
    ):
        chunks.append(part)
    text, citations, done = _parse_sse(chunks)
    assert text == "Hello world"
    assert done is True
    assert isinstance(citations, list)
    assert uow.committed


@pytest.mark.unit
@pytest.mark.asyncio
async def test_chat_service_emits_citations_event() -> None:
    uow = FakeSessionUoW()
    service = ChatService(
        hybrid_search=FakeHybridSearch(),
        reranker=FakeReranker(),
        models=FakeModels(FakeLLM()),
        uow_factory=lambda: uow,
    )
    events = [
        part
        async for part in service.ask_question(
            session_id=uuid4(),
            org_id=uuid4(),
            user_id=uuid4(),
            user_query="What is MindVault?",
        )
    ]
    # Sources come first so the frontend can open [n] while text streams in.
    assert '"type": "citations"' in events[0]
    saved = uow.messages.last
    assert saved.role == "assistant"
    assert saved.token_count is not None and saved.token_count > 0


def _service(uow, llm=None) -> ChatService:
    return ChatService(
        hybrid_search=FakeHybridSearch(),
        reranker=FakeReranker(),
        models=FakeModels(llm or FakeLLM()),
        uow_factory=lambda: uow,
    )


@pytest.mark.unit
@pytest.mark.asyncio
async def test_other_people_cannot_use_or_read_a_session() -> None:
    uow = FakeSessionUoW()
    service = _service(uow)
    owner = {"org_id": uuid4(), "user_id": uuid4()}
    session = await service.create_session(title="Mine", **owner)
    strangers = [
        {"org_id": uuid4(), "user_id": owner["user_id"]},
        {"org_id": owner["org_id"], "user_id": uuid4()},
    ]
    for stranger in strangers:
        with pytest.raises(ChatSessionNotFoundError):
            async for _ in service.ask_question(
                session_id=session.id, user_query="What did they ask?", **stranger
            ):
                pass
        with pytest.raises(ChatSessionNotFoundError):
            await service.get_session_with_messages(session_id=session.id, **stranger)
        with pytest.raises(ChatSessionNotFoundError):
            await service.delete_session(session_id=session.id, **stranger)
    assert uow.messages.saved == []
    assert session.id in uow.sessions.sessions


@pytest.mark.unit
@pytest.mark.asyncio
async def test_answer_is_saved_before_the_stream_ends() -> None:
    uow = FakeSessionUoW()
    session_id = uuid4()
    async for event in _service(uow).ask_question(
        session_id=session_id,
        org_id=uuid4(),
        user_id=uuid4(),
        user_query="  How long   can I work abroad?  ",
    ):
        if "[DONE]" in event:
            # Clients hang up here, so everything must be stored already.
            break
    assert [m.role for m in uow.messages.saved] == ["user", "assistant"]
    session = uow.sessions.sessions[session_id]
    assert session.title == "How long can I work abroad?"
    assert session.last_message_at.tzinfo is not None


@pytest.mark.unit
@pytest.mark.asyncio
async def test_prompt_numbers_passages_once() -> None:
    seen: list = []

    class RecordingLLM:
        async def generate_response_stream(self, *, messages):
            seen.extend(messages)
            yield "ok [1]"

    async for _ in _service(FakeSessionUoW(), RecordingLLM()).ask_question(
        session_id=uuid4(), org_id=uuid4(), user_id=uuid4(), user_query="Q?"
    ):
        pass
    system = seen[0]["content"]
    assert "[1] Unknown\ncontext snippet" in system
    assert system.count("context snippet") == 1


def _build(uow, **overrides) -> ChatService:
    parts = dict(
        hybrid_search=FakeHybridSearch(),
        reranker=FakeReranker(),
        models=FakeModels(FakeLLM()),
        uow_factory=lambda: uow,
    )
    return ChatService(**(parts | overrides))


@pytest.mark.unit
@pytest.mark.asyncio
async def test_scope_and_style_reach_search_and_prompt() -> None:
    seen: dict = {}

    class Search(FakeHybridSearch):
        async def search(self, **kwargs):
            seen["ids"] = kwargs["document_ids"]
            return await super().search(**kwargs)

    class LLM(FakeLLM):
        async def generate_response_stream(self, *, messages):
            seen["system"] = messages[0]["content"]
            yield "ok"

    service = _build(FakeSessionUoW(), hybrid_search=Search(), models=FakeModels(LLM()))
    ids = dict(session_id=uuid4(), org_id=uuid4(), user_id=uuid4())
    async for _ in service.ask_question(
        **ids, user_query="How?", document_ids=["d1"], style="steps"
    ):
        pass
    assert seen["ids"] == ["d1"]
    assert seen["system"].startswith("Answer as a numbered list")


@pytest.mark.unit
@pytest.mark.asyncio
async def test_stopping_keeps_what_was_written() -> None:
    uow = FakeSessionUoW()
    service = _build(uow)
    events = service.ask_question(
        session_id=uuid4(), org_id=uuid4(), user_id=uuid4(), user_query="Hi?"
    )
    await anext(events)  # citations
    await anext(events)  # "Hello "
    await events.aclose()
    await asyncio.gather(*service._saving)
    assert uow.messages.last.role == "assistant"
    assert uow.messages.last.content == "Hello "
    assert uow.messages.last.metadata["stopped"] is True


@pytest.mark.unit
@pytest.mark.asyncio
async def test_answers_are_saved_only_by_their_owner() -> None:
    uow = FakeSessionUoW()
    service = _build(uow)
    ids = dict(session_id=uuid4(), org_id=uuid4(), user_id=uuid4())
    events = [e async for e in service.ask_question(**ids, user_query="Hi?")]
    message = uow.messages.last
    assert json.loads(events[-2].removeprefix("data: ")) == {
        "type": "saved",
        "message_id": str(message.id),
    }

    with pytest.raises(ChatSessionNotFoundError):
        await service.save_answer(
            **(ids | {"user_id": uuid4()}), message_id=message.id, saved=True
        )
    assert "saved_at" not in message.metadata

    await service.save_answer(**ids, message_id=message.id, saved=True)
    assert message.metadata["question"] == "Hi?"
    kept = await service.list_saved_answers(org_id=ids["org_id"], user_id=uuid4())
    assert kept == [message]
    await service.save_answer(**ids, message_id=message.id, saved=False)
    assert "saved_at" not in message.metadata


@pytest.mark.unit
@pytest.mark.asyncio
async def test_rename_is_limited_to_the_owner() -> None:
    uow = FakeSessionUoW()
    service = _build(uow)
    org_id, user_id = uuid4(), uuid4()
    session = await service.create_session(org_id=org_id, user_id=user_id, title="Old")
    with pytest.raises(ChatSessionNotFoundError):
        await service.rename_session(
            session_id=session.id, org_id=uuid4(), user_id=user_id, title="New"
        )
    renamed = await service.rename_session(
        session_id=session.id, org_id=org_id, user_id=user_id, title="New"
    )
    assert renamed.title == "New"


@pytest.mark.unit
@pytest.mark.asyncio
async def test_each_of_a_few_chosen_documents_is_read() -> None:
    class Search:
        async def search(self, *, document_ids, **kwargs):
            # Searched together, the first document would win every place.
            return [
                Document(
                    id=f"{document_ids[0]}-{n}",
                    text=f"text {n}",
                    score=0.5,
                    source="hybrid",
                    metadata={"document_id": document_ids[0]},
                )
                for n in range(9)
            ]

    class Reranker:
        async def rerank(self, *, query, documents, top_k):
            return documents[:top_k]

    service = _build(FakeSessionUoW(), hybrid_search=Search(), reranker=Reranker())
    events = [
        event
        async for event in service.ask_question(
            session_id=uuid4(),
            org_id=uuid4(),
            user_id=uuid4(),
            user_query="Compare them",
            document_ids=["a", "b"],
        )
    ]
    citations = json.loads(events[0].removeprefix("data: "))["citations"]
    assert [c["document_id"] for c in citations] == ["a"] * 3 + ["b"] * 3
