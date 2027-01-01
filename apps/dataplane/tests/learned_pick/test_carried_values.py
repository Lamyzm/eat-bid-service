"""옮겨 적은 줄을 섞어 만든 값 build가 모두 계산한 build와 같고, 값 목록을 더하기 전의 값과도 같은지 확인한다(ADR 0148 결정 2)."""

from __future__ import annotations

import json
from collections.abc import Collection, Mapping
from dataclasses import replace
from functools import cache

import numpy as np
import pytest

from eatbid.learned_pick.reader import TargetNotice
from eatbid.learned_pick.store import LearnedPickValueRow
from eatbid.learned_pick.values_job import ComputedValues, compute_values

from .test_research_parity import FIXTURE, _engine

FIRMS = (7, 8, 9)
MODEL_BUILD_ID = 7
FIRST_BUILD_ID, NEXT_BUILD_ID = 100, 101


def _compute(
    carried: Collection[LearnedPickValueRow] = (),
    *,
    build_id: int = NEXT_BUILD_ID,
    firms_of: Mapping[int, frozenset[int]] | None = None,
) -> ComputedValues:
    """`firms_of`는 공고마다 값을 받을 업체다. 주지 않으면 모든 업체가 모든 공고의 값을 받는다."""
    engine, targets = _engine()
    everyone = frozenset(FIRMS)
    return compute_values(
        engine.market,
        [
            TargetNotice(
                auction=target,
                firms=everyone if firms_of is None else firms_of[target.attempt_id],
            )
            for target in targets
        ],
        award_month_index=engine.month_index,
        weights=engine.weights,
        firms=FIRMS,
        model_build_id=MODEL_BUILD_ID,
        build_id=build_id,
        carried={
            (row.supplier_party_id, row.auction_attempt_id): row for row in carried
        },
    )


@cache
def _whole() -> ComputedValues:
    return _compute(build_id=FIRST_BUILD_ID)


def _values(result: ComputedValues) -> list[LearnedPickValueRow]:
    """어느 build가 계산했는지만 빼고 본다."""
    return [replace(row, computed_in_build_id=0) for row in result.rows]


def test_업체와_공고의_짝과_첫_값은_목록을_더하기_전과_같다() -> None:
    # 정답은 목록 열이 없던 코드(0fa805976)로 같은 합성 시장을 계산해 적은 것이다. 고객이 보는 값이 바뀌지 않았다는 뜻이다.
    before = json.loads(
        (FIXTURE / "values-without-tickets.json").read_text(encoding="utf-8")
    )
    assert [
        [
            row.supplier_party_id,
            row.auction_attempt_id,
            row.auction_revision_id,
            row.multiple_ten_thousandths,
            str(row.expected_position_wins),
            row.memory_round_count,
        ]
        for row in _whole().rows
    ] == before
    assert _whole().firms_below_memory_minimum == (9,)


@pytest.mark.parametrize("share", [0.1, 0.5, 0.95, 1.0])
def test_새것만_계산한_결과는_전부_계산한_결과와_같다(share: float) -> None:
    whole = _whole()
    rng = np.random.default_rng(int(share * 100))
    kept = [row for row in whole.rows if rng.random() < share]

    mixed = _compute(kept)

    assert _values(mixed) == _values(whole)
    # 옮긴 줄은 앞서 계산한 build를, 새로 계산한 줄은 이번 build를 가리킨다.
    assert [row.computed_in_build_id for row in mixed.rows] == [
        FIRST_BUILD_ID if row in kept else NEXT_BUILD_ID for row in whole.rows
    ]
    assert mixed.firm_outcomes == whole.firm_outcomes
    assert mixed.firms_below_memory_minimum == whole.firms_below_memory_minimum
    assert (mixed.carried_count, whole.carried_count) == (len(kept), 0)


def test_업체_하나의_줄만_옮기면_다른_업체는_모두_계산한다() -> None:
    whole = _whole()
    kept = [row for row in whole.rows if row.supplier_party_id == 7]

    mixed = _compute(kept)

    assert _values(mixed) == _values(whole)
    assert mixed.carried_count == len(kept)


def test_업체마다_받을_공고가_달라도_그_짝의_값은_모두_계산한_값과_같다() -> None:
    _, targets = _engine()
    # 업체 7은 짝수 자리의 공고, 업체 8은 앞 절반의 공고만 받는다. 자리의 지역이 서로 다른 두 업체다.
    half = len(targets) // 2
    firms_of = {
        target.attempt_id: frozenset(
            firm
            for firm, receives in ((7, index % 2 == 0), (8, index < half))
            if receives
        )
        for index, target in enumerate(targets)
    }

    narrowed = _compute(firms_of=firms_of)

    assert 0 < len(narrowed.rows) < len(_whole().rows)
    assert _values(narrowed) == [
        row
        for row in _values(_whole())
        if row.supplier_party_id in firms_of[row.auction_attempt_id]
    ]
    # 받을 공고가 없는 업체도 다룬 업체로 남는다. 남기지 않으면 5분 회차가 그 업체를 계속 기다린다.
    assert narrowed.firm_outcomes == _whole().firm_outcomes


def test_옮긴_줄은_다시_계산하지_않고_적힌_그대로_쓴다() -> None:
    first = _whole().rows[0]
    marked = replace(first, memory_round_count=first.memory_round_count + 1)

    assert _compute([marked]).rows[0] == marked


def test_기억이_모자라게_된_업체는_앞서_만든_줄만_남기고_새로_만들지_않는다() -> None:
    # 업체 9는 기억이 70건에 못 미친다. 앞 달에는 넉넉해 공고 하나의 줄이 있었다.
    earlier = replace(_whole().rows[0], supplier_party_id=9)

    result = _compute([earlier])

    assert result.firms_below_memory_minimum == (9,)
    assert [row for row in result.rows if row.supplier_party_id == 9] == [earlier]
    assert result.carried_count == 1
