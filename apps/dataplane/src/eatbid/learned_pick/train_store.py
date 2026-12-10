"""모듈 책임: 학습 맞춤 학습(#284)이 읽는 창고, 곧 모든 (업체, 지난 공고) 짝의 업체 뺀 자리 곡선과 공고 특징을 연구 `build_store.py`·`shelf/store.py`와 같은 정의·같은 순서로 만든다.

연구 창고와 같아야 하는 것:
- 곡선은 `learnkit.all_pair_curves`의 항등식(공고 전체 점프에서 그 업체 줄의 점프를 다음 다른 업체 줄 칸으로 옮긴다)으로 만들고
  float16으로 내려 둔다. 연구는 float16 창고로 배우고 검증했다 — float64로 두면 같은 자료에서 다른 걸음·다른 λ가 고를 수 있다.
- 짝은 (업체, 개찰 달, 공고 칸) 순이다. 학습 단위의 기억은 이 순서의 연속 구간이고, 무작위로 고를 줄 번호도 이 순서에 매인다.
- 학습 단위 (업체 f, 달 k): 기억 = f가 k−3~k−1달에 넣은 하한 90% 공고, 대상 = f가 k달에 넣은 공고. 기억이 70건 이상일 때만 단위다.

연구는 하한 88% 공고를 함께 든 PastView에서 칸 번호를 매겼고 운영 `PastMarket`은 90%만 든다. 칸 번호 자체는 달라도 같은 (달, 공고)
순서라 정렬·구간·무작위 고르기는 같은 줄을 가리킨다.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.curves import concat_ranges
from eatbid.learned_pick.features import past_round_features
from eatbid.learned_pick.grid import (
    GRID_CDF,
    GRID_I8,
    GRID_SIZE,
    MINIMUM_ROUNDS,
    WINDOW_MONTHS,
)
from eatbid.learned_pick.market import PastMarket
from eatbid.learned_pick.overlap import OverlapIndex

# 공고를 이만큼씩 묶어 곡선을 만든다(연구 `all_pair_curves`의 chunk). 공고마다 따로 계산되므로 값에는 영향이 없고 메모리만 정한다.
CURVE_CHUNK_ROUNDS = 4000
# 학습 모형이 읽는 공고 특징이다(연구 `shelf/attn.py` MEM_KEYS에서 달을 뺀 것). 달은 창고의 개찰 달에서 따로 붙인다.
ROUND_FEATURE_KEYS = (
    "org",
    "area",
    "sgg",
    "award",
    "ppm",
    "item",
    "weekday",
    "logbase",
    "hour",
    "lead",
    "log_expn",
    "base_ratio",
    "log_nbids",
)


@dataclass(frozen=True, slots=True)
class TrainingUnit:
    """학습 단위 하나. 기억·대상은 창고 줄 번호의 반열린 구간이다."""

    firm: int
    memory_start: int
    memory_end: int
    target_start: int
    target_end: int


def _pair_curves(
    market: PastMarket, rows: npt.NDArray[np.int64]
) -> tuple[
    npt.NDArray[np.int64],
    npt.NDArray[np.int64],
    npt.NDArray[np.float16],
]:
    """공고 칸 묶음의 모든 (업체 ≥ 0, 공고) 짝과 그 업체 뺀 자리 곡선(float16). 연구 `all_pair_curves` 한 묶음과 같은 연산이다."""
    g = GRID_SIZE
    starts = market.int_column("bid_start")[rows]
    ends = market.int_column("bid_end")[rows]
    pos = concat_ranges(starts, ends)
    rid = np.repeat(np.arange(len(rows)), ends - starts)
    values = np.asarray(market.bids["value_i"], dtype=np.int64)[pos]
    fs = np.asarray(market.bids["Fv"], dtype=np.float64)[pos]
    party = np.asarray(market.bids["party"], dtype=np.int64)[pos]
    n = len(pos)
    if n == 0:
        return (
            np.zeros(0, dtype=np.int64),
            np.zeros(0, dtype=np.int64),
            np.zeros((0, g), dtype=np.float16),
        )
    first = np.r_[True, rid[1:] != rid[:-1]]
    prev = np.r_[0.0, fs[:-1]]
    prev[first] = 0.0
    d = fs - prev
    k = np.searchsorted(GRID_I8, values, side="right")
    run_start = np.r_[True, (rid[1:] != rid[:-1]) | (party[1:] != party[:-1])]
    run_id = np.cumsum(run_start) - 1
    run_first = np.flatnonzero(run_start)
    run_after = np.r_[run_first[1:], n]
    nxt = run_after[run_id]
    nxt_c = np.minimum(nxt, max(n - 1, 0))
    valid = (nxt < n) & (rid[nxt_c] == rid)
    knext = np.where(valid, k[nxt_c], g)
    flat = np.bincount(
        rid * (g + 1) + k, weights=d, minlength=len(rows) * (g + 1)
    ).reshape(len(rows), g + 1)
    real = np.flatnonzero(party >= 0)
    key = rid[real].astype(np.int64) * (1 << 32) + party[real].astype(np.int64)
    uniq, inverse = np.unique(key, return_inverse=True)
    pair_rid = (uniq >> 32).astype(np.int64)
    pair_firm = (uniq & ((1 << 32) - 1)).astype(np.int64)
    n_pairs = len(uniq)
    corr = np.bincount(
        inverse * (g + 1) + k[real], weights=d[real], minlength=n_pairs * (g + 1)
    )
    corr -= np.bincount(
        inverse * (g + 1) + knext[real], weights=d[real], minlength=n_pairs * (g + 1)
    )
    removed = flat[pair_rid] - corr.reshape(n_pairs, g + 1)
    curves = GRID_CDF[None, :] - np.cumsum(removed, axis=1)[:, :g]
    return pair_firm, rows[pair_rid], curves.astype(np.float16)


class TrainingStore:
    """지난 하한 90% 공고 전부의 짝 곡선·특징과 학습 단위를 든다. 한 번 만들면 읽기만 한다."""

    def __init__(self, market: PastMarket) -> None:
        self.market = market
        floors = np.asarray(market.rounds["floor_rate"])
        rows90 = np.flatnonzero(floors == 90)
        months = market.int_column("month_index")
        # 짝 목록을 먼저 정한다. 공고 묶음마다 만든 짝은 (공고 칸, 업체) 오름차순이고 묶음도 공고 칸 순이라, 전체 투찰에서 한 번에
        # 고른 고유 (공고, 업체)와 같은 순서다. 정렬 뒤 자리를 미리 알면 곡선을 그 자리에 바로 써서 창고 한 벌(수 GB)만 든다.
        bid_round = np.asarray(market.bids["round"], dtype=np.int64)
        bid_party = np.asarray(market.bids["party"], dtype=np.int64)
        real = (bid_party >= 0) & np.isin(bid_round, rows90)
        keys = np.unique(bid_round[real] * (1 << 32) + bid_party[real])
        pair_round = keys >> 32
        pair_firm = keys & ((1 << 32) - 1)
        order = np.lexsort((pair_round, months[pair_round], pair_firm))
        destination = np.empty(len(order), dtype=np.int64)
        destination[order] = np.arange(len(order))
        self.firm = pair_firm[order]
        self.round = pair_round[order]
        self.month = months[self.round]
        self.curves = np.empty((len(order), GRID_SIZE), dtype=np.float16)
        written = 0
        for start in range(0, len(rows90), CURVE_CHUNK_ROUNDS):
            firm, round_, curves = _pair_curves(
                market, rows90[start : start + CURVE_CHUNK_ROUNDS]
            )
            stop = written + len(firm)
            if not (
                np.array_equal(firm, pair_firm[written:stop])
                and np.array_equal(round_, pair_round[written:stop])
            ):
                raise ValueError("곡선 묶음의 짝 순서가 미리 정한 짝 목록과 다르다")
            self.curves[destination[written:stop]] = curves
            written = stop
        if written != len(order):
            raise ValueError("곡선을 만든 짝 수가 짝 목록과 다르다")
        self.rows90 = rows90
        features = past_round_features(market, rows90)
        self.round_features: dict[str, npt.NDArray[np.generic]] = {}
        for name in ROUND_FEATURE_KEYS:
            values = np.asarray(features[name])
            column = np.zeros(market.n_rounds, dtype=values.dtype)
            column[rows90] = values
            self.round_features[name] = column
        self.round_month = months
        # (업체, 달) 구간 색인. 달은 창고 첫 달에서 센 상대 번호로 접어 한 정수 키로 찾는다.
        self.first_month = int(self.month.min()) if len(self.month) else 0
        span = int(self.month.max()) - self.first_month + 1 if len(self.month) else 1
        self._span = span
        key = self.firm * span + (self.month - self.first_month)
        self._key, self._start, self._count = np.unique(
            key, return_index=True, return_counts=True
        )

    @property
    def pair_count(self) -> int:
        return len(self.firm)

    def _range(self, firm: int, month: int) -> tuple[int, int]:
        relative = month - self.first_month
        if relative < 0 or relative >= self._span:
            return 0, 0
        wanted = firm * self._span + relative
        j = int(np.searchsorted(self._key, wanted))
        if j < len(self._key) and self._key[j] == wanted:
            return int(self._start[j]), int(self._start[j] + self._count[j])
        return 0, 0

    def units(self, month: int) -> list[TrainingUnit]:
        """달 k의 학습 단위(업체 번호 오름차순). 기억이 70건 미만인 업체는 단위가 아니다(B0와 같은 조건)."""
        out: list[TrainingUnit] = []
        for firm in np.unique(self.firm[self.month == month]).tolist():
            target_start, target_end = self._range(firm, month)
            lo: int | None = None
            hi = 0
            for past in range(month - WINDOW_MONTHS, month):
                a, b = self._range(firm, past)
                if b > a:
                    lo = a if lo is None else lo
                    hi = b
            if lo is None or hi - lo < MINIMUM_ROUNDS:
                continue
            out.append(TrainingUnit(firm, lo, hi, target_start, target_end))
        return out

    def overlap_index(self, month: int) -> OverlapIndex:
        """달 k의 창 k−3~k−1 하한 90% 공고로 경쟁 후보 겹침 색인을 만든다(연구 `Store.overlap_index`)."""
        window_month = self.round_month[self.rows90]
        window = self.rows90[
            (window_month >= month - WINDOW_MONTHS) & (window_month < month)
        ]
        selected = (self.month >= month - WINDOW_MONTHS) & (self.month < month)
        return OverlapIndex(
            self.round[selected],
            self.firm[selected],
            window,
            np.asarray(self.round_features["org"], dtype=np.int64)[window],
            np.asarray(self.round_features["area"], dtype=np.int64)[window],
        )
