from hypothesis import given, settings, strategies as st


@settings(max_examples=100)
@given(st.integers(), st.integers())
def test_addition_is_commutative(a: int, b: int) -> None:
    assert a + b == b + a
