"""학습 맞춤 운영 학습이 실제 PostgreSQL에서 모형 build를 운영 출처로 물리고, 같은 달을 다시 배우지 않고, 4일 아침 기대가
그 모형을 읽는지 확인한다(#284, ADR 0076 결정 4).

학습 자체(걸음·평가·λ 고르기)는 단위 시험과 연구 대조 도구가 본다. 여기서는 torch 없이 학습 단계만 바꿔 끼워 core 읽기 범위와
build 수명주기·행 모양을 본다. 세션 DB 하나를 나눠 쓰므로 build 시각은 `test_learned_pick`의 단조 시계에서 꺼낸다 — 다른 파일이
뒤에 모형 build를 물릴 때 활성 시각이 거꾸로 가지 않게 하려는 것이다.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

import pytest

from eatbid.learned_pick.market import month_index_of
from eatbid.learned_pick.model import load_weights, weights_sha256
from eatbid.learned_pick.model_import import frozen_model
from eatbid.learned_pick.store import PsycopgLearnedPickStore
from eatbid.learned_pick.train_config import (
    FREEZE_CONFIG,
    Checkpoint,
    TrainedModel,
    TrainingConfig,
)
from eatbid.learned_pick.train_job import (
    LearnedPickTrainError,
    train_calc_version,
    train_learned_pick_model,
)
from eatbid.learned_pick.train_store import TrainingStore
from eatbid.monitoring.expectations import EXPECTATIONS

from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import BUILD_SHA, _publish, _tick


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgLearnedPickStore:
    return PsycopgLearnedPickStore(pipeline_services.connection, migrated_db.connect)


@dataclass
class FakeTrainer:
    """torch 없이 학습 단계를 대신한다. 받은 창고와 달을 기록하고 동결 모형 가중치를 돌려준다."""

    chosen_step: int | None = 600
    calls: list[tuple[int, int, TrainingConfig]] = field(default_factory=list)

    def __call__(
        self,
        training_store: TrainingStore,
        award_month_index: int,
        config: TrainingConfig,
    ) -> tuple[TrainedModel, str]:
        self.calls.append((training_store.market.n_rounds, award_month_index, config))
        weights = load_weights(frozen_model("2026-12").weights)
        if self.chosen_step is None:
            weights = type(weights)(layers=weights.layers, mix=0.0)
        trained = TrainedModel(
            weights=weights,
            validation_ratio=Decimal("1.0476128847921877")
            if self.chosen_step
            else Decimal("1.0"),
            chosen_step=self.chosen_step,
            train_unit_count=52194,
            validation_unit_count=3120,
            history=(Checkpoint(step=300, loss=0.000725, ratios={1.0: 1.0432}),),
            seconds=1.5,
        )
        return trained, "2.11.0+cpu"


def _train(
    services: PipelineServices,
    store: PsycopgLearnedPickStore,
    trainer: FakeTrainer,
    award_month: str,
) -> Any:
    at = _tick()
    return train_learned_pick_model(
        services.connection,
        store,
        as_of=at,
        built_at=at,
        build_sha=BUILD_SHA,
        now=_tick,
        award_month=award_month,
        train=trainer,
    )


def _model_row(services: PipelineServices, build_id: int) -> dict[str, Any]:
    ((row,),) = fetch_all(
        services,
        """
            select json_build_object(
                     'trained_by', m.trained_by, 'award', m.award_month_kst::text,
                     'train_from', m.train_from_month_kst::text, 'train_to', m.train_to_month_kst::text,
                     'validation', m.validation_month_kst::text, 'ratio', m.validation_b0_ratio::text,
                     'lambda', m.lambda_value::text, 'step', m.chosen_step, 'units', m.train_unit_count,
                     'past', m.past_round_count, 'torch', m.torch_version, 'torch_seed', m.torch_seed,
                     'numpy_seed', m.numpy_seed, 'freeze', m.research_freeze_sha256,
                     'code', m.research_code_hash, 'sha', m.model_sha256,
                     'status', b.status, 'calc', b.calc_version, 'rows', b.row_count)
              from mart.learned_pick_model m join mart.build b using (build_id)
             where m.build_id = %s
            """,
        (build_id,),
    )
    return dict(row)


def _missing(services: PipelineServices, at: datetime) -> list[tuple[Any, ...]]:
    expectation = next(
        item for item in EXPECTATIONS if item.key == "learned-pick-model-missing"
    )
    return fetch_all(services, expectation.sql, {**expectation.parameters, "at": at})


def test_운영_학습은_모형을_운영_출처로_물리고_같은_달은_다시_배우지_않는다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore
) -> None:
    _publish(pipeline_services)
    trainer = FakeTrainer()

    first = _train(pipeline_services, store, trainer, "2027-01")
    again = _train(pipeline_services, store, trainer, "2027-01")

    assert (first.status, first.reason, first.chosen_step) == ("active", None, 600)
    assert first.build_id is not None
    # 원본 고정 파일의 공고(2025-11, 하한 90%)가 2025-03~2026-12 읽기 창 안에 있다.
    assert first.past_round_count >= 1
    assert [(rounds, month) for rounds, month, _ in trainer.calls] == [
        (first.past_round_count, month_index_of("2027-01"))
    ]
    assert trainer.calls[0][2] == FREEZE_CONFIG
    assert (again.status, again.reason, again.build_id) == (
        "skipped",
        "already-trained",
        None,
    )
    assert len(trainer.calls) == 1, (
        "같은 달 운영 모형이 활성이면 학습을 다시 부르지 않는다"
    )

    row = _model_row(pipeline_services, first.build_id)
    expected_sha = weights_sha256(frozen_model("2026-12").weights)
    assert row == {
        "trained_by": "operational",
        "award": "2027-01-01",
        "train_from": "2025-06-01",
        "train_to": "2026-11-01",
        "validation": "2026-12-01",
        "ratio": "1.047613",
        "lambda": "1.0000",
        "step": 600,
        "units": 52194,
        "past": first.past_round_count,
        "torch": "2.11.0+cpu",
        "torch_seed": 7,
        "numpy_seed": 20261204,
        "freeze": None,
        "code": None,
        "sha": first.model_sha256,
        "status": "active",
        "calc": train_calc_version("2027-01"),
        "rows": 1,
    }
    # 같은 가중치를 다시 썼으므로 내용 해시가 동결 모형과 같다 — npz 직렬화가 결정적이라는 뜻이기도 하다.
    assert first.model_sha256 == expected_sha
    assert pipeline_services.connection.info.transaction_status.name == "IDLE"


def test_B0를_넘는_걸음이_없으면_λ_0과_마지막_걸음을_적는다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore
) -> None:
    _publish(pipeline_services)

    result = _train(pipeline_services, store, FakeTrainer(chosen_step=None), "2027-02")

    assert (result.status, result.chosen_step, result.mix) == ("active", None, 0.0)
    assert result.build_id is not None
    row = _model_row(pipeline_services, result.build_id)
    assert (row["ratio"], row["lambda"], row["step"]) == (
        "1.000000",
        "0.0000",
        FREEZE_CONFIG.steps,
    )


def test_아직_오지_않은_달은_배우지_않고_멈춘다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore
) -> None:
    trainer = FakeTrainer()
    with pytest.raises(LearnedPickTrainError):
        train_learned_pick_model(
            pipeline_services.connection,
            store,
            as_of=datetime(2027, 1, 31, 14, 59, tzinfo=UTC),  # 2027-01-31 23:59 KST
            built_at=_tick(),
            build_sha=BUILD_SHA,
            now=_tick,
            award_month="2027-02",
            train=trainer,
        )
    assert trainer.calls == []


def test_그달_모형_없음_기대는_4일_09시_뒤에_활성_모형이_다른_달일_때만_울린다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore
) -> None:
    _publish(pipeline_services)
    result = _train(pipeline_services, store, FakeTrainer(), "2027-03")
    assert result.status == "active"
    assert result.build_id is not None

    # 2027-03-04 09:00 KST = 00:00 UTC.
    assert _missing(pipeline_services, datetime(2027, 3, 4, 0, 0, tzinfo=UTC)) == []
    # 4월 4일 08:59 KST는 아직 학습 회차와 다시 돌릴 여유 안이다.
    assert _missing(pipeline_services, datetime(2027, 4, 3, 23, 59, tzinfo=UTC)) == []
    rows = _missing(pipeline_services, datetime(2027, 4, 4, 0, 0, tzinfo=UTC))
    assert [(str(month), str(active), build) for month, _, active, build in rows] == [
        ("2027-04-01", "2027-03-01", result.build_id)
    ]
    # 2026-12는 연구 동결 모형을 손으로 올리는 달이라 이 기대가 보지 않는다.
    assert _missing(pipeline_services, datetime(2026, 12, 20, 0, 0, tzinfo=UTC)) == []
