"""모듈 책임: 학습 맞춤 학습의 인자(연구 동결본 그대로)와 학습 결과의 모양을 torch 없이 둔다.

학습 계산(`trainer`)만 torch를 읽는다. 작업 흐름(`train_job`)과 그 시험은 이 모양만 알면 되므로 기본 이미지·CI 환경에서도 읽힌다.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal

from eatbid.learned_pick.model import AttentionWeights


@dataclass(frozen=True, slots=True)
class TrainingConfig:
    """연구 동결본 `FREEZE.json`의 학습 인자다. 바꾸면 연구가 채점한 방법이 아니다(ADR 0076 결정 4·11)."""

    steps: int = 1200
    eval_every: int = 300
    batch: int = 8
    memory_cap: int = 512
    target_cap: int = 32
    hidden: int = 64
    # 학습률은 연구 동결본의 십진 인자 그대로 들고, torch에 넘길 때만 float로 바꾼다.
    learning_rate: Decimal = Decimal("0.002")
    weight_decay: float = 1e-4
    lambdas: tuple[float, ...] = (0.25, 0.5, 0.75, 1.0)
    torch_seed: int = 7
    numpy_seed: int = 20261204
    threads: int = 4
    eval_target_chunk: int = 512


FREEZE_CONFIG = TrainingConfig()


@dataclass(frozen=True, slots=True)
class Checkpoint:
    step: int
    loss: float
    ratios: Mapping[float, float]


@dataclass(frozen=True, slots=True)
class TrainedModel:
    weights: AttentionWeights
    # 검증 달 B0 대비 기대 낙찰 비율. 평가 합은 torch float로 내고, 고른 값만 최단 표현 그대로 Decimal로 넘긴다.
    validation_ratio: Decimal
    chosen_step: int | None  # B0를 넘는 걸음이 없으면 None이다.
    train_unit_count: int
    validation_unit_count: int
    history: tuple[Checkpoint, ...]
    seconds: float


class TrainingDataError(RuntimeError):
    """학습할 단위가 없거나 손실이 유한하지 않다. 모형을 만들지 않고 멈춘다."""
