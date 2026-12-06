"""정확히 반올림한 log(`exact_log`)가 참값에 가장 가까운 float64를 내고 `np.log`의 특수값 규칙을 지키는지 본다."""

from __future__ import annotations

import math
from decimal import Context, Decimal

import numpy as np

from eatbid.learned_pick.exact_log import correctly_rounded_log

# 구현(50자리)보다 훨씬 높은 정밀도의 참값과 견준다.
_TRUTH = Context(prec=100)


def _is_nearest(x: float, y: float) -> bool:
    """y가 log(x)의 참값에 가장 가까운 float64인가. 양옆 이웃보다 참값에 멀지 않아야 한다."""
    truth = _TRUTH.ln(Decimal(x))
    gap = abs(Decimal(y) - truth)
    return all(
        gap <= abs(Decimal(neighbour) - truth)
        for neighbour in (math.nextafter(y, -math.inf), math.nextafter(y, math.inf))
    )


def test_양의_유한수는_참값에_가장_가까운_float64로_반올림한다() -> None:
    rng = np.random.default_rng(20261206)
    xs = np.concatenate(
        [
            np.exp(rng.uniform(np.log(0.05), np.log(50), 3000)),
            1 + rng.uniform(-1e-3, 1e-3, 1000),
            np.round(np.exp(rng.uniform(np.log(1e5), np.log(1e10), 1000))),
            np.array([0.5, 1.0, 2.0, 40.0, 1e6, math.e]),
        ]
    )
    ys = correctly_rounded_log(xs)
    assert ys.dtype == np.float64
    assert all(_is_nearest(x, y) for x, y in zip(xs.tolist(), ys.tolist(), strict=True))
    assert correctly_rounded_log(np.array([1.0]))[0] == 0.0


def test_특수값과_모양은_np_log와_같다() -> None:
    xs = np.array([0.0, -1.0, np.nan, np.inf, 1.0, 1.0, 3.0])
    ys = correctly_rounded_log(xs)
    with np.errstate(divide="ignore", invalid="ignore"):
        expected = np.log(xs)
    assert ys.shape == xs.shape
    assert ys[0] == -np.inf and np.isnan(ys[1]) and np.isnan(ys[2]) and ys[3] == np.inf
    assert ys[4] == ys[5] == 0.0
    assert abs(ys[6] - expected[6]) <= np.spacing(expected[6])
    assert correctly_rounded_log(np.array([], dtype=np.float64)).shape == (0,)
