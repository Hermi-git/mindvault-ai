from __future__ import annotations

from abc import ABC, abstractmethod
from typing import AsyncGenerator


class LLMPort(ABC):
    """One model provider, opened with one key. Failures raise ``LLMError``."""

    @abstractmethod
    def generate_response_stream(
        self, *, messages: list[dict[str, str]]
    ) -> AsyncGenerator[str, None]: ...

    @abstractmethod
    async def list_models(self) -> list[str]:
        """Ids of the models that can write answers with this key, best first."""
