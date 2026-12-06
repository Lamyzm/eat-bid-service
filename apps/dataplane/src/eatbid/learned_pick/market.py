"""모듈 책임: core에서 읽은 지난 공고·투찰 행을 연구 채점대(PastView)와 같은 정렬·같은 단위의 numpy 배열로 묶는다.

공고는 (개찰 달, 공고 번호) 순, 투찰은 공고 안에서 (배수, 업체) 순이다. 이 순서가 연구와 같아야 기억 공고의 순서와
자리 곡선의 덧셈 순서가 같아지고, 그래야 고른 칸이 마지막 비트까지 같은 계산에서 나온다. 업체가 비어 있는 투찰은
서로 다른 음수 업체로 둔다 — 경쟁으로만 쓰이고 어느 업체의 기억도 되지 않는다(연구 `data.build`와 같다).
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from decimal import Decimal

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.grid import FLOOR_RATE_PERCENT, cumulative
from eatbid.learned_pick.observable import CODE_COLUMNS, TIME_COLUMNS


@dataclass(frozen=True, slots=True)
class AuctionInput:
    """공고 하나의 입찰 시점 관측 열과 정체성이다. 지난 공고와 마감 전 대상 공고가 같은 꼴을 쓴다.

    시각은 KST 벽시계 `YYYY-MM-DDTHH:MI` 문자열이다. 연구가 요일·시·공고~마감 일수를 이 문자열에서 읽으므로 같은
    문자열을 넘겨야 같은 특징이 나온다. 코드 열은 코드 오름차순으로 `;`를 이은 원문이고 없으면 None이다.
    """

    attempt_id: int
    revision_id: int
    month_index: int
    floor_rate_percent: int
    base_amount: Decimal | None
    purchaser_organization_id: int
    announced_kst: str | None
    deadline_kst: str | None
    opened_kst: str | None
    codes: Mapping[str, str | None]
    has_category_label: bool


@dataclass(frozen=True, slots=True)
class BidInput:
    """지난 공고의 투찰 한 줄. `floor_relative`는 투찰 ÷ (기초금액 × 하한율)을 소수 여덟째 자리로 반올림한 값이다."""

    attempt_id: int
    supplier_party_id: int | None
    floor_relative: Decimal


@dataclass(frozen=True, slots=True)
class BidColumns:
    """투찰 줄들의 열 배열. 창 여섯 달이면 수백만 줄이라 줄마다 객체를 만들지 않고 배열로 넘긴다.

    업체가 없는 줄은 −1이다(core의 업체 번호는 1부터다). 배수는 소수 여덟째 자리 문자열을 float로 읽은 값이다.
    """

    attempt_id: npt.NDArray[np.int64]
    supplier_party_id: npt.NDArray[np.int64]
    floor_relative: npt.NDArray[np.float64]

    @classmethod
    def from_inputs(cls, bids: Sequence[BidInput]) -> BidColumns:
        return cls(
            attempt_id=np.array([b.attempt_id for b in bids], dtype=np.int64),
            supplier_party_id=np.array(
                [
                    -1 if b.supplier_party_id is None else b.supplier_party_id
                    for b in bids
                ],
                dtype=np.int64,
            ),
            floor_relative=np.array([b.floor_relative for b in bids], dtype=np.float64),
        )


def month_index_of(month: str) -> int:
    """`YYYY-MM`을 절대 달 번호로 바꾼다. 특징은 달 번호의 차이만 쓰므로 기준 달은 어디든 같다."""
    year, mon = (int(part) for part in month.split("-"))
    return year * 12 + mon - 1


def month_name_of(index: int) -> str:
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def observable_columns(
    auctions: Sequence[AuctionInput],
) -> dict[str, npt.NDArray[np.generic]]:
    """공고 묶음을 연구 `OBSERVABLE` 열 꼴의 배열로 바꾼다(빈 값은 None, 기관은 첫 번호 또는 −1)."""
    n = len(auctions)
    columns: dict[str, npt.NDArray[np.generic]] = {
        "attempt_id": np.array([a.attempt_id for a in auctions], dtype=np.int64),
        "floor_rate": np.array(
            [a.floor_rate_percent for a in auctions], dtype=np.int16
        ),
        "base_amount": np.array(
            [np.nan if a.base_amount is None else a.base_amount for a in auctions],
            dtype=np.float64,
        ),
        "purchaser_organization_id": np.array(
            [a.purchaser_organization_id for a in auctions], dtype=np.int64
        ),
        "has_category_label": np.array(
            [a.has_category_label for a in auctions], dtype=bool
        ),
    }
    for name in TIME_COLUMNS:
        values = np.empty(n, dtype=object)
        for i, auction in enumerate(auctions):
            values[i] = getattr(auction, name) or None
        columns[name] = values
    for name in CODE_COLUMNS:
        values = np.empty(n, dtype=object)
        for i, auction in enumerate(auctions):
            values[i] = auction.codes.get(name) or None
        columns[name] = values
    return columns


class PastMarket:
    """채점 달 이전에 개찰된 하한 90% 공고와 그 투찰. 연구 PastView의 하한 90% 부분과 같은 배열을 갖는다."""

    def __init__(
        self, rounds: Sequence[AuctionInput], bids: BidColumns | Sequence[BidInput]
    ) -> None:
        columns_in = (
            bids if isinstance(bids, BidColumns) else BidColumns.from_inputs(bids)
        )
        ordered = sorted(rounds, key=lambda a: (a.month_index, a.attempt_id))
        attempts = np.array([a.attempt_id for a in ordered], dtype=np.int64)
        if len(np.unique(attempts)) != len(attempts):
            raise ValueError(
                "공고 하나에 개정본이 둘 이상 들어왔다 — 최신 개정본 하나만 넘겨야 한다"
            )
        by_attempt = np.argsort(attempts, kind="stable")
        found = np.searchsorted(attempts, columns_in.attempt_id, sorter=by_attempt)
        found = np.minimum(found, max(len(attempts) - 1, 0))
        round_of = by_attempt[found] if len(attempts) else np.zeros(0, dtype=np.int64)
        if len(round_of) and not np.array_equal(
            attempts[round_of], columns_in.attempt_id
        ):
            raise ValueError("투찰이 넘겨받은 공고에 없는 공고를 가리킨다")
        values = np.asarray(columns_in.floor_relative, dtype=np.float64)
        party = np.asarray(columns_in.supplier_party_id, dtype=np.int64).copy()
        blank = party < 0
        # 업체 없는 투찰은 서로 다른 음수 업체다. 경쟁으로만 쓰인다.
        party[blank] = -np.arange(1, int(blank.sum()) + 1)
        value_i = np.rint(values * 1e8).astype(np.int64)
        order = np.lexsort((party, value_i, round_of))
        round_of, values, party, value_i = (
            round_of[order],
            values[order],
            party[order],
            value_i[order],
        )
        n = len(ordered)
        counts = np.bincount(round_of, minlength=n).astype(np.int64)
        ends = np.cumsum(counts)
        starts = ends - counts
        columns = observable_columns(ordered)
        self.rounds: dict[str, npt.NDArray[np.generic]] = {
            **columns,
            "month_index": np.array([a.month_index for a in ordered], dtype=np.int64),
            "revision_id": np.array([a.revision_id for a in ordered], dtype=np.int64),
            "bid_start": starts,
            "bid_end": ends,
            "n_bids": counts,
        }
        self.bids: dict[str, npt.NDArray[np.generic]] = {
            "party": party,
            "value": values,
            "value_i": value_i,
            "Fv": cumulative(values),
            "round": round_of,
        }
        by_party = np.lexsort((round_of, party))
        self._party_sorted = party[by_party]
        self._round_by_party = round_of[by_party]
        # 달마다 한 번 만드는 시장 집계(예상 참여 수 등)를 둔다. 같은 지난 자료라 업체와 무관하다.
        self.memo: dict[tuple[object, ...], object] = {}

    @property
    def n_rounds(self) -> int:
        return len(self.rounds["attempt_id"])

    def column(self, name: str) -> npt.NDArray[np.generic]:
        return self.rounds[name]

    def int_column(self, name: str) -> npt.NDArray[np.int64]:
        return np.asarray(self.rounds[name], dtype=np.int64)

    def firm_rounds(
        self, firm: int, month_indices: Sequence[int]
    ) -> npt.NDArray[np.int64]:
        """업체가 투찰한 하한 90% 지난 공고의 칸 번호(오름차순, 공고당 한 번)를 고른 달에서만 낸다."""
        lo = int(np.searchsorted(self._party_sorted, firm, side="left"))
        hi = int(np.searchsorted(self._party_sorted, firm, side="right"))
        rows = np.unique(self._round_by_party[lo:hi])
        months = self.int_column("month_index")[rows]
        rows = rows[np.isin(months, np.array(list(month_indices), dtype=np.int64))]
        floors = np.asarray(self.rounds["floor_rate"])[rows]
        return rows[floors == FLOOR_RATE_PERCENT]
