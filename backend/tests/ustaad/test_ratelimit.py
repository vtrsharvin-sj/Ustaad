"""Rate limiter unit tests and route-level tests. No network calls."""
import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes import ustaad, ustaad_ratelimit as rl
from app.api.routes.ustaad_ratelimit import SlidingWindowLimiter


class FakeClock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def test_31st_request_in_window_denied_with_retry_after():
    clock = FakeClock()
    lim = SlidingWindowLimiter(30, 60, clock)
    for _ in range(30):
        assert lim.allow("a") == (True, 0)
    ok, retry = lim.allow("a")
    assert ok is False and retry > 0


def test_window_slides():
    clock = FakeClock()
    lim = SlidingWindowLimiter(2, 60, clock)
    assert lim.allow("a")[0]
    clock.t += 30
    assert lim.allow("a")[0]
    assert lim.allow("a") == (False, 30)
    clock.t += 30  # first hit now leaves the window
    assert lim.allow("a")[0]
    assert not lim.allow("a")[0]


def test_keys_are_independent():
    lim = SlidingWindowLimiter(1, 60, FakeClock())
    assert lim.allow("a")[0]
    assert not lim.allow("a")[0]
    assert lim.allow("b")[0]


def test_idle_keys_are_evicted():
    clock = FakeClock()
    lim = SlidingWindowLimiter(5, 60, clock, sweep_every=1)
    for i in range(100):
        lim.allow(f"ip{i}")
    clock.t += 61
    lim.allow("fresh")
    assert lim.tracked_keys() == 1


def _client(monkeypatch, limiter):
    rl.reset_limiter(limiter)
    monkeypatch.setattr(ustaad, "KEY", "")  # no key: routes answer locally, no Sarvam call
    monkeypatch.setattr(ustaad, "_TRANSPORT", httpx.MockTransport(lambda r: httpx.Response(500)))
    app = FastAPI()
    app.include_router(ustaad.router, prefix="/api/ustaad")
    return TestClient(app)


def test_route_level_429_and_health_exempt(monkeypatch):
    c = _client(monkeypatch, SlidingWindowLimiter(3, 60, FakeClock()))
    for _ in range(3):
        assert c.post("/api/ustaad/tts", json={"text": "hi"}).status_code == 503
    r = c.post("/api/ustaad/tts", json={"text": "hi"})
    assert r.status_code == 429
    assert r.json() == {"error": "rate_limited", "code": "too_many_requests", "retryable": True}
    assert int(r.headers["retry-after"]) > 0
    for _ in range(10):
        assert c.get("/api/ustaad/health").status_code == 200


def test_limit_is_shared_across_ai_routes_and_counts_invalid_bodies(monkeypatch):
    c = _client(monkeypatch, SlidingWindowLimiter(2, 60, FakeClock()))
    assert c.post("/api/ustaad/chat", json={}).status_code == 422
    assert c.post("/api/ustaad/translate", json={"text": "x"}).status_code == 503
    for path in ("chat", "stt", "tts", "translate", "score-quiz"):
        assert c.post(f"/api/ustaad/{path}", json={}).status_code == 429


def test_xff_ignored_by_default_and_used_with_trust_proxy(monkeypatch):
    c = _client(monkeypatch, SlidingWindowLimiter(1, 60, FakeClock()))
    body = {"text": "hi"}
    assert c.post("/api/ustaad/tts", json=body, headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 503
    # spoofed header does not give a fresh quota
    assert c.post("/api/ustaad/tts", json=body, headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 429

    monkeypatch.setenv("USTAAD_TRUST_PROXY", "1")
    assert c.post("/api/ustaad/tts", json=body, headers={"X-Forwarded-For": "3.3.3.3, 9.9.9.9"}).status_code == 503
    assert c.post("/api/ustaad/tts", json=body, headers={"X-Forwarded-For": "3.3.3.3"}).status_code == 429
    assert c.post("/api/ustaad/tts", json=body, headers={"X-Forwarded-For": "4.4.4.4"}).status_code == 503


def test_env_limit_configures_default_limiter(monkeypatch):
    monkeypatch.setenv("USTAAD_RATE_LIMIT", "2")
    rl.reset_limiter(None)
    assert rl.get_limiter().limit == 2
    monkeypatch.setenv("USTAAD_RATE_LIMIT", "garbage")
    rl.reset_limiter(None)
    assert rl.get_limiter().limit == 30
