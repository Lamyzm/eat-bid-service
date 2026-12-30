"""공고마다 만드는 값 목록을 연구 13단계의 정답(`tools/learned-pick/fixture.py`가 합성 시장에서 만든다)과 정의에 견준다(ADR 0148 결정 2)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import numpy.typing as npt
import pytest

from eatbid.learned_pick.engine import LearnedPickEngine
from eatbid.learned_pick.grid import GRID_FIRST
from eatbid.learned_pick.tickets import (
    TICKET_CDF,
    TICKET_COUNT,
    TICKET_GRID,
    rivals_below,
    ticket_multiples,
)

from .test_research_parity import FIXTURE, _engine

# 회차 무게와 F(배수)를 곱해 더한 값의 반올림 크기다. 이보다 작은 이득 차이는 같다고 본다.
GAIN_TOLERANCE = 1e-12


@cache
def _research_tickets() -> dict[str, npt.NDArray[np.int64]]:
    with np.load(FIXTURE / "research-tickets-expected.npz") as archive:
        return {key: archive[key] for key in archive.files}


@pytest.mark.parametrize("firm", [7, 8])
@pytest.mark.parametrize(("key", "mix"), [("lambda100", None), ("lambda50", 0.5)])
def test_값_목록은_연구_13단계가_고른_칸과_공고마다_같다(
    firm: int, key: str, mix: float | None
) -> None:
    engine, targets = _engine()
    if mix is None:
        assert engine.weights.mix == 1.0
    else:
        # 동결 모형은 λ가 1이라 단순 평균이 섞이는 길을 지나지 않는다. λ만 바꿔 그 길도 연구와 견준다.
        engine = LearnedPickEngine(
            engine.market, engine.month_index, replace(engine.weights, mix=mix)
        )
    results = engine.pick_with_tickets(firm, targets)
    assert results is not None
    assert [list(result.multiples) for result in results] == _research_tickets()[
        f"firm{firm}.{key}"
    ].tolist()


@pytest.mark.parametrize("firm", [7, 8])
def test_목록의_첫_값은_지금_고르는_배수이고_스무_값은_서로_다르다(firm: int) -> None:
    engine, targets = _engine()
    results = engine.pick_with_tickets(firm, targets)
    assert results is not None
    assert [result.pick for result in results] == engine.pick(firm, targets)
    for result in results:
        assert result.multiples[0] == result.pick.multiple
        assert len(set(result.multiples)) == len(result.multiples) == TICKET_COUNT
        assert min(result.multiples) >= TICKET_GRID[0]
        assert max(result.multiples) <= TICKET_GRID[-1]


def test_기억이_모자란_업체는_목록도_없고_대상_공고가_없으면_빈_결과다() -> None:
    engine, targets = _engine()
    assert engine.pick_with_tickets(9, targets) is None
    assert engine.pick_with_tickets(9, []) is None
    assert engine.pick_with_tickets(7, []) == []


def _expected_wins(
    cells: list[int], below: npt.NDArray[np.float64], weights: npt.NDArray[np.float64]
) -> float:
    """값 묶음의 기대 낙찰을 정의대로 센다. 값 하나는 바로 아래 자기 값과 바로 아래 경쟁 중 높은 쪽부터 자기 자리까지를 얻는다."""
    wins = 0.0
    own_below = 0.0
    for cell in sorted(cells):
        taken = np.maximum(below[:, cell], own_below)
        wins += float(weights @ (TICKET_CDF[cell] - taken))
        own_below = float(TICKET_CDF[cell])
    return wins


def test_둘째_값부터는_기대_낙찰을_가장_많이_늘리는_칸이다() -> None:
    engine, _ = _engine()
    memory = engine.firm_memory(7)
    assert memory is not None
    rng = np.random.default_rng(20261230)
    # 정의대로 세면 느리므로 회차를 조금만 쓴다. 무게는 K2처럼 고르지 않게 준다.
    rows = np.sort(rng.choice(memory.rows, size=12, replace=False))
    below = rivals_below(engine.market, 7, rows)
    weights = rng.dirichlet(np.full(len(rows), 0.4))

    multiples = ticket_multiples(below, weights, first=9950)

    cells = [multiple - GRID_FIRST for multiple in multiples]
    for count in range(1, TICKET_COUNT):
        before = cells[:count]
        gains = np.array(
            [
                -np.inf
                if cell in before
                else _expected_wins([*before, cell], below, weights)
                for cell in range(len(TICKET_GRID))
            ]
        )
        chosen = cells[count]
        assert gains[chosen] >= gains.max() - GAIN_TOLERANCE
        # 이득이 같은 칸이 여럿이면 낮은 칸이므로, 더 낮은 칸이 더 큰 이득을 내는 일은 없다.
        assert not np.any(gains[:chosen] > gains[chosen] + GAIN_TOLERANCE)


def test_더할_이득이_모두_같으면_낮은_칸부터_고른다() -> None:
    # 경쟁이 없는 회차 하나에서 가장 높은 칸을 먼저 가지면 어느 칸을 더해도 이득이 0이다.
    below = np.zeros((1, len(TICKET_GRID)))
    assert ticket_multiples(below, np.ones(1), first=10200) == (
        10200,
        *range(9800, 9800 + TICKET_COUNT - 1),
    )
