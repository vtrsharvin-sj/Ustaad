import sys
from pathlib import Path

import pytest

BACKEND = str(Path(__file__).resolve().parents[2])
if BACKEND not in sys.path:
    sys.path.insert(0, BACKEND)


@pytest.fixture(autouse=True)
def _fresh_rate_limiter(monkeypatch):
    """Each test starts with an empty, env-configured limiter and no proxy trust."""
    from app.api.routes import ustaad_ratelimit
    monkeypatch.delenv("USTAAD_TRUST_PROXY", raising=False)
    monkeypatch.delenv("USTAAD_RATE_LIMIT", raising=False)
    from app.api.routes import ustaad
    ustaad._note_upstream_ok()
    ustaad_ratelimit.reset_limiter(None)
    yield
    ustaad._note_upstream_ok()
    ustaad_ratelimit.reset_limiter(None)
