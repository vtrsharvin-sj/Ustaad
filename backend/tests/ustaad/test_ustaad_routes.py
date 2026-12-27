"""Route tests for /api/ustaad/*. Sarvam is replaced by httpx.MockTransport; no network calls."""
import base64
import json

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes import ustaad

FAKE_KEY = "test-key-123"
calls: list[httpx.Request] = []


def make_client(monkeypatch, handler, key=FAKE_KEY):
    calls.clear()

    def wrapped(request: httpx.Request):
        calls.append(request)
        return handler(request)

    monkeypatch.setattr(ustaad, "KEY", key)
    monkeypatch.setattr(ustaad, "_TRANSPORT", httpx.MockTransport(wrapped))
    app = FastAPI()
    app.include_router(ustaad.router, prefix="/api/ustaad")
    return TestClient(app, raise_server_exceptions=True)


def status_handler(status, headers=None, body=None):
    return lambda req: httpx.Response(status, headers=headers or {}, json=body or {"secret": "UPSTREAM-BODY"})


def assert_clean(resp):
    text = resp.text + json.dumps(dict(resp.headers))
    assert FAKE_KEY not in text
    assert "UPSTREAM-BODY" not in text


CHAT_OK = lambda req: httpx.Response(200, json={"choices": [{"message": {"content": "hello"}}]})


