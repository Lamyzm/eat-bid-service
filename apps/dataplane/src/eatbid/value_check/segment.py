"""모듈 책임: 업체 재생 성적에서 값 모델 V6(묶음별 B0)의 공고마다 배수를 실험실 동결본과 같은 연산 순서로 고른다(ADR 0122·0123).

V6의 고객 값 계산은 서버 `segment-position-pick.ts`가 소유한다. 성적은 B0·K2 재생과 같은 시장 배열 위에서 매겨야 같은 공고 집합의
숫자가 되므로(ADR 0123 결정 1) 이 모듈이 같은 정의를 Python으로 둔다. 두 구현은 같은 실험실 fixture(서버
`domain/__fixtures__/segment-position-pick-lab.json`)로 각자 시험해 묶는다 — 한쪽 계산이 바뀌면 그쪽 시험이 깨진다.
상수는 서버 `segment-position-pick-table.ts`와 같다. 손으로 고치지 않고, 바꾸려면 새 판과 실험실 재채점이 함께 있어야 한다.

연산 순서는 실험실 `methods_segment.make_nested_method`·`shelf/features.firm_round_curves`를 그대로 따른다. 같은 기대의 격자 두 칸은
낮은 배수를 고르는데, 덧셈 순서가 다르면 마지막 자리 차이로 다른 칸이 이길 수 있다.
"""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.features import expected_participants
from eatbid.learned_pick.grid import GRID, GRID_CDF, GRID_I8, MINIMUM_ROUNDS
from eatbid.learned_pick.market import PastMarket
from eatbid.value_check.replay import b0_memory_rows

# 서버 `SEGMENT_POSITION_PICK.version`과 같은 판이다. 성적 줄의 모델 판으로 남긴다.
V6_MODEL_VERSION = "v6-2026-12-05"
# 기초금액 대역 경계(원)와 예상 참여 수 대역 경계(곳)다. 경계 값은 위 대역에 든다(numpy digitize, right=False).
BASE_AMOUNT_EDGES_WON: tuple[int, ...] = (
    2_000_000,
    3_000_000,
    5_000_000,
    10_000_000,
    20_000_000,
)
EXPECTED_PARTICIPANT_EDGES: tuple[float, ...] = (5.0, 15.0, 30.0, 60.0, 100.0)
OUTER_SHRINKAGE = 30.0
INNER_SHRINKAGE = 30.0
# 기초금액을 모르는 공고의 대역이다. 가장 낮은 대역으로 떨어뜨리지 않고 따로 모은다(실험실 '?').
UNKNOWN_BASE_BAND = -1

_LABEL_COLUMNS = (
    "purchaser_organization_id",
    "eligibility_area",
    "location_sido",
    "location_sigungu",
)


def competitor_curves(
    market: PastMarket, firm: int, rows: npt.NDArray[np.int64]
) -> npt.NDArray[np.float64]:
    """지난 공고마다 업체 투찰을 모두 뺀 격자 곡선 F(x) − F(x보다 엄격히 낮은 경쟁 최댓값), 모양 (공고 수, 241).

    B0 재생의 `pair_curves_for_firm`(업체 점프를 옮기는 항등식)과 뜻은 같지만, V6 실험실은 업체 줄을 먼저 지우고 더했다. 마지막
    비트까지 같으려고 그 순서를 쓴다.
    """
    rows = np.asarray(rows, dtype=np.int64)
    n = len(rows)
    size = len(GRID)
    if n == 0:
        return np.zeros((0, size))
    starts = market.int_column("bid_start")[rows]
    ends = market.int_column("bid_end")[rows]
    lens = ends - starts
    total = int(lens.sum())
    if total == 0:
        return np.tile(GRID_CDF, (n, 1))
    pos = np.repeat(starts, lens) + (
        np.arange(total) - np.repeat(np.cumsum(lens) - lens, lens)
    )
    rid = np.repeat(np.arange(n), lens)
    values = np.asarray(market.bids["value_i"], dtype=np.int64)[pos]
    fs = np.asarray(market.bids["Fv"], dtype=np.float64)[pos]
    party = np.asarray(market.bids["party"], dtype=np.int64)[pos]
    keep = party != firm
    values, fs, rid = values[keep], fs[keep], rid[keep]
    prev = np.r_[0.0, fs[:-1]]
    if len(rid):
        prev[np.r_[True, rid[1:] != rid[:-1]]] = 0.0
    k = np.searchsorted(GRID_I8, values, side="right")
    flat = np.bincount(
        rid * (size + 1) + k, weights=fs - prev, minlength=n * (size + 1)
    ).reshape(n, size + 1)
    return GRID_CDF[None, :] - np.cumsum(flat, axis=1)[:, :size]


