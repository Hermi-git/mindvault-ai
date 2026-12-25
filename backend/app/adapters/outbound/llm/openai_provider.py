from __future__ import annotations

import re
from typing import AsyncGenerator

from openai import APIError, APIStatusError, AsyncOpenAI

from app.adapters.outbound.llm.errors import to_llm_error
from app.domain.exceptions import LLMError
from app.domain.ports.outbound.llm_port import LLMPort

_WRITES_TEXT = re.compile(r"^(gpt-\d|chat-latest$)")
# Models for other jobs, and dated copies of a model that is listed anyway.
_NOT_FOR_ANSWERS = re.compile(
    r"audio|realtime|live|image|tts|transcribe|search|codex|instruct|cyber"
    r"|-\d{4}(-\d{2}-\d{2})?$"
)


class OpenAIAdapter(LLMPort):
    name = "OpenAI"

    def __init__(self, api_key: str, model: str = "") -> None:
        self._api_key = api_key
        self._model = model

    def _client(self) -> AsyncOpenAI:
        return AsyncOpenAI(api_key=self._api_key, timeout=120)

    async def generate_response_stream(
        self, *, messages: list[dict[str, str]]
    ) -> AsyncGenerator[str, None]:
        system = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
        turns = [m for m in messages if m["role"] != "system"]
        try:
            async with self._client() as client:
                stream = await client.responses.create(
                    model=self._model,
                    instructions=system,
                    input=turns,  # type: ignore[arg-type]
                    stream=True,
                    store=False,
                )
                async for event in stream:
                    if event.type in (
                        "response.output_text.delta",
                        "response.refusal.delta",
                    ):
                        yield event.delta
                    elif event.type == "response.failed":
                        error = event.response.error
                        raise self._failure(code=error.code if error else None)
                    elif event.type == "error":
                        raise self._failure(code=event.code)
        except APIError as exc:
            raise self._translate(exc) from None

    async def list_models(self) -> list[str]:
        try:
            async with self._client() as client:
                found = [model async for model in client.models.list()]
        except APIError as exc:
            raise self._translate(exc) from None
        usable = [
            model
            for model in found
            if _WRITES_TEXT.match(model.id) and not _NOT_FOR_ANSWERS.search(model.id)
            # Set once OpenAI has announced that it will switch a model off.
            and not getattr(model, "shutdown_date", None)
        ]
        usable.sort(key=lambda model: model.created, reverse=True)
        return [model.id for model in usable]

    def _translate(self, exc: APIError) -> LLMError:
        status = exc.status_code if isinstance(exc, APIStatusError) else None
        return self._failure(status=status, code=exc.code)

    def _failure(self, *, status: int | None = None, code: str | None) -> LLMError:
        return to_llm_error(self.name, self._model, status=status, code=code)
