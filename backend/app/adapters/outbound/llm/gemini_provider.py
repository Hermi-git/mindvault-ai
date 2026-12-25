from __future__ import annotations

import re
from contextlib import asynccontextmanager
from typing import AsyncGenerator, AsyncIterator

from google import genai

from app.adapters.outbound.llm.errors import to_llm_error
from app.domain.exceptions import LLMError
from app.domain.ports.outbound.llm_port import LLMPort

# Gemini models for other jobs, and dated or numbered copies of a listed model.
_NOT_FOR_ANSWERS = re.compile(
    r"image|banana|omni|tts|audio|live|transcribe|translate|embedding|robotics"
    r"|computer-use|decision|-\d{3}$|-\d{2}-\d{4}$|-latest$"
)


class GeminiAdapter(LLMPort):
    name = "Gemini"

    def __init__(self, api_key: str, model: str = "") -> None:
        self._api_key = api_key
        self._model = model

    @asynccontextmanager
    async def _client(self) -> AsyncIterator[genai.client.AsyncClient]:
        client = genai.Client(
            api_key=self._api_key, vertexai=False, http_options={"timeout": 120_000}
        ).aio
        try:
            yield client
        except LLMError:
            raise
        except Exception as exc:
            # The SDK raises unrelated error classes for its different APIs.
            status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
            raise to_llm_error(
                self.name,
                self._model,
                status=status if isinstance(status, int) else None,
                detail=str(exc),
            ) from None
        finally:
            await client.aclose()

    async def generate_response_stream(
        self, *, messages: list[dict[str, str]]
    ) -> AsyncGenerator[str, None]:
        async with self._client() as client:
            stream = await client.interactions.create(
                model=self._model,
                system_instruction="\n\n".join(
                    m["content"] for m in messages if m["role"] == "system"
                ),
                input=_as_one_question(messages),
                stream=True,
                # Otherwise Google keeps the question and its passages for weeks.
                store=False,
            )
            async for event in stream:
                if event.event_type == "step.delta" and event.delta.type == "text":
                    yield event.delta.text
                elif event.event_type == "error":
                    raise to_llm_error(
                        self.name,
                        self._model,
                        code=getattr(event.error, "code", None),
                    )

    async def list_models(self) -> list[str]:
        async with self._client() as client:
            found = [model async for model in await client.models.list()]
        ids = [
            (model.name or "").removeprefix("models/")
            for model in found
            if "generateContent" in (model.supported_actions or [])
        ]
        usable = [
            id for id in ids if id.startswith("gemini-") and not _is_other_job(id)
        ]
        return sorted(usable, key=_version, reverse=True)


def _is_other_job(model_id: str) -> bool:
    return _NOT_FOR_ANSWERS.search(model_id) is not None


def _version(model_id: str) -> float:
    """The newest generation has models named without a number."""
    number = re.match(r"gemini-(\d+(?:\.\d+)?)", model_id)
    return float(number.group(1)) if number else float("inf")


def _as_one_question(messages: list[dict[str, str]]) -> str:
    """Earlier turns as text in front of the question.

    Gemini accepts its own earlier turns only together with the hidden thought
    steps that came with them. Those are not kept, and an earlier answer may have
    been written by another provider's model.
    """
    *earlier, question = [m for m in messages if m["role"] != "system"]
    if not earlier:
        return question["content"]
    said = "\n\n".join(
        f"{'Question' if m['role'] == 'user' else 'Answer'}: {m['content']}"
        for m in earlier
    )
    return f"Earlier in this chat:\n\n{said}\n\nNew question: {question['content']}"
