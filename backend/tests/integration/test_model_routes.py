"""API tests for choosing models and bringing a key."""

from __future__ import annotations

import json
from uuid import uuid4

import pytest

from app.application.services.model_service import Provider, ProviderChoices
from app.domain.exceptions import LLMError
from app.infrastructure.di.container import Container
from app.main import app

GEMINI = Provider(id="gemini", name="Gemini", connect=None, models=("gemini-helium",))
KEY = "AIza-0123456789-abcd"


class FakeModelService:
    def __init__(self) -> None:
        self.saved: list = []

    async def choices(self, *, user_id):
        return [ProviderChoices(GEMINI, ["gemini-helium"], last_four="abcd")]

    async def save_key(self, *, user_id, provider_id, api_key):
        if "refused" in api_key:
            raise LLMError("Gemini refused the API key.", reason="key")
        self.saved.append((user_id, provider_id, api_key))

    async def delete_key(self, *, user_id, provider_id):
        self.saved.clear()


@pytest.fixture
def models():
    service = FakeModelService()
    app.dependency_overrides[Container.get_model_service] = lambda: service
    yield service
    app.dependency_overrides.pop(Container.get_model_service, None)


@pytest.mark.integration
def test_add_see_and_remove_a_key(authed_client, models, test_user_id) -> None:
    url = "/api/v1/models/keys/gemini"
    # Pasted keys often bring a space or a line break along.
    saved = authed_client.put(url, json={"api_key": f" {KEY}\n"})
    assert saved.status_code == 204
    assert models.saved == [(test_user_id, "gemini", KEY)]

    listed = authed_client.get("/api/v1/models")
    assert listed.json()["providers"][0]["key_last_four"] == "abcd"
    assert KEY not in listed.text

    assert authed_client.delete(url).status_code == 204
    assert not models.saved


@pytest.mark.integration
def test_refused_and_malformed_keys(authed_client, models) -> None:
    url = "/api/v1/models/keys/gemini"
    refused = authed_client.put(url, json={"api_key": "refused-0123456789"})
    assert refused.status_code == 409
    assert refused.json()["detail"] == "Gemini refused the API key."
    assert authed_client.put(url, json={"api_key": "two words " * 3}).status_code == 422
    assert not models.saved


@pytest.mark.integration
def test_ask_passes_the_model_on_and_explains_a_missing_key(authed_client) -> None:
    class FakeChatService:
        async def ask_question(self, *, model, **kwargs):
            assert model == "gemini:gemini-helium"
            raise LLMError("Add your own Gemini key.", reason="key")
            yield

    app.dependency_overrides[Container.get_chat_service] = lambda: FakeChatService()
    url = f"/api/v1/chats/{uuid4()}/ask"
    asked = authed_client.post(
        url, json={"message": "Hi?", "model": "gemini:gemini-helium"}
    )
    assert asked.status_code == 409
    assert asked.json()["detail"] == {
        "message": "Add your own Gemini key.",
        "reason": "key",
    }
    bad = authed_client.post(url, json={"message": "Hi?", "model": "../secrets"})
    assert bad.status_code == 422


@pytest.mark.integration
def test_a_model_failing_mid_answer_says_why(authed_client) -> None:
    class FakeChatService:
        async def ask_question(self, **kwargs):
            yield "data: first\n\n"
            raise LLMError("Gemini isn't answering.", reason="busy")

    app.dependency_overrides[Container.get_chat_service] = lambda: FakeChatService()
    asked = authed_client.post(f"/api/v1/chats/{uuid4()}/ask", json={"message": "Hi?"})
    event = json.loads(asked.text.split("\n\n")[1].removeprefix("data: "))
    assert event == {
        "type": "error",
        "message": "Gemini isn't answering.",
        "reason": "busy",
    }
