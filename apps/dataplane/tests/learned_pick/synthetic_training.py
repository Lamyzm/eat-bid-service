"""학습 창고·학습기 시험이 함께 쓰는 합성 시장. 연구 대조용 합성 시장(6달)의 공고를 달마다 돌려 써서 더 긴 창을 만든다.

공고 번호만 새로 매기고 관측 열·투찰은 원본 그대로 둔다. 시각 문자열의 날짜는 바꾼 달과 맞지 않지만 특징은 문자열 안의 차이·요일·시만
읽으므로 시험 목적(창고 순서·단위·학습 흐름)에는 상관없다.
"""

from __future__ import annotations

import json
from dataclasses import replace
from decimal import Decimal
from functools import cache
from pathlib import Path
from typing import Any

from eatbid.learned_pick.market import (
    AuctionInput,
    BidInput,
    PastMarket,
    month_index_of,
)

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "learned_pick"


@cache
def _document() -> dict[str, Any]:
    return json.loads((FIXTURE / "synthetic-market.json").read_text(encoding="utf-8"))


def _auction(row: dict[str, Any]) -> AuctionInput:
    return AuctionInput(
        attempt_id=row["attempt_id"],
        revision_id=row["revision_id"],
        month_index=month_index_of(row["month"]),
        floor_rate_percent=row["floor_rate_percent"],
        base_amount=Decimal(row["base_amount"]),
        purchaser_organization_id=row["purchaser_organization_id"],
        announced_kst=row["announced_kst"],
        deadline_kst=row["deadline_kst"],
        opened_kst=row["opened_kst"],
        codes=row["codes"],
        has_category_label=row["has_category_label"],
    )


def original_market() -> PastMarket:
    document = _document()
    return PastMarket(
        [_auction(row) for row in document["rounds"]],
        [
            BidInput(attempt_id=a, supplier_party_id=p, floor_relative=Decimal(v))
            for a, p, v in document["bids"]
        ],
    )


def stretched_market(first_month: str, months: int) -> PastMarket:
    """`first_month`부터 `months`달. 달 i에는 원본의 (i mod 6)번째 달 공고·투찰을 새 공고 번호로 싣는다."""
    document = _document()
    template_months = sorted({row["month"] for row in document["rounds"]})
    by_month: dict[str, list[dict[str, Any]]] = {m: [] for m in template_months}
    for row in document["rounds"]:
        by_month[row["month"]].append(row)
    bids_by_attempt: dict[int, list[tuple[int | None, str]]] = {}
    for attempt, party, value in document["bids"]:
        bids_by_attempt.setdefault(attempt, []).append((party, value))
    rounds: list[AuctionInput] = []
    bids: list[BidInput] = []
    next_attempt = 1
    start = month_index_of(first_month)
    for i in range(months):
        template = template_months[i % len(template_months)]
        month_index = start + i
        for row in by_month[template]:
            auction = replace(
                _auction(row),
                attempt_id=next_attempt,
                revision_id=next_attempt,
                month_index=month_index,
            )
            rounds.append(auction)
            bids.extend(
                BidInput(
                    attempt_id=next_attempt,
                    supplier_party_id=party,
                    floor_relative=Decimal(value),
                )
                for party, value in bids_by_attempt.get(row["attempt_id"], [])
            )
            next_attempt += 1
    return PastMarket(rounds, bids)
