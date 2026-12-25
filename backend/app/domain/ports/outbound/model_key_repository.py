from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from uuid import UUID


@dataclass(frozen=True)
class ModelKey:
    """A person's own key for a model provider. Only its last four are readable."""

    provider: str
    encrypted: str
    last_four: str


class ModelKeyRepository(ABC):
    @abstractmethod
    async def list_for_user(self, user_id: UUID) -> list[ModelKey]: ...

    @abstractmethod
    async def save(self, user_id: UUID, key: ModelKey) -> None:
        """Store the key, in place of an earlier one for the same provider."""

    @abstractmethod
    async def delete(self, user_id: UUID, provider: str) -> None: ...
