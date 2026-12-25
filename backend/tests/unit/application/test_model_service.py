"""Which model answers, and with whose key."""

from __future__ import annotations

from uuid import uuid4

import pytest

from app.application.services.model_service import ModelService, Provider
from app.domain.exceptions import LLMError
from app.infrastructure.security.secret_box import SecretBox

ME, SOMEONE_ELSE = uuid4(), uuid4()


class FakeKeys:
    def __init__(self) -> None:
        self.rows: dict = {}

    async def list_for_user(self, user_id):
        return [key for (owner, _), key in self.rows.items() if owner == user_id]

    async def save(self, user_id, key):
        self.rows[user_id, key.provider] = key

    async def delete(self, user_id, provider):
        self.rows.pop((user_id, provider), None)


class FakeProvider:
    """Accepts any key that starts with "good"."""

    calls = 0

    def __init__(self, key: str, model: str) -> None:
        self.key = key
        self.model = model

    async def list_models(self) -> list[str]:
        FakeProvider.calls += 1
        if not self.key.startswith("good"):
            raise LLMError("Refused", reason="key")
        return ["big", "small"]


def _service(keys: FakeKeys, *, secret: str = "s", **shared: str) -> ModelService:
    return ModelService(
        providers=[
            Provider(
                id=id,
                name=id.title(),
                connect=FakeProvider,
                models=("small",),
                shared_key=shared.get(id, ""),
            )
            for id in ("gemini", "openai")
        ],
        keys=keys,
        secret_box=SecretBox(secret),
    )


@pytest.mark.unit
async def test_without_any_key_the_person_is_asked_for_one() -> None:
    service = _service(FakeKeys())
    assert [c.models for c in await service.choices(user_id=ME)] == [[], []]
    with pytest.raises(LLMError) as failed:
        await service.open(user_id=ME)
    assert failed.value.reason == "key"


@pytest.mark.unit
async def test_shared_key_opens_only_the_listed_models() -> None:
    service = _service(FakeKeys(), openai="shared")
    opened = await service.open(user_id=ME)
    assert (opened.model_id, opened.llm.key) == ("small", "shared")
    with pytest.raises(LLMError) as failed:
        await service.open(user_id=ME, choice="openai:big")
    assert failed.value.reason == "key"


@pytest.mark.unit
async def test_own_key_is_encrypted_private_and_opens_every_model() -> None:
    keys = FakeKeys()
    service = _service(keys, openai="shared")
    await service.save_key(user_id=ME, provider_id="gemini", api_key="good-1234")

    stored = keys.rows[ME, "gemini"]
    assert "good" not in stored.encrypted
    gemini, openai = await service.choices(user_id=ME)
    assert (gemini.models, gemini.last_four) == (["small", "big"], "1234")
    assert (openai.models, openai.last_four) == (["small"], None)

    # My own key goes first, and pays for the models it opens.
    opened = await service.open(user_id=ME)
    assert (opened.model_id, opened.llm.key) == ("small", "good-1234")
    opened = await service.open(user_id=ME, choice="gemini:big")
    assert (opened.model_id, opened.llm.key) == ("big", "good-1234")

    with pytest.raises(LLMError):
        await service.open(user_id=SOMEONE_ELSE, choice="gemini:big")
    await service.delete_key(user_id=ME, provider_id="gemini")
    with pytest.raises(LLMError):
        await service.open(user_id=ME, choice="gemini:big")


@pytest.mark.unit
async def test_a_refused_key_is_not_stored() -> None:
    keys = FakeKeys()
    with pytest.raises(LLMError):
        await _service(keys).save_key(
            user_id=ME, provider_id="gemini", api_key="bad-1234"
        )
    assert not keys.rows


@pytest.mark.unit
async def test_a_key_sealed_with_another_secret_is_asked_for_again() -> None:
    keys = FakeKeys()
    await _service(keys).save_key(user_id=ME, provider_id="gemini", api_key="good-1234")
    changed = _service(keys, secret="other")
    gemini, _ = await changed.choices(user_id=ME)
    assert gemini.models == [] and "again" in gemini.problem
    with pytest.raises(LLMError):
        await changed.open(user_id=ME)


@pytest.mark.unit
async def test_the_list_of_models_is_remembered() -> None:
    service = _service(FakeKeys())
    await service.save_key(user_id=ME, provider_id="gemini", api_key="good-1234")
    before = FakeProvider.calls
    await service.choices(user_id=ME)
    await service.choices(user_id=ME)
    assert FakeProvider.calls == before
