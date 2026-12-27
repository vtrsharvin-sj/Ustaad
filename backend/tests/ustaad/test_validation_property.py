"""
Feature: ustaad-learning-platform, Property 30: Backend rejects invalid input without server errors

For any request body with a wrong type, an over-length field or a language outside
en-IN / hi-IN / ta-IN, every /api/ustaad/* AI route responds 422, never 5xx, and never calls Sarvam.

**Validates: Requirements 22.2, 22.3**
"""
import json
import os

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from hypothesis import HealthCheck, given, settings, strategies as st

from app.api.routes import ustaad, ustaad_ratelimit

ALLOWED_LANGS = {"en-IN", "hi-IN", "ta-IN"}
sarvam_calls: list[httpx.Request] = []


def _handler(request: httpx.Request):
    sarvam_calls.append(request)
    return httpx.Response(200, json={"choices": [{"message": {"content": "x"}}]})


def _fresh_client() -> TestClient:
    """Fresh high-limit limiter and a counting mock transport. No real network."""
    os.environ["USTAAD_RATE_LIMIT"] = "100000"
    ustaad_ratelimit.reset_limiter(None)
    sarvam_calls.clear()
    ustaad.KEY = "test-key-123"
    ustaad._TRANSPORT = httpx.MockTransport(_handler)
    app = FastAPI()
    app.include_router(ustaad.router, prefix="/api/ustaad")
    return TestClient(app, raise_server_exceptions=True)


# ── strategies ──────────────────────────────────────────────────────────────
safe_text = st.text(alphabet=st.characters(blacklist_categories=("Cs",)), max_size=20)
bad_lang = st.one_of(
    st.text(alphabet=st.characters(blacklist_categories=("Cs",)), max_size=12).filter(lambda s: s not in ALLOWED_LANGS),
    st.sampled_from(["en", "EN-IN", "en-in", "fr-FR", "hi", "ta-in", " en-IN", "en-IN "]),
    st.integers(), st.none(), st.booleans(), st.lists(st.integers(), max_size=2),
)
wrong_type = st.one_of(st.integers(), st.floats(allow_nan=False, allow_infinity=False), st.booleans(),
                       st.none(), st.lists(st.integers(), max_size=3), st.dictionaries(st.text(max_size=3), st.integers(), max_size=2))
wrong_type_not_none = wrong_type.filter(lambda v: v is not None)


def long_text(limit: int):
    return st.integers(min_value=limit + 1, max_value=limit + 300).map(lambda n: "a" * n)


CHAT_KEYS = set(ustaad.ChatContext.model_fields)


def _chat(**over):
    return {"message": "hi", "lang": "en-IN", **over}


chat_bodies = st.one_of(
    wrong_type.map(lambda v: _chat(message=v)),
    st.just(_chat(message="")),
    long_text(2000).map(lambda v: _chat(message=v)),
    bad_lang.map(lambda v: _chat(lang=v)),
    st.just({"lang": "en-IN"}),                                        # missing message
    st.text(min_size=1, max_size=8).filter(lambda k: k not in ("message", "lang", "context"))
      .map(lambda k: _chat(**{k: 1})),                                 # extra field
    wrong_type_not_none.filter(lambda v: not isinstance(v, dict)).map(lambda v: _chat(context=v)),               # context wrong type
    st.text(min_size=1, max_size=8).filter(lambda k: k not in CHAT_KEYS).map(lambda k: _chat(context={k: 1})),
    wrong_type_not_none.filter(lambda v: not isinstance(v, list)).map(lambda v: _chat(context={"components": v})),
    long_text(60).map(lambda v: _chat(context={"board": v})),
    long_text(200).map(lambda v: _chat(context={"lesson_title": v})),
)
tts_bodies = st.one_of(
    wrong_type.map(lambda v: {"text": v, "lang": "en-IN"}),
    st.just({"text": "", "lang": "en-IN"}),
    long_text(500).map(lambda v: {"text": v, "lang": "en-IN"}),
    bad_lang.map(lambda v: {"text": "hi", "lang": v}),
    st.just({"lang": "en-IN"}),
    st.just({"text": "hi", "extra": 1}),
)
translate_bodies = st.one_of(
    wrong_type.map(lambda v: {"text": v, "target_lang": "hi-IN"}),
    st.just({"text": "", "target_lang": "hi-IN"}),
    long_text(1500).map(lambda v: {"text": v, "target_lang": "hi-IN"}),
    bad_lang.map(lambda v: {"text": "hi", "target_lang": v}),
    st.just({"target_lang": "hi-IN"}),
    st.just({"text": "hi", "lang": "hi-IN"}),                          # unknown field
)
quiz_bodies = st.one_of(
    long_text(1500).map(lambda v: {"question": v}),
    long_text(500).map(lambda v: {"answer": v}),
    wrong_type.map(lambda v: {"question": v}),
    wrong_type.map(lambda v: {"answer": v}),
    wrong_type_not_none.filter(lambda v: not isinstance(v, list)).map(lambda v: {"expected_keywords": v}),
    st.integers(min_value=21, max_value=40).map(lambda n: {"answer": "x", "expected_keywords": ["k"] * n}),
    long_text(40).map(lambda v: {"answer": "x", "expected_keywords": [v]}),
    st.lists(st.integers(), min_size=1, max_size=3).map(lambda v: {"answer": "x", "expected_keywords": v}),
    st.just({"answer": "x", "extra": 1}),
)

JSON_ROUTES = {
    "chat": chat_bodies, "tts": tts_bodies, "translate": translate_bodies, "score-quiz": quiz_bodies,
}
route_and_body = st.one_of(*[st.tuples(st.just(r), b) for r, b in JSON_ROUTES.items()])


def _is_json_object(raw: bytes) -> bool:
    try:
        return isinstance(json.loads(raw), dict)
    except Exception:
        return False


non_json = st.binary(max_size=64).filter(lambda b: not _is_json_object(b))

SETTINGS = settings(max_examples=150, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture])


@SETTINGS
@given(rb=route_and_body)
def test_invalid_json_bodies_get_422_and_no_upstream_call(rb):
    route, body = rb
    client = _fresh_client()
    r = client.post(f"/api/ustaad/{route}", json=body)
    assert r.status_code == 422, (route, body if len(json.dumps(body)) < 300 else "<long>", r.status_code)
    assert not sarvam_calls


@SETTINGS
@given(route=st.sampled_from(sorted(JSON_ROUTES)), raw=non_json,
       ctype=st.sampled_from(["application/json", "text/plain", "application/octet-stream"]))
def test_non_json_bodies_get_422_and_no_upstream_call(route, raw, ctype):
    client = _fresh_client()
    r = client.post(f"/api/ustaad/{route}", content=raw, headers={"content-type": ctype})
    assert 400 <= r.status_code < 500 and r.status_code == 422
    assert not sarvam_calls


@SETTINGS
@given(lang=bad_lang.filter(lambda v: isinstance(v, str) and v != ""))
def test_stt_invalid_lang_gets_422_and_no_upstream_call(lang):
    client = _fresh_client()
    r = client.post("/api/ustaad/stt", files={"audio": ("mic.webm", b"abc", "audio/webm")}, data={"lang": lang})
    assert r.status_code == 422
    assert not sarvam_calls


@SETTINGS
@given(data=st.dictionaries(st.sampled_from(["lang", "other"]), st.just("en-IN"), max_size=2))
def test_stt_missing_audio_gets_422_and_no_upstream_call(data):
    client = _fresh_client()
    r = client.post("/api/ustaad/stt", data=data)
    assert r.status_code == 422
    assert not sarvam_calls
