"""
ustaad_ratelimit.py - per-IP sliding-window rate limit for the Ustaad AI routes.

- ``SlidingWindowLimiter`` is pure: the clock is injected, no I/O.
- ``RateLimitedRoute`` is an APIRoute class that checks the limiter before the request is parsed
  and answers 429 ``{"error": "rate_limited", "code": "too_many_requests", "retryable": true}``
  with a ``Retry-After`` header. It is used by the AI router only, so /health is exempt.
- Config: ``USTAAD_RATE_LIMIT`` (requests per 60 s, default 30).
  ``USTAAD_TRUST_PROXY=1`` makes the client IP come from the first ``X-Forwarded-For`` entry;
  only set it behind a proxy you control, otherwise clients can spoof their IP.
"""
import math
import os
import time
from collections import deque
from typing import Callable, Optional

from fastapi import Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from starlette.exceptions import HTTPException

DEFAULT_LIMIT = 30
DEFAULT_WINDOW = 60.0


class SlidingWindowLimiter:
    def __init__(self, limit: int = DEFAULT_LIMIT, window: float = DEFAULT_WINDOW,
                 clock: Callable[[], float] = time.monotonic, sweep_every: int = 256):
        if limit < 1 or window <= 0:
            raise ValueError("limit must be >= 1 and window > 0")
        self.limit = limit
        self.window = window
        self._clock = clock
        self._hits: dict[str, deque] = {}
        self._sweep_every = sweep_every
        self._calls = 0

    def allow(self, key: str) -> tuple[bool, int]:
        """Record a request for ``key`` if allowed. Returns (allowed, retry_after_seconds).

        Rejected requests are not recorded. retry_after is 0 when allowed, else >= 1.
        """
        now = self._clock()
        self._calls += 1
        if self._calls % self._sweep_every == 0:
            self._evict(now)
        q = self._hits.get(key)
        if q is None:
            q = self._hits[key] = deque()
        cutoff = now - self.window
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= self.limit:
            return False, max(1, math.ceil(q[0] + self.window - now))
        q.append(now)
        return True, 0

    def _evict(self, now: float) -> None:
        cutoff = now - self.window
        for k in [k for k, q in self._hits.items() if not q or q[-1] <= cutoff]:
            del self._hits[k]

    def tracked_keys(self) -> int:
        self._evict(self._clock())
        return len(self._hits)


def _env_limit() -> int:
    try:
        return max(1, int(os.getenv("USTAAD_RATE_LIMIT", str(DEFAULT_LIMIT))))
    except ValueError:
        return DEFAULT_LIMIT


_limiter: Optional[SlidingWindowLimiter] = None


def get_limiter() -> SlidingWindowLimiter:
    global _limiter
    if _limiter is None:
        _limiter = SlidingWindowLimiter(limit=_env_limit())
    return _limiter


def reset_limiter(limiter: Optional[SlidingWindowLimiter] = None) -> None:
    """Replace (or drop, so it is rebuilt from env on next use) the shared limiter. For tests/ops."""
    global _limiter
    _limiter = limiter


def client_ip(request: Request) -> str:
    if os.getenv("USTAAD_TRUST_PROXY") == "1":
        xff = request.headers.get("x-forwarded-for", "")
        first = xff.split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else "unknown"


def check_rate_limit(request: Request) -> Optional[JSONResponse]:
    """Return a 429 response if the client is over the limit, else None."""
    ok, retry_after = get_limiter().allow(client_ip(request))
    if ok:
        return None
    return JSONResponse(
        {"error": "rate_limited", "code": "too_many_requests", "retryable": True},
        status_code=429,
        headers={"Retry-After": str(retry_after)},
    )


class RateLimitedRoute(APIRoute):
    """Route class that applies the per-IP limit before body parsing and validation."""

    def get_route_handler(self) -> Callable:
        original = super().get_route_handler()

        async def handler(request: Request) -> Response:
            blocked = check_rate_limit(request)
            if blocked is not None:
                return blocked
            try:
                return await original(request)
            except RequestValidationError as exc:
                return _invalid(exc.errors())
            except HTTPException as exc:
                # Malformed JSON is reported by FastAPI as 400; this API uses 422 for every invalid body.
                if exc.status_code == 400:
                    return _invalid([{"loc": ["body"], "msg": "invalid request body", "type": "body_invalid"}])
                raise

        return handler


def _invalid(errors) -> JSONResponse:
    """422 with only loc/msg/type. Never echoes the submitted input (may be non-UTF-8 or large)."""
    safe = [{"loc": [str(p) for p in e.get("loc", ())], "msg": str(e.get("msg", "")), "type": str(e.get("type", ""))}
            for e in errors]
    return JSONResponse({"detail": safe}, status_code=422)