def base_bands(amounts: npt.ArrayLike) -> npt.NDArray[np.int64]:
    """기초금액(원) → 대역 번호(0부터). 모르는 금액(NaN)은 `UNKNOWN_BASE_BAND`다."""
    values = np.asarray(amounts, dtype=np.float64)
    bands = np.digitize(np.nan_to_num(values, nan=0.0), BASE_AMOUNT_EDGES_WON)
    return np.where(np.isfinite(values), bands, UNKNOWN_BASE_BAND).astype(np.int64)


def participant_bands(expected: npt.ArrayLike) -> npt.NDArray[np.int64]:
    return np.digitize(
        np.asarray(expected, dtype=np.float64), EXPECTED_PARTICIPANT_EDGES
    ).astype(np.int64)


def segment_multiples(
    curves: npt.NDArray[np.float64],
    past_base: npt.NDArray[np.int64],
    past_participants: npt.NDArray[np.int64],
    target_base: npt.NDArray[np.int64],
    target_participants: npt.NDArray[np.int64],
) -> npt.NDArray[np.int64]:
    """대상 공고마다 V6 배수(0.0001 단위 정수)를 고른다.

    칸 곡선 = Σ(칸 공고 곡선) + 30 × 대역 평균, 대역 평균 = (Σ 대역 공고 곡선 + 30 × 업체 평균) ÷ (대역 공고 수 + 30).
    """
    if len(curves) == 0:
        raise ValueError("V6는 업체 지난 공고가 있어야 고를 수 있다")
    mean_all = curves.sum(0) / len(curves)
    values = np.empty(len(target_base), dtype=np.int64)
    for outer in np.unique(target_base):
        in_outer = past_base == outer
        outer_mean = (curves[in_outer].sum(0) + OUTER_SHRINKAGE * mean_all) / (
            in_outer.sum() + OUTER_SHRINKAGE
        )
        for inner in np.unique(target_participants[target_base == outer]):
            in_cell = in_outer & (past_participants == inner)
            curve = curves[in_cell].sum(0) + INNER_SHRINKAGE * outer_mean
            chosen = (target_base == outer) & (target_participants == inner)
            values[chosen] = GRID[int(np.argmax(curve))]
    return values


def _label_columns(
    market: PastMarket, rows: npt.NDArray[np.int64]
) -> dict[str, npt.NDArray[np.generic]]:
    return {name: np.asarray(market.column(name))[rows] for name in _LABEL_COLUMNS}


def v6_pick(
    market: PastMarket, firm: int, month_index: int, targets: Sequence[int]
) -> list[int] | None:
    """개찰 달 M의 재생 대상(시장 칸 번호)마다 V6 배수다. 기억이 B0 문턱(70)보다 적으면 None이다(서버 `firm-rounds-below-minimum`).

    예상 참여 수는 K2 특징과 같은 시장 집계(대상 달 앞 석 달 하한 90% 공고, 기관 → 참가제한지역 → 시군구 → 전체, 5건 문턱)다.
    지난 공고에도 같은 표를 쓴다(실험실과 같다).
    """
    rows = b0_memory_rows(market, firm, month_index)
    if len(rows) < MINIMUM_ROUNDS:
        return None
    target_rows = np.asarray(list(targets), dtype=np.int64)
    curves = competitor_curves(market, firm, rows)
    base_amount = np.asarray(market.column("base_amount"), dtype=np.float64)
    past_expected = expected_participants(
        market, month_index, _label_columns(market, rows)
    )
    target_expected = expected_participants(
        market, month_index, _label_columns(market, target_rows)
    )
    picked = segment_multiples(
        curves,
        base_bands(base_amount[rows]),
        participant_bands(past_expected),
        base_bands(base_amount[target_rows]),
        participant_bands(target_expected),
    )
    return [int(value) for value in picked]
