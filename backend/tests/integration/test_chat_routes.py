"""Integration tests for chat streaming API."""

from __future__ import annotations

from uuid import uuid4

import pytest

from app.domain.entities.chat_message import ChatMessage
from app.domain.entities.chat_session import ChatSession
from app.domain.exceptions import ChatSessionNotFoundError
from app.infrastructure.di.container import Container
from app.main import app


@pytest.mark.integration
def test_chat_streams_plain_text(authed_client) -> None:
    class FakeChatService:
        async def ask_question(self, **kwargs):
            yield "chunk-1"
            yield "chunk-2"

    app.dependency_overrides[Container.get_chat_service] = lambda: FakeChatService()
    session_id = uuid4()
    response = authed_client.post(
        f"/api/v1/chats/{session_id}/ask",
        json={"message": "Hello?"},
        headers={"Authorization": "Bearer x"},
    )
    app.dependency_overrides.pop(Container.get_chat_service, None)
    assert response.status_code == 200
    assert response.text == "chunk-1chunk-2"


def _parse(response) -> list:
    return [line for line in response.text.split("\n\n") if line]


@pytest.mark.integration
def test_ask_in_someone_elses_chat_is_404(authed_client) -> None:
    class FakeChatService:
        async def ask_question(self, **kwargs):
            raise ChatSessionNotFoundError("Chat not found")
            yield

    app.dependency_overrides[Container.get_chat_service] = lambda: FakeChatService()
    response = authed_client.post(
        f"/api/v1/chats/{uuid4()}/ask", json={"message": "Hello?"}
    )
    assert response.status_code == 404


@pytest.mark.integration
def test_failure_mid_answer_is_reported_in_the_stream(authed_client) -> None:
    class FakeChatService:
        async def ask_question(self, **kwargs):
            yield "data: first\n\n"
            raise RuntimeError("secret detail")

    app.dependency_overrides[Container.get_chat_service] = lambda: FakeChatService()
    response = authed_client.post(
        f"/api/v1/chats/{uuid4()}/ask", json={"message": "Hello?"}
    )
    events = _parse(response)
    assert events[0] == "data: first"
    assert '"type": "error"' in events[1]
    assert "secret detail" not in response.text


@pytest.mark.integration
def test_list_and_open_chats(authed_client, test_org_id, test_user_id) -> None:
    session = ChatSession.create(
        org_id=test_org_id, user_id=test_user_id, title="Working abroad"
    )
    message = ChatMessage.create_assistant_message(
        session.id, test_org_id, test_user_id, "Yes [1].", citations=[{"number": 1}]
    )

    class FakeChatService:
        async def list_sessions(self, *, org_id, user_id, page, page_size):
            assert (org_id, user_id) == (test_org_id, test_user_id)
            return [session], 1

        async def get_session_with_messages(self, **kwargs):
            return session, [message]

    app.dependency_overrides[Container.get_chat_service] = lambda: FakeChatService()
    listed = authed_client.get("/api/v1/chats").json()
    assert listed["items"][0]["title"] == "Working abroad"
    opened = authed_client.get(f"/api/v1/chats/{session.id}").json()
    assert opened["messages"][0]["citations"] == [{"number": 1}]
