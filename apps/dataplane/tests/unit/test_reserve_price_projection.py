"""추첨 후보 블록이 개정본 하나의 투영 값으로 어떻게 옮겨지고 무엇이 거절되는지의 단위 명세(ADR 0134)."""

from __future__ import annotations

from dataclasses import replace
from decimal import Decimal

import pytest

from eatbid.core.auction_v2_projection import build_eat_auction_v2_projection
from eatbid.core.projection_models import (
    AuctionV2Projection,
    CodeObservation,
    ReservePriceDrawProjection,
)
from eatbid.core.projection_validation import validate_projection
from eatbid.core.repository import ProjectionContractError
from eatbid.source.eat.code_schemes import BID_STATUS, RESERVE_PRICE_SELECTION_FLAG

from .test_auction_v2_projection import (
    ROSTER_BID_ID,
    frozen_member,
    normalized_payload,
)


def _projection() -> AuctionV2Projection:
    return build_eat_auction_v2_projection(frozen_member())


def _with_draw(draw: ReservePriceDrawProjection | None) -> AuctionV2Projection:
    return replace(_projection(), reserve_price_draw=draw)


def _draw() -> ReservePriceDrawProjection:
    draw = _projection().reserve_price_draw
    assert draw is not None
    return draw


def test_추첨_후보를_원본_순서와_원천_뽑힘_표시_그대로_옮긴다() -> None:
    projection = _projection()
    validate_projection(projection)

    payload = normalized_payload("bid-detail-roster.xml", ROSTER_BID_ID)
    observed = payload["reservePriceDraw"]
    assert isinstance(observed, dict)
    assert [
        (
            candidate.sequence,
            candidate.ratio,
            candidate.amount,
            candidate.selection.namespace,
            candidate.selection.code,
        )
        for candidate in _draw().candidates
    ] == [
        (
            candidate["sequence"],
            Decimal(candidate["ratio"]["value"]),
            Decimal(candidate["amount"]["amount"]),
            RESERVE_PRICE_SELECTION_FLAG.namespace,
            candidate["chosen"]["code"],
        )
        for candidate in observed["candidates"]
    ]
    assert len(_draw().candidates) == 15
    assert _draw().currency == "KRW"


def test_추첨_블록이_없는_공고는_빈_추첨이_아니라_추첨_없음이다() -> None:
    payload = normalized_payload("bid-detail-roster.xml", ROSTER_BID_ID)
    projection = build_eat_auction_v2_projection(
        frozen_member(
            normalized_payload={**payload, "reservePriceDraw": {"candidates": []}}
        )
    )
    validate_projection(projection)

    assert projection.reserve_price_draw is None


def test_뽑힌_개수가_넷이_아니어도_원천_표시를_고치지_않는다() -> None:
    """뽑힘은 원천이 판정한다. 개수로 거르면 원천이 규칙을 바꾼 날 관측을 잃는다(AGENTS 3)."""
    draw = _draw()
    selected = replace(
        draw,
        candidates=tuple(
            replace(
                candidate,
                selection=CodeObservation(
                    namespace=RESERVE_PRICE_SELECTION_FLAG.namespace,
                    code="Y",
                    label=None,
                ),
            )
            for candidate in draw.candidates
        ),
    )

    validate_projection(_with_draw(selected))


def test_후보가_비었거나_번호가_겹치거나_체계가_다른_추첨은_거절한다() -> None:
    draw = _draw()
    first, *rest = draw.candidates
    rejected = [
        replace(draw, candidates=()),
        replace(draw, candidates=(first, first, *rest)),
        replace(draw, candidates=(replace(first, sequence=" "), *rest)),
        replace(draw, candidates=(replace(first, amount=1.5), *rest)),
        replace(draw, candidates=(replace(first, ratio="1.0"), *rest)),
        replace(draw, currency=""),
        replace(
            draw,
            candidates=(
                replace(
                    first,
                    selection=CodeObservation(
                        namespace=BID_STATUS.namespace, code="Y", label=None
                    ),
                ),
                *rest,
            ),
        ),
    ]

    for candidate in rejected:
        with pytest.raises(ProjectionContractError):
            validate_projection(_with_draw(candidate))
