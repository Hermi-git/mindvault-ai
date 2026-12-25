from __future__ import annotations


class DomainError(Exception):
    pass


class ChatSessionNotFoundError(DomainError):
    pass


class DocumentEmptyError(DomainError):
    pass


class DocumentTooLargeError(DomainError):
    pass


class UnsupportedSourceTypeError(DomainError):
    pass


class LLMError(DomainError):
    """A model could not answer. The message is written for the person asking.

    ``reason`` is "key" when a key is missing or refused, "model" when another
    model may work, and "busy" when trying again may help.
    """

    def __init__(self, message: str, *, reason: str) -> None:
        super().__init__(message)
        self.reason = reason
