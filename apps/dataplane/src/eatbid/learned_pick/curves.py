"""모듈 책임: 지난 공고마다 한 업체의 투찰을 뺀 241칸 자리 곡선(격자 값 x의 F(x) − F(x보다 엄격히 낮은 경쟁 최댓값))을 만든다.

연구 `learnkit.pair_curves_for_firm`과 같은 항등식을 같은 numpy 연산 순서로 쓴다. 공고의 전체 투찰 점프 d_i = F(v_i) −
F(v_{i−1})에서 그 업체 줄의 점프를 같은 공고의 다음 다른 업체 줄 칸으로 옮기면(다음 줄이 없으면 버린다) 업체를 뺀 곡선이
된다. 연속한 자기 줄은 한 덩어리로 옮겨져 정확하다. 곡선은 모형이 무게를 매겨 평균하는 기억이라, 순서가 달라 마지막
비트가 바뀌면 고른 칸이 바뀔 수 있다.
"""

from __future__ import annotations

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.grid import GRID_CDF, GRID_I8, GRID_SIZE
from eatbid.learned_pick.market import PastMarket


def concat_ranges(
    starts: npt.NDArray[np.int64], ends: npt.NDArray[np.int64]
) -> npt.NDArray[np.int64]:
    lens = ends - starts
    total = int(lens.sum())
    if total == 0:
        return np.zeros(0, dtype=np.int64)
    offsets = np.repeat(np.cumsum(lens) - lens, lens)
    return np.arange(total) - offsets + np.repeat(starts, lens)


def pair_curves_for_firm(
    market: PastMarket, firm: int, rows: npt.NDArray[np.int64]
) -> npt.NDArray[np.float64]:
    """업체 하나의 지난 공고들에서 업체를 뺀 자리 곡선 (공고 수, 241)."""
    rows = np.asarray(rows, dtype=np.int64)
    g = GRID_SIZE
    if len(rows) == 0:
        return np.zeros((0, g))
    starts = market.int_column("bid_start")[rows]
    ends = market.int_column("bid_end")[rows]
    pos = concat_ranges(starts, ends)
    rid = np.repeat(np.arange(len(rows)), ends - starts)
    values = np.asarray(market.bids["value_i"], dtype=np.int64)[pos]
    fs = np.asarray(market.bids["Fv"], dtype=np.float64)[pos]
    party = np.asarray(market.bids["party"], dtype=np.int64)[pos]
    n = len(pos)
    if n:
        first = np.r_[True, rid[1:] != rid[:-1]]
        prev = np.r_[0.0, fs[:-1]]
        prev[first] = 0.0
    else:
        prev = np.zeros(0)
    d = fs - prev
    k = np.searchsorted(GRID_I8, values, side="right")
    if n:
        run_start = np.r_[True, (rid[1:] != rid[:-1]) | (party[1:] != party[:-1])]
        run_id = np.cumsum(run_start) - 1
        run_first = np.flatnonzero(run_start)
        run_after = np.r_[run_first[1:], n]
        nxt = run_after[run_id]
        nxt_c = np.minimum(nxt, max(n - 1, 0))
        valid = (nxt < n) & (rid[nxt_c] == rid)
        knext = np.where(valid, k[nxt_c], g)
    else:
        knext = np.zeros(0, dtype=np.int64)
    flat = np.bincount(
        rid * (g + 1) + k, weights=d, minlength=len(rows) * (g + 1)
    ).reshape(len(rows), g + 1)
    own = party == firm
    if own.any():
        corr = np.bincount(
            rid[own] * (g + 1) + k[own], weights=d[own], minlength=len(rows) * (g + 1)
        )
        corr -= np.bincount(
            rid[own] * (g + 1) + knext[own],
            weights=d[own],
            minlength=len(rows) * (g + 1),
        )
        flat = flat - corr.reshape(len(rows), g + 1)
    return GRID_CDF[None, :] - np.cumsum(flat, axis=1)[:, :g]
