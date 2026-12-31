"""모듈 책임: 개찰 달 M 하나의 지난 자료와 모형으로, 업체 하나 × 대상 공고들의 학습 맞춤 배수를 연구 K2와 같은 흐름으로 고른다.

흐름(연구 `scorectx`·`methods.make_attn_method`): 업체 기억 = 직전 석 달 자기 하한 90% 공고(70건 미만이면 값 없음, B0와 같은
조건) → 기억 곡선·기억 특징 → 대상 특징 → 짝 특징(+겹침) → 주의 무게 → 예측 곡선 → B0 곡선과 λ로 섞은 곡선의 가장 높은 칸
(같으면 낮은 배수). 공고마다 따로 정해지므로 대상 공고 묶음의 크기·순서가 값을 바꾸지 않는다(연구 2026-12-05 시험).

고른 배수 뒤에 이어 줄 값의 목록(`pick_with_tickets`)은 같은 흐름이 매긴 회차 무게를 `tickets`에 넘겨 만든다. 넣을 공고의 값 작업과 지난
공고의 재생 성적(`value_check`)이 모두 이 함수를 부른다. 고른 배수만 내는 `pick`은 연구 정답과 견주는 시험과 도구(`tools/learned-pick`)가 쓴다.
"""

from __future__ import annotations

from collections.abc import Iterator, Sequence
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.curves import pair_curves_for_firm
from eatbid.learned_pick.features import Features, past_round_features, target_features
from eatbid.learned_pick.grid import (
    FLOOR_RATE_PERCENT,
    GRID,
    MINIMUM_ROUNDS,
    WINDOW_MONTHS,
)
from eatbid.learned_pick.market import AuctionInput, PastMarket, observable_columns
from eatbid.learned_pick.model import (
    AttentionWeights,
    attention_weights,
    pair_features,
    predict_curves,
)
from eatbid.learned_pick.overlap import OverlapIndex
from eatbid.learned_pick.tickets import rivals_below, ticket_multiples

# 대상 공고를 이만큼씩 나눠 짝 특징을 만든다. 공고마다 따로 정해지는 계산이라 값에는 영향이 없고 메모리만 줄인다.
TARGET_CHUNK = 32


@dataclass(frozen=True, slots=True)
class FirmMemory:
    rows: npt.NDArray[np.int64]
    curves: npt.NDArray[np.float64]
    features: Features


@dataclass(frozen=True, slots=True)
class LearnedPick:
    """대상 공고 하나의 학습 맞춤 결과다.

    `seat_value`는 고른 칸의 예측 자리 값(고를 때 공고당 기대 낙찰)이고 낙관적이라 화면에 싣지 않는다(ADR 0076 결정 8).
    `margin`은 1등 칸과 2등 칸의 곡선 차이다 — 계산 오차(1e-7 안팎)보다 작으면 다른 기계에서 다른 칸이 나올 수 있다.
    """

    attempt_id: int
    revision_id: int
    multiple: int
    seat_value: float
    margin: float
    memory_rounds: int


@dataclass(frozen=True, slots=True)
class LearnedPickTickets:
    """대상 공고 하나의 결과와 값 목록이다. 목록의 첫 값은 `pick.multiple`이다."""

    pick: LearnedPick
    multiples: tuple[int, ...]


