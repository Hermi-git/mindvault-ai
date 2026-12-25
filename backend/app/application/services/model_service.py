"""Which models a person can ask, and with whose key."""

from __future__ import annotations

import asyncio
import hashlib
import time
from dataclasses import dataclass
from typing import Callable, Protocol
from uuid import UUID

from app.domain.exceptions import LLMError
from app.domain.ports.outbound.llm_port import LLMPort
from app.domain.ports.outbound.model_key_repository import (
    ModelKey,
    ModelKeyRepository,
)

_LIST_TTL_SECONDS = 3600


class SecretBox(Protocol):
    def seal(self, text: str) -> str: ...

    def open(self, sealed: str) -> str | None: ...


@dataclass(frozen=True)
class Provider:
    id: str
    name: str
    connect: Callable[[str, str], LLMPort]
    """Opens the provider with (key, model)."""
    models: tuple[str, ...]
    """Offered on the shared key. The first is the default on any key."""
    shared_key: str = ""


@dataclass(frozen=True)
class ProviderChoices:
    provider: Provider
    models: list[str]
    last_four: str | None = None
    problem: str | None = None


@dataclass(frozen=True)
class OpenModel:
    llm: LLMPort
    model_id: str


class ModelService:
    """A choice of model is written as ``provider:model``."""

    def __init__(
        self,
        *,
        providers: list[Provider],
        keys: ModelKeyRepository,
        secret_box: SecretBox,
    ) -> None:
        self._providers = {provider.id: provider for provider in providers}
        self._keys = keys
        self._box = secret_box
        self._lists: dict[str, tuple[float, list[str]]] = {}

    async def choices(self, *, user_id: UUID) -> list[ProviderChoices]:
        own = await self._own_keys(user_id)
        return list(
            await asyncio.gather(
                *(self._choices(p, own.get(p.id)) for p in self._providers.values())
            )
        )

    async def save_key(self, *, user_id: UUID, provider_id: str, api_key: str) -> None:
        """Try the key with its provider, then keep it encrypted."""
        provider = self._provider(provider_id)
        await self._list_models(provider, api_key)
        await self._keys.save(
            user_id,
            ModelKey(
                provider=provider.id,
                encrypted=self._box.seal(api_key),
                last_four=api_key[-4:],
            ),
        )

    async def delete_key(self, *, user_id: UUID, provider_id: str) -> None:
        await self._keys.delete(user_id, provider_id)

    async def open(self, *, user_id: UUID, choice: str | None = None) -> OpenModel:
        """Get a model ready to answer. Without a choice, the default one."""
        own = await self._own_keys(user_id)
        if choice is None:
            provider = self._default_provider(own)
            model = provider.models[0]
        else:
            provider_id, _, model = choice.partition(":")
            provider = self._provider(provider_id)

        if provider.id in own:
            key = self._unseal(provider, own[provider.id])
        elif provider.shared_key and model in provider.models:
            # The shared key is paid for by whoever runs MindVault, so it only
            # opens the models they listed.
            key = provider.shared_key
        else:
            raise LLMError(
                f"Add your own {provider.name} key to use {model}.", reason="key"
            )
        return OpenModel(llm=provider.connect(key, model), model_id=model)

    async def _choices(
        self, provider: Provider, own: ModelKey | None
    ) -> ProviderChoices:
        if own is None:
            models = list(provider.models) if provider.shared_key else []
            return ProviderChoices(provider, models)
        try:
            models = await self._list_models(provider, self._unseal(provider, own))
            problem = None
        except LLMError as exc:
            # A refused key opens nothing. Otherwise the usual models may work.
            models = [] if exc.reason == "key" else list(provider.models)
            problem = str(exc)
        # The default leads, so it is what a new key starts with.
        models.sort(key=lambda model: model != provider.models[0])
        return ProviderChoices(provider, models, own.last_four, problem)

    async def _list_models(self, provider: Provider, api_key: str) -> list[str]:
        now = time.monotonic()
        entry = hashlib.sha256(f"{provider.id}:{api_key}".encode()).hexdigest()
        if entry in self._lists and self._lists[entry][0] > now:
            return list(self._lists[entry][1])
        models = await provider.connect(api_key, "").list_models()
        self._lists = {k: v for k, v in self._lists.items() if v[0] > now}
        self._lists[entry] = (now + _LIST_TTL_SECONDS, models)
        return list(models)

    async def _own_keys(self, user_id: UUID) -> dict[str, ModelKey]:
        return {key.provider: key for key in await self._keys.list_for_user(user_id)}

    def _default_provider(self, own: dict[str, ModelKey]) -> Provider:
        for usable in (
            [p for p in self._providers.values() if p.id in own],
            [p for p in self._providers.values() if p.shared_key],
        ):
            if usable:
                return usable[0]
        raise LLMError(
            "No AI model is set up yet. Add your own key to start asking.",
            reason="key",
        )

    def _provider(self, provider_id: str) -> Provider:
        provider = self._providers.get(provider_id)
        if provider is None:
            raise LLMError("That model isn't available here.", reason="model")
        return provider

    def _unseal(self, provider: Provider, key: ModelKey) -> str:
        opened = self._box.open(key.encrypted)
        if opened is None:
            raise LLMError(
                f"Your saved {provider.name} key can't be read any more. Add it "
                "again.",
                reason="key",
            )
        return opened