def test_health_reports_only_availability(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.get("/api/ustaad/health")
    assert r.json()["ai_available"] is True
    assert "sarvam_key_set" not in r.json()
    assert_clean(r)
    monkeypatch.setattr(ustaad, "KEY", "")
    assert c.get("/api/ustaad/health").json()["ai_available"] is False


def test_health_remembers_402_for_five_minutes_without_paid_calls(monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(ustaad, "_clock", lambda: now[0])
    c = make_client(monkeypatch, status_handler(402))
    assert c.get("/api/ustaad/health").json()["ai_available"] is True
    assert c.post("/api/ustaad/chat", json={"message": "hi"}).status_code == 503
    n = len(calls)
    j = c.get("/api/ustaad/health").json()
    assert j["ai_available"] is False and j["reason"] == "insufficient_credits"
    assert len(calls) == n  # health made no upstream call
    now[0] += 299
    assert c.get("/api/ustaad/health").json()["ai_available"] is False
    now[0] += 2  # past 5 minutes
    assert c.get("/api/ustaad/health").json()["ai_available"] is True


def test_health_clears_after_upstream_success_and_reports_not_configured(monkeypatch):
    c = make_client(monkeypatch, status_handler(402))
    c.post("/api/ustaad/chat", json={"message": "hi"})
    assert c.get("/api/ustaad/health").json()["reason"] == "insufficient_credits"
    monkeypatch.setattr(ustaad, "_TRANSPORT", httpx.MockTransport(CHAT_OK))
    assert c.post("/api/ustaad/chat", json={"message": "hi"}).status_code == 200
    assert c.get("/api/ustaad/health").json()["ai_available"] is True
    monkeypatch.setattr(ustaad, "KEY", "")
    j = c.get("/api/ustaad/health").json()
    assert j["ai_available"] is False and j["reason"] == "not_configured"


def test_chat_success_and_header(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.post("/api/ustaad/chat", json={"message": "hi", "lang": "ta-IN",
                                         "context": {"board": "Uno", "components": ["led"] * 50, "sketch": "x" * 50000}})
    assert r.status_code == 200 and r.json() == {"reply": "hello"}
    assert calls[0].headers["api-subscription-key"] == FAKE_KEY
    prompt = json.loads(calls[0].content)["messages"][0]["content"]
    assert prompt.count("led") <= 20 and "x" * 1501 not in prompt and "x" * 1500 in prompt
    assert_clean(r)


def test_chat_prompt_has_teaching_rules_and_new_context_fields(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.post("/api/ustaad/chat", json={"message": "why?", "lang": "hi-IN", "context": {
        "course": "Electronics & Arduino", "module": "Module 1: First Circuit", "lesson_title": "Topic 4: setup and loop",
        "step_heading": "Write the sketch", "step_objective": "Blink the LED", "step_type": "code",
        "board": "arduino-uno", "components": ["led1(led)"], "wires": ["uno:13->led1:A"],
        "sketch": "void setup() {}", "compile_error": "expected semicolon", "running": False,
        "mistakes": ["reversed led1"], "previous_answers": ["a resistor"], "request_kind": "why",
        "selected_code": "digitalWrite(13, HIGH);", "lang": "hi-IN"}})
    assert r.status_code == 200
    prompt = json.loads(calls[0].content)["messages"][0]["content"]
    for needle in ["Electronics & Arduino", "Module 1: First Circuit", "Write the sketch", "Blink the LED",
                   "expected semicolon", "reversed led1", "a resistor", "digitalWrite(13, HIGH);",
                   "Simulation running: False", "hi-IN", "WHY", "explicitly chose to see the solution",
                   "must never say or imply that you did", "untranslated", "```suggestion"]:
        assert needle in prompt, needle
    assert_clean(r)


def test_chat_new_context_fields_are_clipped_not_rejected(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.post("/api/ustaad/chat", json={"message": "hi", "context": {"step_objective": "y" * 5000, "selected_code": "z" * 9000}})
    assert r.status_code == 200
    prompt = json.loads(calls[0].content)["messages"][0]["content"]
    assert "y" * 501 not in prompt and "z" * 1001 not in prompt


def test_tts_success_returns_audio(monkeypatch):
    audio = b"RIFFfake"
    c = make_client(monkeypatch, lambda req: httpx.Response(200, json={"audios": [base64.b64encode(audio).decode()]}))
    r = c.post("/api/ustaad/tts", json={"text": "hello", "lang": "hi-IN"})
    assert r.status_code == 200 and r.content == audio and r.headers["content-type"] == "audio/wav"
    assert json.loads(calls[0].content)["speaker"] == "ishita_hi_conversational"


def test_translate_success(monkeypatch):
    c = make_client(monkeypatch, lambda req: httpx.Response(200, json={"translated_text": "namaste"}))
    r = c.post("/api/ustaad/translate", json={"text": "hello", "target_lang": "hi-IN"})
    assert r.json() == {"translated": "namaste"}


def test_stt_passes_real_content_type(monkeypatch):
    c = make_client(monkeypatch, lambda req: httpx.Response(200, json={"transcript": "hi there"}))
    r = c.post("/api/ustaad/stt", files={"audio": ("mic.webm", b"abc", "audio/webm;codecs=opus")},
               data={"lang": "en-IN"})
    assert r.json() == {"transcript": "hi there"}
    body = calls[0].content
    assert b"Content-Type: audio/webm" in body and b"audio/wav" not in body and b'filename="mic.webm"' in body


def test_stt_too_large_413(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.post("/api/ustaad/stt", files={"audio": ("a.wav", b"0" * (5 * 1024 * 1024 + 1), "audio/wav")})
    assert r.status_code == 413 and not calls


def test_stt_rejects_non_audio(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.post("/api/ustaad/stt", files={"audio": ("a.txt", b"abc", "text/plain")})
    assert r.status_code == 415 and not calls


def test_stt_invalid_language_422(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.post("/api/ustaad/stt", files={"audio": ("a.wav", b"abc", "audio/wav")}, data={"lang": "fr-FR"})
    assert r.status_code == 422


def test_score_quiz_prism_and_keyword_fallback(monkeypatch):
    c = make_client(monkeypatch, lambda req: httpx.Response(200, json={"answers": {"correct": {"noul": 0.9}}}))
    r = c.post("/api/ustaad/score-quiz", json={"question": "q", "answer": "resistor", "expected_keywords": ["resistor"]})
    assert r.json()["correct"] is True and r.json()["model"] == "sarvam-prism"
    c = make_client(monkeypatch, status_handler(500))
    r = c.post("/api/ustaad/score-quiz", json={"question": "q", "answer": "a resistor", "expected_keywords": ["resistor"]})
    assert r.status_code == 200 and r.json()["fallback"] is True and r.json()["correct"] is True
    assert_clean(r)


@pytest.mark.parametrize("path,body", [
    ("chat", {"message": "hi"}),
    ("tts", {"text": "hi"}),
    ("translate", {"text": "hi", "target_lang": "ta-IN"}),
])
def test_402_maps_to_insufficient_credits(monkeypatch, path, body):
    c = make_client(monkeypatch, status_handler(402))
    r = c.post(f"/api/ustaad/{path}", json=body)
    assert r.status_code == 503
    j = r.json()
    assert j["error"] == "provider_unavailable" and j["code"] == "insufficient_credits" and j["retryable"] is False
    assert_clean(r)


def test_chat_error_keeps_reply_field(monkeypatch):
    c = make_client(monkeypatch, status_handler(401))
    j = c.post("/api/ustaad/chat", json={"message": "hi"}).json()
    assert j["code"] == "auth" and isinstance(j["reply"], str) and j["reply"]


def test_429_maps_with_retry_after(monkeypatch):
    c = make_client(monkeypatch, status_handler(429, headers={"retry-after": "12"}))
    r = c.post("/api/ustaad/tts", json={"text": "hi"})
    assert r.status_code == 429 and r.headers["retry-after"] == "12"
    assert r.json()["error"] == "provider_rate_limited" and r.json()["retryable"] is True
    assert_clean(r)


def test_timeout_maps_to_504(monkeypatch):
    def boom(req):
        raise httpx.ReadTimeout("slow", request=req)
    c = make_client(monkeypatch, boom)
    r = c.post("/api/ustaad/tts", json={"text": "hi"})
    assert r.status_code == 504 and r.json() == {"error": "timeout", "code": "timeout", "retryable": True}


def test_network_error_and_5xx(monkeypatch):
    def down(req):
        raise httpx.ConnectError("no", request=req)
    r = make_client(monkeypatch, down).post("/api/ustaad/translate", json={"text": "hi"})
    assert r.status_code == 503 and r.json()["code"] == "network" and r.json()["translated"] == "hi"
    r = make_client(monkeypatch, status_handler(502)).post("/api/ustaad/tts", json={"text": "hi"})
    assert r.status_code == 503 and r.json()["code"] == "upstream_error" and r.json()["retryable"] is True


def test_missing_key_is_typed_503(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK, key="")
    for path, body in [("chat", {"message": "hi"}), ("tts", {"text": "hi"}), ("translate", {"text": "hi"})]:
        r = c.post(f"/api/ustaad/{path}", json=body)
        assert r.status_code == 503 and r.json()["code"] == "not_configured"
    assert not calls


@pytest.mark.parametrize("path,body", [
    ("chat", {"message": "hi", "lang": "fr-FR"}),
    ("chat", {"message": "x" * 2001}),
    ("chat", {"message": "hi", "extra": 1}),
    ("chat", {"message": 5}),
    ("chat", {"message": "hi", "context": {"components": "notalist"}}),
    ("tts", {"text": "x" * 501}),
    ("tts", {"text": "hi", "lang": "de-DE"}),
    ("translate", {"text": "x" * 1501}),
    ("translate", {"text": "hi", "target_lang": "en-US"}),
    ("score-quiz", {"answer": "x" * 501}),
    ("score-quiz", {"answer": "a", "expected_keywords": ["k"] * 21}),
    ("score-quiz", {"answer": "a", "expected_keywords": ["k" * 41]}),
])
def test_invalid_payloads_422(monkeypatch, path, body):
    c = make_client(monkeypatch, CHAT_OK)
    assert c.post(f"/api/ustaad/{path}", json=body).status_code == 422
    assert not calls


def test_malformed_json_is_422_not_500(monkeypatch):
    c = make_client(monkeypatch, CHAT_OK)
    r = c.post("/api/ustaad/chat", content=b"{not json", headers={"content-type": "application/json"})
    assert r.status_code == 422
