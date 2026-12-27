"""Feature: ustaad-learning-platform, Property 31: Rate limiter bounds every window.

**Validates: Requirements 22.4**

Window semantics (see ustaad_ratelimit.py): an allowed request at t counts for a request at
``now`` while ``now - 60 < t <= now``; it expires exactly at ``t + 60``.
"""
from hypothesis import given, settings, strategies as st

from app.api.routes.ustaad_ratelimit import SlidingWindowLimiter

LIMIT = 30
WINDOW = 60

# Gaps in half-seconds (exact in floats). 0 = burst at one instant, 120 = exactly 60 s.
gaps = st.one_of(
    st.just(0),
    st.integers(min_value=0, max_value=10),
    st.sampled_from([119, 120, 121, 60, 240]),
    st.integers(min_value=0, max_value=300),
)


def timestamps(gap_list):
    t, out = 0.0, []
    for g in gap_list:
        t += g / 2
        out.append(t)
    return out


class Clock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


def run(times):
    clock = Clock()
    lim = SlidingWindowLimiter(limit=LIMIT, window=WINDOW, clock=clock)
    results = []
    for t in times:
        clock.now = t
        results.append(lim.allow("ip"))
    return results


@settings(max_examples=200, deadline=None)
@given(st.lists(gaps, min_size=1, max_size=200).map(timestamps))
def test_property_31_rate_limiter_bounds_every_window(times):
    results = run(times)

    allowed = []  # reference model
    for i, (t, (ok, retry)) in enumerate(zip(times, results)):
        in_window = sum(1 for a in allowed if t - WINDOW < a <= t)
        expected = in_window < LIMIT
        # (b) decision equals the reference; (c) denied requests are not counted
        assert ok == expected
        if ok:
            allowed.append(t)
            assert retry == 0
        else:
            # (d) retry_after positive, and waiting that long makes the next request allowed
            assert retry > 0
            clock = Clock()
            lim = SlidingWindowLimiter(limit=LIMIT, window=WINDOW, clock=clock)
            for tt in times[: i + 1]:
                clock.now = tt
                lim.allow("ip")
            clock.now = t + retry
            assert lim.allow("ip")[0] is True

    # (a) at most LIMIT allowed in every 60 s window
    for a in allowed:
        assert sum(1 for b in allowed if a <= b < a + WINDOW) <= LIMIT


@settings(max_examples=100, deadline=None)
@given(st.integers(min_value=0, max_value=100))
def test_property_31_boundary_exactly_window_reopens(extra):
    clock = Clock()
    lim = SlidingWindowLimiter(limit=LIMIT, window=WINDOW, clock=clock)
    clock.now = float(extra)
    assert all(lim.allow("ip")[0] for _ in range(LIMIT))
    assert lim.allow("ip")[0] is False
    clock.now = extra + WINDOW - 0.5
    assert lim.allow("ip")[0] is False
    clock.now = extra + WINDOW
    assert lim.allow("ip")[0] is True
