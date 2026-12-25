"""The real SDKs against a local server that answers as the providers document."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from app.adapters.outbound.llm.gemini_provider import GeminiAdapter
from app.adapters.outbound.llm.openai_provider import OpenAIAdapter
from app.domain.exceptions import LLMError

MESSAGES = [
    {"role": "system", "content": "Use the passages."},
    {"role": "user", "content": "How many days?"},
    {"role": "assistant", "content": "Thirty [1]."},
    {"role": "user", "content": "And for new people?"},
]


@pytest.fixture
def server(monkeypatch):
    """Set ``reply`` to (status, body); requests are kept in ``seen``."""

    class Handler(BaseHTTPRequestHandler):
        def _answer(self) -> None:
            size = int(self.headers.get("content-length") or 0)
            body = json.loads(self.rfile.read(size)) if size else None
            headers = {k.lower(): v for k, v in self.headers.items()}
            http.seen.append((self.path.split("?")[0], headers, body))
            status, reply = http.reply
            events = isinstance(reply, list)
            data = (
                "".join(f"data: {json.dumps(e)}\n\n" for e in reply)
                if events
                else json.dumps(reply)
            ).encode()
            self.send_response(status)
            kind = "text/event-stream" if events else "application/json"
            self.send_header("content-type", kind)
            self.send_header("content-length", str(len(data)))
            self.send_header("x-should-retry", "false")
            self.end_headers()
            self.wfile.write(data)

        do_GET = do_POST = _answer

        def log_message(self, *args) -> None:
            pass

    http = HTTPServer(("127.0.0.1", 0), Handler)
    http.seen = []
    threading.Thread(target=http.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{http.server_port}"
    monkeypatch.setenv("OPENAI_BASE_URL", f"{base}/v1")
    monkeypatch.setenv("GOOGLE_GEMINI_BASE_URL", base)
    yield http
    http.shutdown()
    http.server_close()


async def _write(adapter) -> str:
    stream = adapter.generate_response_stream(messages=MESSAGES)
    return "".join([part async for part in stream])


@pytest.mark.unit
async def test_openai_streams_an_answer(server) -> None:
    def delta(text: str, number: int) -> dict:
        return {
            "type": "response.output_text.delta",
            "delta": text,
            "item_id": "m",
            "output_index": 0,
            "content_index": 0,
            "logprobs": [],
            "sequence_number": number,
        }

    server.reply = (200, [delta("Twenty ", 1), delta("[2].", 2)])
    assert await _write(OpenAIAdapter("sk-mine", "gpt-6-luna")) == "Twenty [2]."
    path, headers, body = server.seen[0]
    assert path == "/v1/responses"
    assert headers["authorization"] == "Bearer sk-mine"
    assert body["instructions"] == "Use the passages."
    assert [turn["role"] for turn in body["input"]] == ["user", "assistant", "user"]
    assert body["store"] is False
    assert "temperature" not in body


@pytest.mark.unit
async def test_openai_reports_a_failure_in_the_middle(server) -> None:
    server.reply = (
        200,
        [
            {
                "type": "error",
                "code": "rate_limit_exceeded",
                "message": "slow down",
                "param": None,
                "sequence_number": 1,
            }
        ],
    )
    with pytest.raises(LLMError) as failed:
        await _write(OpenAIAdapter("sk-mine", "gpt-6-luna"))
    assert failed.value.reason == "busy"


@pytest.mark.unit
async def test_openai_lists_only_models_that_write_answers(server) -> None:
    ids = (
        "gpt-6-luna gpt-6.3-astra gpt-6.3-astra-2026-11-02 gpt-image-2.6-flare "
        "gpt-live-1.2 gpt-audio-1.5 text-embedding-3-small gpt-6-cyber gpt-transcribe"
    ).split()
    models = [
        {"id": id, "object": "model", "created": n, "owned_by": "openai"}
        for n, id in enumerate(ids)
    ]
    models.append({**models[0], "id": "gpt-4o", "shutdown_date": "2027-01-14"})
    server.reply = (200, {"object": "list", "data": models})
    assert await OpenAIAdapter("sk-mine").list_models() == [
        "gpt-6.3-astra",
        "gpt-6-luna",
    ]


@pytest.mark.unit
async def test_gemini_streams_an_answer(server) -> None:
    def delta(**fields) -> dict:
        return {"index": 1, "event_type": "step.delta", "delta": fields}

    server.reply = (
        200,
        [
            {
                "event_type": "interaction.created",
                "interaction": {
                    "id": "v1_x",
                    "status": "in_progress",
                    "object": "interaction",
                    "model": "gemini-helium",
                },
            },
            delta(type="thought_signature", signature="abcd"),
            delta(type="text", text="Twenty "),
            delta(type="text", text="[2]."),
        ],
    )
    assert await _write(GeminiAdapter("AIza-mine", "gemini-helium")) == "Twenty [2]."
    path, headers, body = server.seen[0]
    assert path.endswith("/interactions")
    assert headers["x-goog-api-key"] == "AIza-mine"
    assert body["system_instruction"] == "Use the passages."
    assert "Answer: Thirty [1]." in body["input"]
    assert body["input"].endswith("New question: And for new people?")
    assert body["store"] is False


@pytest.mark.unit
async def test_gemini_reports_a_failure_in_the_middle(server) -> None:
    error = {"code": "gateway_timeout", "message": "Deadline expired"}
    server.reply = (200, [{"event_type": "error", "error": error}])
    with pytest.raises(LLMError) as failed:
        await _write(GeminiAdapter("AIza-mine", "gemini-helium"))
    assert failed.value.reason == "busy"


@pytest.mark.unit
async def test_gemini_lists_only_models_that_write_answers(server) -> None:
    ids = (
        "gemini-3.8-flash gemini-4-carbon gemini-helium gemini-nano-banana-3 "
        "gemini-live-1 gemini-3.8-flash-tts gemini-embedding-2 gemma-4-31b-it "
        "gemini-2.5-flash-preview-09-2025 gemini-robotics-er-2-preview"
    ).split()
    server.reply = (
        200,
        {
            "models": [
                {
                    "name": f"models/{id}",
                    "supportedGenerationMethods": ["generateContent"],
                }
                for id in ids
            ]
        },
    )
    assert await GeminiAdapter("AIza-mine").list_models() == [
        "gemini-helium",
        "gemini-4-carbon",
        "gemini-3.8-flash",
    ]


_BAD_GEMINI_KEY = {
    "error": {
        "code": 400,
        "message": "API key not valid. Please pass a valid API key.",
        "status": "INVALID_ARGUMENT",
        "details": [{"reason": "API_KEY_INVALID"}],
    }
}
_BAD_OPENAI_KEY = {
    "error": {"message": "Incorrect API key: sk-se***ret", "code": "invalid_api_key"}
}
_NO_CREDIT = {"error": {"message": "No quota", "code": "insufficient_quota"}}
_UNKNOWN = {"error": {"message": "No such model", "code": "not_found"}}


@pytest.mark.unit
@pytest.mark.parametrize(
    ("adapter", "status", "reply", "reason"),
    [
        (OpenAIAdapter, 401, _BAD_OPENAI_KEY, "key"),
        (OpenAIAdapter, 429, _NO_CREDIT, "key"),
        (OpenAIAdapter, 404, _UNKNOWN, "model"),
        (GeminiAdapter, 400, _BAD_GEMINI_KEY, "key"),
        (GeminiAdapter, 404, _UNKNOWN, "model"),
    ],
)
async def test_failures_are_explained_without_leaking(
    server, caplog, adapter, status, reply, reason
) -> None:
    server.reply = (status, reply)
    with pytest.raises(LLMError) as failed:
        await _write(adapter("key-secret", "some-model"))
    assert failed.value.reason == reason
    if reason == "key":
        with pytest.raises(LLMError) as failed:
            await adapter("key-secret").list_models()
        assert failed.value.reason == "key"
    assert "sk-se" not in str(failed.value) + caplog.text
    assert "key-secret" not in str(failed.value) + caplog.text
