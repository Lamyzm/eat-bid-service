"""모듈 책임: 학습 맞춤이 값을 고르는 격자(배수 0.9800~1.0040, 0.0001 간격)와 예정가격 누적분포 F를 연구·서버와 같은 식으로 둔다.

배수는 하한 기준 배수(투찰 ÷ (기초금액 × 하한율))이고 예정 ÷ 기초와 같은 축이다. 격자·창·최소 공고 수는 서버
`market-position-pick-table.ts`가 권위이고 `tests/learned_pick/test_grid.py`가 같은지 지킨다. F의 연산 순서는 서버
`cumulativeAt`과 연구 채점대 `F`를 그대로 따른다 — 같은 식이라도 순서가 다르면 마지막 비트가 갈려 고른 칸이 바뀔 수 있다.
"""

from __future__ import annotations

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.planned_ratio_distribution import (
    CUMULATIVE_PARTS_PER_MILLION,
    FIRST_KNOT_TEN_THOUSANDTHS,
)

GRID_FIRST = 9800
GRID_LAST = 10040
WINDOW_MONTHS = 3
MINIMUM_ROUNDS = 70
FLOOR_RATE_PERCENT = 90

# 0.0001 단위 정수 배수다. 241칸.
GRID: npt.NDArray[np.int64] = np.arange(GRID_FIRST, GRID_LAST + 1, dtype=np.int64)
# 1e-8 단위. 투찰 배수(`value_i`)와 같은 단위라 정수 비교로 칸을 찾는다.
GRID_I8: npt.NDArray[np.int64] = GRID * 10000
GRID_SIZE = len(GRID)

_PARTS = np.array(CUMULATIVE_PARTS_PER_MILLION, dtype=np.float64)


def cumulative(x: npt.ArrayLike) -> npt.NDArray[np.float64]:
    """예정 ÷ 기초 누적분포 F(x)의 벡터판. 매듭 사이는 선형이고 양 끝 밖은 끝 값이다."""
    values = np.asarray(x, dtype=np.float64)
    position = values * 10000 - FIRST_KNOT_TEN_THOUSANDTHS
    last = len(_PARTS) - 1
    knot = np.clip(np.floor(position), 0, last - 1).astype(np.int64)
    fraction = position - knot
    mid = (_PARTS[knot] + fraction * (_PARTS[knot + 1] - _PARTS[knot])) / 1e6
    return np.where(
        position <= 0,
        _PARTS[0] / 1e6,
        np.where(position >= last, _PARTS[last] / 1e6, mid),
    )


GRID_CDF: npt.NDArray[np.float64] = cumulative(GRID / 10000)
