"""모듈 책임: 업체 하나의 지난 회차와 K2가 매긴 회차 무게로, 고른 배수 뒤에 이어 줄 값의 목록을 정한다(ADR 0148 결정 2).

첫 값은 K2가 고른 배수다. 둘째부터는 앞 값들이 이미 있다고 보고 기대 낙찰을 가장 많이 늘리는 칸을 하나씩 더한다. 이득이 같으면 낮은
칸이다. 회차마다 새 칸 x의 이득은 둘이다.

- 새 칸이 얻는 몫: F(x) − max(F(바로 아래 값), F(x보다 엄격히 낮은 경쟁 최댓값)).
- 바로 위 값이 잃는 몫: 새 칸이 그 아래에 들어서서 줄어드는 만큼.

연구 13단계(`stage13-k2-split/core.py`)의 `below_matrix`·`greedy`와 같은 식이고, 회차의 덧셈도 같은 순서로 한다. 칸을 하나 더하면 그 칸의
위아래 이웃 사이만 달라지므로 그 구간만 다시 센다.
"""

from __future__ import annotations

from bisect import bisect_left

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.curves import concat_ranges
from eatbid.learned_pick.grid import GRID_FIRST, cumulative
from eatbid.learned_pick.market import PastMarket

# 만드는 규칙의 버전이다. 개수·칸·고르는 식을 바꾸면 올린다 — 앞 build의 목록을 옮겨 적지 않고 모두 다시 만든다. 지난 공고의 목록도 이
# 버전을 재생 규칙 판에 싣고 있어 함께 다시 만든다(`value_check/replay.py`).
TICKET_RULE_VERSION = "t1"
TICKET_COUNT = 20
TICKET_LAST = 10200

# 0.0001 단위 정수 배수다. 401칸이고 앞 241칸은 K2가 고르는 격자(`grid.GRID`)와 같다.
TICKET_GRID: npt.NDArray[np.int64] = np.arange(
    GRID_FIRST, TICKET_LAST + 1, dtype=np.int64
)
TICKET_CDF: npt.NDArray[np.float64] = cumulative(TICKET_GRID / 10000)
_TICKET_I8 = TICKET_GRID * 10000
# 회차 번호와 투찰 배수(1e-8 단위 정수)를 정수 하나로 묶을 때 배수가 쓰는 자리다. 배수는 3e8을 넘지 않는다.
_VALUE_SPAN = 1 << 32


def rivals_below(
    market: PastMarket, firm: int, rows: npt.NDArray[np.int64]
) -> npt.NDArray[np.float64]:
    """(회차, 401). 회차마다 칸보다 엄격히 낮은 경쟁 투찰의 최댓값 v의 F(v)다. 그런 투찰이 없으면 0이고, 업체 자신의 투찰은 뺀다."""
    starts = market.int_column("bid_start")[rows]
    ends = market.int_column("bid_end")[rows]
    at = concat_ranges(starts, ends)
    round_of = np.repeat(np.arange(len(rows)), ends - starts)
    rival = np.asarray(market.bids["party"], dtype=np.int64)[at] != firm
    at, round_of = at[rival], round_of[rival]
    # 투찰은 회차 안에서 배수 순이라 묶은 열쇠도 오름차순이다.
    keys = (
        round_of * _VALUE_SPAN + np.asarray(market.bids["value_i"], dtype=np.int64)[at]
    )
    cells = np.arange(len(rows))[:, None] * _VALUE_SPAN + _TICKET_I8[None, :]
    last = np.searchsorted(keys, cells, side="left") - 1
    # 앞 회차의 투찰이 잡히면 이 회차에는 더 낮은 경쟁이 없는 것이다. 맨 앞(−1)은 덧붙인 0을 읽는다.
    owner = np.append(round_of, -1)[last]
    fv = np.append(np.asarray(market.bids["Fv"], dtype=np.float64)[at], 0.0)[last]
    return np.where(owner == np.arange(len(rows))[:, None], fv, 0.0)


def _over_rounds(weighted: npt.NDArray[np.float64]) -> npt.NDArray[np.float64]:
    # 회차를 앞에서부터 하나씩 더한다. 연구의 순차 덧셈과 마지막 비트까지 같아야 이득이 거의 같은 칸에서 다른 칸을 고르지 않는다.
    # `reduce`는 행 순서(C) 배열의 폭이 두 칸 이상이면 회차를 차례로 더하고 `accumulate`보다 빠르다. 폭이 한 칸이거나 열 순서 배열이면 짝지어
    # 더하는 길로 바뀐다. 여기로 오는 배열은 모두 행 순서다.
    if weighted.shape[1] == 1:
        return np.add.accumulate(weighted, axis=0)[-1]
    return np.add.reduce(weighted, axis=0)


def ticket_multiples(
    below: npt.NDArray[np.float64], weights: npt.NDArray[np.float64], first: int
) -> tuple[int, ...]:
    """`first` 배수로 시작하는 값 `TICKET_COUNT`개(0.0001 단위). `weights`는 회차마다의 무게이고 합이 1이다."""
    n_cells = len(TICKET_CDF)
    weight = weights[:, None]
    total = _over_rounds(weight)
    # 칸마다 세 합을 들고 있다가 바뀐 구간만 고친다. taken: 새 칸이 얻지 못하는 몫, upper_*: 바로 위 값이 지금과 새 칸 뒤에 얻지 못하는 몫.
    taken = np.zeros(n_cells)
    upper_now, upper_after = np.zeros(n_cells), np.zeros(n_cells)
    cell = first - GRID_FIRST
    # 첫 값 아래에는 아직 아무 값도 없다. 그 뒤로 칸을 더해도 아래 이웃이 바뀌지 않는 구간은 다시 세지 않는다.
    taken[:cell] = _over_rounds(weight * below[:, :cell])
    picked = [cell]
    placed: list[int] = []
    while len(picked) < TICKET_COUNT:
        at = bisect_left(placed, cell)
        low = placed[at - 1] if at else None
        high = placed[at] if at < len(placed) else None
        placed.insert(at, cell)
        # 새 칸 아래: 바로 위 값이 새 칸으로 바뀐다.
        start = 0 if low is None else low + 1
        floor = 0.0 if low is None else TICKET_CDF[low]
        rivals = below[:, cell : cell + 1]
        upper_now[start:cell] = _over_rounds(weight * np.maximum(rivals, floor))
        upper_after[start:cell] = _over_rounds(
            weight * np.maximum(rivals, TICKET_CDF[start:cell])
        )
        # 새 칸 위: 바로 아래 값이 새 칸으로 바뀐다.
        end = n_cells if high is None else high
        own = TICKET_CDF[cell]
        taken[cell + 1 : end] = _over_rounds(
            weight * np.maximum(below[:, cell + 1 : end], own)
        )
        if high is not None:
            upper_now[cell + 1 : high] = _over_rounds(
                weight * np.maximum(below[:, high : high + 1], own)
            )
        gain = total * TICKET_CDF - taken
        top = placed[-1]
        gain[:top] += upper_now[:top] - upper_after[:top]
        gain[placed] = -np.inf
        cell = int(np.argmax(gain))  # 같으면 낮은 칸
        picked.append(cell)
    return tuple(int(TICKET_GRID[c]) for c in picked)
