from __future__ import annotations

import numpy as np
import pytest

from eatbid.learned_pick import train_store
from eatbid.learned_pick.curves import pair_curves_for_firm
from eatbid.learned_pick.grid import MINIMUM_ROUNDS
from eatbid.learned_pick.market import month_index_of
from eatbid.learned_pick.train_store import TrainingStore

from .synthetic_training import original_market


def test_창고_짝은_업체_달_공고_순이고_지난_공고의_모든_업체_투찰_짝을_한_번씩_든다() -> (
    None
):
    market = original_market()
    store = TrainingStore(market)

    bids = market.bids
    real = np.asarray(bids["party"], dtype=np.int64) >= 0
    expected = {
        (int(r), int(p))
        for r, p in zip(
            np.asarray(bids["round"])[real],
            np.asarray(bids["party"])[real],
            strict=True,
        )
    }
    assert store.pair_count == len(expected)
    assert set(zip(store.round.tolist(), store.firm.tolist(), strict=True)) == expected
    order = np.lexsort((store.round, store.month, store.firm))
    assert np.array_equal(order, np.arange(store.pair_count))
    assert store.curves.dtype == np.float16


@pytest.mark.parametrize("firm", [7, 8, 9, 30])
def test_창고_곡선은_업체_하나씩_계산한_업체_뺀_곡선을_float16으로_내린_값과_같다(
    firm: int,
) -> None:
    market = original_market()
    store = TrainingStore(market)
    own = store.firm == firm

    expected = pair_curves_for_firm(market, firm, store.round[own]).astype(np.float16)

    assert np.array_equal(store.curves[own].view(np.uint16), expected.view(np.uint16))


def test_곡선_묶음_크기는_창고_내용을_바꾸지_않는다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    market = original_market()
    whole = TrainingStore(market)
    monkeypatch.setattr(train_store, "CURVE_CHUNK_ROUNDS", 7)

    chunked = TrainingStore(market)

    assert np.array_equal(chunked.firm, whole.firm)
    assert np.array_equal(chunked.round, whole.round)
    assert np.array_equal(chunked.curves.view(np.uint16), whole.curves.view(np.uint16))


def test_학습_단위는_앞_석_달_기억이_70건_이상인_업체만_연속_구간으로_든다() -> None:
    store = TrainingStore(original_market())
    month = month_index_of("2026-11")

    units = store.units(month)

    # 업체 7은 9·10월 134건, 8은 120건이다. 9는 석 달 58건이라 단위가 아니다.
    assert [unit.firm for unit in units] == [7, 8]
    for unit in units:
        memory = slice(unit.memory_start, unit.memory_end)
        target = slice(unit.target_start, unit.target_end)
        assert unit.memory_end - unit.memory_start >= MINIMUM_ROUNDS
        assert set(store.firm[memory].tolist()) == {unit.firm}
        assert set(store.month[memory].tolist()) <= {month - 3, month - 2, month - 1}
        assert set(store.firm[target].tolist()) == {unit.firm}
        assert set(store.month[target].tolist()) == {month}
        assert int(((store.firm == unit.firm) & (store.month == month)).sum()) == (
            unit.target_end - unit.target_start
        )


def test_창_밖_달에는_학습_단위가_없다() -> None:
    store = TrainingStore(original_market())

    assert store.units(month_index_of("2026-06")) == []
    assert store.units(month_index_of("2027-03")) == []
