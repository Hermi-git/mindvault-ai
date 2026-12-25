"""One wording for the failures of every model provider."""

from __future__ import annotations

import logging

from app.domain.exceptions import LLMError

logger = logging.getLogger(__name__)


def to_llm_error(
    provider: str,
    model: str,
    *,
    status: int | None = None,
    code: str | None = None,
    detail: str = "",
) -> LLMError:
    # Provider messages can quote part of a key, so they are never logged.
    logger.warning(
        "%s failed: model=%s status=%s code=%s", provider, model or "-", status, code
    )
    if status in (401, 403) or "API_KEY_INVALID" in detail or "API key" in detail:
        return LLMError(
            f"{provider} refused the API key. Check that it is complete and "
            "allowed to use this model.",
            reason="key",
        )
    if code == "insufficient_quota":
        return LLMError(
            f"The {provider} account behind this key has no credit left.",
            reason="key",
        )
    if status == 429 or code == "rate_limit_exceeded":
        return LLMError(
            f"{provider} says this key has reached its limit. Wait a little, or "
            "choose another model.",
            reason="busy",
        )
    if status in (400, 404):
        return LLMError(
            f"{provider} could not answer with {model}. Choose another model.",
            reason="model",
        )
    return LLMError(
        f"{provider} isn't answering right now. Try again in a moment.",
        reason="busy",
    )