class LearnedPickEngine:
    """개찰 달 하나의 지난 자료와 모형을 들고 업체마다 값을 고른다. 달 단위 집계는 한 번만 만든다."""

    def __init__(
        self, market: PastMarket, month_index: int, weights: AttentionWeights
    ) -> None:
        self.market = market
        self.month_index = month_index
        self.weights = weights
        months = market.int_column("month_index")
        floors = np.asarray(market.rounds["floor_rate"])
        window = (months >= month_index - WINDOW_MONTHS) & (months < month_index)
        self.window_rows = np.flatnonzero(window & (floors == FLOOR_RATE_PERCENT))
        self.window_features = past_round_features(market, self.window_rows)
        self._position = np.full(market.n_rounds, -1, dtype=np.int64)
        self._position[self.window_rows] = np.arange(len(self.window_rows))
        self._overlap: OverlapIndex | None = None

    @property
    def window_months(self) -> list[int]:
        return list(range(self.month_index - WINDOW_MONTHS, self.month_index))

    def overlap_index(self) -> OverlapIndex:
        if self._overlap is None:
            bids = self.market.bids
            rounds = np.asarray(bids["round"], dtype=np.int64)
            party = np.asarray(bids["party"], dtype=np.int64)
            selected = np.isin(rounds, self.window_rows) & (party >= 0)
            keys = np.unique(rounds[selected] * (1 << 32) + party[selected])
            self._overlap = OverlapIndex(
                keys >> 32,
                keys & ((1 << 32) - 1),
                self.window_rows,
                np.asarray(self.window_features["org"], dtype=np.int64),
                np.asarray(self.window_features["area"], dtype=np.int64),
            )
        return self._overlap

    def firm_memory(self, firm: int) -> FirmMemory | None:
        """업체 기억. 직전 석 달 하한 90% 자기 공고가 70건 미만이면 None이다."""
        rows = self.market.firm_rounds(firm, self.window_months)
        if len(rows) < MINIMUM_ROUNDS:
            return None
        positions = self._position[rows]
        features = {k: v[positions] for k, v in self.window_features.items()}
        curves = pair_curves_for_firm(self.market, firm, rows)
        return FirmMemory(rows=rows, curves=curves, features=features)

    def pick(
        self, firm: int, targets: Sequence[AuctionInput]
    ) -> list[LearnedPick] | None:
        """대상 공고 순서대로 결과를 낸다. 업체 기억이 70건 미만이면 None(값 없음)이다."""
        memory = self.firm_memory(firm)
        if memory is None:
            return None
        return [
            pick for picks, _ in self._score(firm, memory, targets) for pick in picks
        ]

    def pick_with_tickets(
        self, firm: int, targets: Sequence[AuctionInput]
    ) -> list[LearnedPickTickets] | None:
        """`pick`과 같은 결과에 공고마다 값 목록을 붙인다. 업체 기억이 70건 미만이면 None이다."""
        memory = self.firm_memory(firm)
        if memory is None:
            return None
        if not targets:
            return []
        below = rivals_below(self.market, firm, memory.rows)
        mix = self.weights.mix
        rounds = len(memory.rows)
        return [
            LearnedPickTickets(
                pick=pick,
                # 최종 곡선은 단순 평균과 주의 평균을 λ로 섞은 것이라, 회차 하나가 그 곡선에서 갖는 무게도 같은 식으로 섞인다.
                multiples=ticket_multiples(
                    below, mix * weight + (1.0 - mix) / rounds, pick.multiple
                ),
            )
            for picks, attention in self._score(firm, memory, targets)
            for pick, weight in zip(picks, attention, strict=True)
        ]

    def _score(
        self, firm: int, memory: FirmMemory, targets: Sequence[AuctionInput]
    ) -> Iterator[tuple[list[LearnedPick], npt.NDArray[np.float64]]]:
        """대상 공고 묶음마다 (고른 결과, 그때의 (공고, 기억 회차) 주의 무게)를 낸다."""
        if not targets:
            return
        columns = observable_columns(targets)
        target = target_features(self.market, self.month_index, columns)
        overlap = self.overlap_index()
        base_curve = memory.curves.mean(0)
        mix = self.weights.mix
        for start in range(0, len(targets), TARGET_CHUNK):
            chunk = slice(start, min(len(targets), start + TARGET_CHUNK))
            sub = {k: v[chunk] for k, v in target.items()}
            extra = overlap.features(
                firm,
                np.asarray(sub["org"], dtype=np.int64),
                np.asarray(sub["area"], dtype=np.int64),
                memory.rows,
            )
            pairs = pair_features(sub, memory.features, len(memory.curves), extra)
            attention = attention_weights(self.weights, pairs)
            predicted = predict_curves(attention, memory.curves)
            final = base_curve[None, :] + mix * (predicted - base_curve[None, :])
            best = np.argmax(final, axis=1)  # 같으면 낮은 배수
            ordered = np.sort(final, axis=1)
            yield (
                [
                    LearnedPick(
                        attempt_id=auction.attempt_id,
                        revision_id=auction.revision_id,
                        multiple=int(GRID[g]),
                        seat_value=float(final[i, g]),
                        margin=float(ordered[i, -1] - ordered[i, -2]),
                        memory_rounds=len(memory.rows),
                    )
                    for i, (auction, g) in enumerate(
                        zip(targets[chunk], best.tolist(), strict=True)
                    )
                ],
                attention,
            )
