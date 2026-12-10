"""학습기는 `learn` 꼴 이미지(torch)에서만 돈다. CI 기본 환경에는 torch가 없어 건너뛰고, learn 그룹 환경과 learn 이미지 안에서 돈다.

연구와 같은 자료에서 같은 걸음·λ·비율이 나오는지는 `tools/learned-pick/compare_training.py`가 실자료로 본다. 여기서는 작은 합성
시장에서 흐름(학습 단위·평가 시점·고르기·결정성)만 고정한다.
"""

from __future__ import annotations

import math
from dataclasses import replace
from decimal import Decimal

import pytest

pytest.importorskip("torch")

from eatbid.learned_pick.market import month_index_of
from eatbid.learned_pick.model import LAYER_KEYS, dump_weights, load_weights
from eatbid.learned_pick.train_config import (
    FREEZE_CONFIG,
    TrainedModel,
    TrainingDataError,
)
from eatbid.learned_pick.train_store import TrainingStore
from eatbid.learned_pick.trainer import Trainer

from .synthetic_training import stretched_market

SMALL = replace(
    FREEZE_CONFIG,
    steps=4,
    eval_every=2,
    batch=2,
    memory_cap=64,
    target_cap=8,
    hidden=8,
    lambdas=(0.5, 1.0),
    threads=1,
)


def _train(award_month: str = "2027-06", first_train: str = "2026-09") -> TrainedModel:
    # 2026-06부터 열두 달. 원본 9~11월 공고가 기억에 들어야 업체 7·8이 70건을 넘으므로 그 달들이 석 달 창에 들게 둔다.
    store = TrainingStore(stretched_market("2026-06", 12))
    return Trainer(
        store,
        award_month=month_index_of(award_month),
        first_train_month=month_index_of(first_train),
        config=SMALL,
        log=lambda _: None,
    ).train()


def test_학습기는_평가_걸음마다_λ별_비율을_남기고_가장_좋은_걸음을_고른다() -> None:
    trained = _train()

    assert [checkpoint.step for checkpoint in trained.history] == [2, 4]
    for checkpoint in trained.history:
        assert set(checkpoint.ratios) == {0.5, 1.0}
        assert all(math.isfinite(r) and r > 0 for r in checkpoint.ratios.values())
        assert math.isfinite(checkpoint.loss)
    best = max(
        (ratio, checkpoint.step)
        for checkpoint in trained.history
        for ratio in checkpoint.ratios.values()
    )
    if best[0] > 1.0:
        assert (trained.validation_ratio, trained.chosen_step) == (
            Decimal(repr(best[0])),
            best[1],
        )
        assert trained.weights.mix in {0.5, 1.0}
    else:
        # B0를 넘는 걸음이 없으면 처음 가중치와 λ 0을 남긴다.
        assert (trained.validation_ratio, trained.chosen_step) == (Decimal(1), None)
        assert trained.weights.mix == 0.0
    assert trained.train_unit_count > 0
    assert trained.validation_unit_count > 0
    assert set(load_weights(dump_weights(trained.weights)).layers) == set(LAYER_KEYS)


def test_같은_자료와_씨앗이면_가중치가_비트까지_같다() -> None:
    first = _train()
    second = _train()

    assert dump_weights(first.weights) == dump_weights(second.weights)
    assert first.history == second.history


def test_검증_달에_단위가_없으면_배우지_않고_멈춘다() -> None:
    with pytest.raises(TrainingDataError):
        _train(award_month="2027-07")
