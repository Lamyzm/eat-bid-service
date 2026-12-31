"""재생 성적의 K2 공고 줄에 싣는 값 목록이 개찰 전에 알 수 있던 자료로만 만들어지는지 본다(#1571, ADR 0148 결정 9).

목록 규칙 자체는 `learned_pick/test_tickets.py`가 연구 정답과 견준다. 여기서는 같은 합성 시장에 재생할 달의 공고와 투찰을 더해, 그달의
투찰과 결과를 바꿔도 목록이 그대로인지를 본다.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
from decimal import Decimal
from functools import cache

import pytest

from eatbid.learned_pick.engine import LearnedPickEngine
from eatbid.learned_pick.market import (
    AuctionInput,
    BidInput,
    PastMarket,
    month_index_of,
)
from eatbid.learned_pick.tickets import TICKET_COUNT, TICKET_RULE_VERSION
from eatbid.value_check.job import FirmScore, ReplayModel, score_firm
from eatbid.value_check.replay import REPLAY_RULE_VERSION

from ..learned_pick.test_research_parity import _auction, _engine, _fixture

FIRM = 7
# 재생할 달의 공고를 이만큼만 쓴다. 공고마다 따로 정해지는 계산이라 수를 줄여도 목록은 같다.
MONTH_ROUNDS = 12
RIVAL = 900


@cache
def _past() -> tuple[int, tuple[AuctionInput, ...], tuple[BidInput, ...]]:
    """재생할 달과 그 앞 여섯 달의 공고·투찰이다."""
    document, _ = _fixture()
    return (
        month_index_of(document["month"]),
        tuple(_auction(row) for row in document["rounds"]),
        tuple(
            BidInput(attempt, party, Decimal(value))
            for attempt, party, value in document["bids"]
        ),
    )


def _month_rounds() -> list[AuctionInput]:
    document, _ = _fixture()
    return [_auction(row) for row in document["targets"][:MONTH_ROUNDS]]


def _score(
    *,
    own: str = "1.00100000",
    rivals: tuple[str, ...] = ("0.99100000", "1.00200000"),
    planned: str = "1.0005",
    past_bids: Callable[[BidInput], BidInput] = lambda bid: bid,
) -> FirmScore:
    """재생할 달에 업체가 실제로 넣은 값(`own`), 다른 업체의 값, 뽑힌 예정가격을 정해 그달을 재생한다."""
    month, rounds, bids = _past()
    played = _month_rounds()
    month_bids = [
        BidInput(auction.attempt_id, party, Decimal(value))
        for auction in played
        for party, value in [
            (FIRM, own),
            *((RIVAL + i, rival) for i, rival in enumerate(rivals)),
        ]
    ]
    engine, _ = _engine()
    return score_firm(
        PastMarket([*rounds, *played], [*map(past_bids, bids), *month_bids]),
        FIRM,
        [month],
        {month: ReplayModel(weights=engine.weights, version="시험")},
        {auction.attempt_id: auction for auction in played},
        {auction.attempt_id: Decimal(planned) for auction in played},
        {auction.attempt_id: Decimal(10_000_000) for auction in played},
    )


def _lists(score: FirmScore) -> dict[int, tuple[int, ...] | None]:
    return {
        row.auction_attempt_id: row.ticket_multiples
        for row in score.rounds
        if row.model_id == "k2"
    }


def test_K2_공고_줄은_넣을_공고의_값_작업과_같은_목록을_싣고_다른_모델_줄은_비운다() -> (
    None
):
    month, rounds, bids = _past()
    engine, _ = _engine()
    # 넣을 공고의 값 작업은 그달 공고가 하나도 개찰되지 않은 시장으로 목록을 만든다.
    before_opening = LearnedPickEngine(
        PastMarket(rounds, bids), month, engine.weights
    ).pick_with_tickets(FIRM, _month_rounds())
    assert before_opening is not None

    score = _score()

    assert _lists(score) == {
        result.pick.attempt_id: result.multiples for result in before_opening
    }
    k2 = [row for row in score.rounds if row.model_id == "k2"]
    assert len(k2) == MONTH_ROUNDS
    for row in k2:
        assert row.ticket_multiples is not None
        assert len(row.ticket_multiples) == TICKET_COUNT
        assert row.ticket_multiples[0] == row.multiple_ten_thousandths
    others = [row for row in score.rounds if row.model_id != "k2"]
    assert {row.model_id for row in others} == {"b0", "v6"}
    assert all(row.ticket_multiples is None for row in others)


@pytest.mark.parametrize(
    "changed",
    [
        {"planned": "1.010"},
        {"own": "0.98500000"},
        {"rivals": ("0.98100000", "0.98200000", "0.99900000", "1.01000000")},
        {"rivals": ()},
    ],
    ids=["예정가격", "업체가 실제로 넣은 값", "다른 업체의 값", "다른 업체가 없음"],
)
def test_그달의_투찰과_결과를_바꿔도_목록은_그대로다(
    changed: dict[str, object],
) -> None:
    """왜: 결과를 보고 만든 목록이면 지난 공고의 `eatbid 추천`이 실제로 줄 수 있던 값보다 많이 낙찰한 것으로 보인다."""
    before = _score()
    after = _score(**changed)  # type: ignore[arg-type]

    assert _lists(after) == _lists(before)
    # 바꾼 것이 재생에 닿기는 했다. 공고 줄의 낙찰이나 업체 실제 성적이 달라진다.
    assert (after.rows, after.rounds) != (before.rows, before.rounds)


def test_앞달의_투찰을_바꾸면_목록이_달라진다() -> None:
    """왜: 위 시험이 목록을 만드는 자료를 건드리지 않아 저절로 통과하는 것이 아님을 확인한다."""
    month, rounds, _ = _past()
    last_month = {
        auction.attempt_id for auction in rounds if auction.month_index == month - 1
    }

    def raise_rivals(bid: BidInput) -> BidInput:
        if bid.attempt_id not in last_month or bid.supplier_party_id == FIRM:
            return bid
        return replace(bid, floor_relative=bid.floor_relative + Decimal("0.004"))

    assert _lists(_score(past_bids=raise_rivals)) != _lists(_score())


def test_재생_규칙_판은_목록_규칙의_버전을_담는다() -> None:
    """왜: 목록 규칙만 올리고 재생 판을 그대로 두면 지난 공고의 목록이 옛 규칙으로 남는다."""
    assert REPLAY_RULE_VERSION.endswith(TICKET_RULE_VERSION)
    # 활성 성적의 판은 `calc_version`에서 첫 `-` 앞만 읽는다. 판에 `-`가 들어가면 늘 다른 판으로 보여 회차마다 다시 계산한다.
    assert "-" not in REPLAY_RULE_VERSION
