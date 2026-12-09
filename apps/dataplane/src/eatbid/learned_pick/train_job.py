"""모듈 책임: 개찰 달 M의 학습 맞춤 모형을 운영에서 학습해 `mart.learned_pick_model` 모형 build 하나로 쓰고 검증 뒤 원자적으로 활성화한다.

ADR 0076 결정 4: 학습 창은 2025-06(연구 동결본과 같은 고정 시작)부터 M−2달, 검증은 M−1달이다. 기억과 시장 집계가 앞 석 달을 읽으므로
core는 2025-03부터 읽는다 — 더 앞을 읽으면 2025-03~05 공고의 예상 참여 수가 연구와 다른 자료로 계산된다. 시작할 때 그 시각까지 발행된
마지막 publication을 입력 시점으로 고정해 build에 남긴다. 지난 공고 수는 기록만 하고 멈춤 조건으로 쓰지 않는다.

멱등: 같은 달 운영 모형이 이미 활성이면 다시 배우지 않고 성공한다(재시도·손 실행이 다른 발행으로 모형을 바꾸지 않게). 연구 동결 모형이
활성이면 운영 모형으로 바꾼다 — 2027-01부터 원래 결정으로 돌아간다는 ADR 0076 "2026-12 한시 보완"의 마지막 문단이다.
학습은 build를 열기 전에 한다. 한 시간 가까운 학습 동안 building 줄을 들고 있지 않으려는 것이다.
"""

from __future__ import annotations

import sys
import time
from collections.abc import Callable
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from eatbid.learned_pick.grid import MINIMUM_ROUNDS, WINDOW_MONTHS
from eatbid.learned_pick.market import PastMarket, month_index_of, month_name_of
from eatbid.learned_pick.model import dump_weights, weights_sha256
from eatbid.learned_pick.reader import _read_past
from eatbid.learned_pick.store import (
    LearnedPickBuildPlan,
    LearnedPickModelRow,
    PsycopgLearnedPickStore,
)
from eatbid.learned_pick.train_config import FREEZE_CONFIG, TrainedModel, TrainingConfig
from eatbid.learned_pick.train_result import CheckpointRecord, LearnedPickTrainResult
from eatbid.learned_pick.train_store import TrainingStore
from eatbid.learned_pick.values_job import WEIGHTS_FORMAT
from eatbid.mart.history_schedule import read_history_schedule
from eatbid.pipeline.collection_window import SEOUL_TIME
from eatbid.transaction_scope import require_idle

# 학습 규칙의 판이다. 학습 흐름·인자·창을 바꾸면 올린다. 모형 build 멱등 키 `k2t1-<달>`에 실린다.
TRAIN_RULE_VERSION = "k2t1"
# 연구 자료의 첫 달과 첫 학습 단위 달이다(ADR 0076 결정 4). 창을 넓히는 것은 연구 채점을 거친 새 결정으로만 한다.
DATA_FIRST_MONTH = "2025-03"
TRAIN_FIRST_MONTH = "2025-06"

_ACTIVE_MODEL_SQL = """
select (extract(year from m.award_month_kst)::int * 12 + extract(month from m.award_month_kst)::int - 1),
       m.trained_by
  from mart.learned_pick_model m
  join mart.build b on b.build_id = m.build_id
 where b.mart_name = 'learned_pick_model' and b.status = 'active'
"""


class LearnedPickTrainError(RuntimeError):
    """학습할 달이 아직 오지 않았거나 입력 시점을 정할 수 없다."""


def train_calc_version(award_month: str) -> str:
    return f"{TRAIN_RULE_VERSION}-{award_month}"


def _first_day(month_index: int) -> date:
    return date(month_index // 12, month_index % 12 + 1, 1)


def _active_model(connection: Any) -> tuple[int, str] | None:
    require_idle(
        connection,
        message="learned pick train requires an idle connection",
        error_type=LearnedPickTrainError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        cursor.execute(_ACTIVE_MODEL_SQL)
        rows = cursor.fetchall()
    if len(rows) > 1:
        raise LearnedPickTrainError("활성 모형 build가 둘 이상이다")
    return (int(rows[0][0]), str(rows[0][1])) if rows else None


def _read_market(connection: Any, award_month_index: int) -> PastMarket:
    """2025-03부터 M−1달까지의 하한 90% 지난 공고와 투찰을 한 반복 가능 읽기 스냅숏에서 읽는다. 쓰지 않는다."""
    require_idle(
        connection,
        message="learned pick train read requires an idle connection",
        error_type=LearnedPickTrainError,
    )
    window = award_month_index - month_index_of(DATA_FIRST_MONTH)
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction isolation level repeatable read, read only")
        past = _read_past(cursor, award_month_index, window)
    return PastMarket(past.rounds, past.bids)


def _peak_memory_mib() -> int | None:
    if (
        sys.platform == "win32"
    ):  # Windows에는 `resource`가 없다. 운영(리눅스)에서만 잰다.
        return None
    import resource

    return int(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024)


def model_row(
    trained: TrainedModel,
    *,
    award_month_index: int,
    past_round_count: int,
    config: TrainingConfig,
    torch_version: str,
) -> LearnedPickModelRow:
    payload = dump_weights(trained.weights)
    return LearnedPickModelRow(
        award_month_kst=_first_day(award_month_index),
        weights=payload,
        weights_format=WEIGHTS_FORMAT,
        model_sha256=weights_sha256(payload),
        trained_by="operational",
        research_freeze_sha256=None,
        research_code_hash=None,
        train_from_month_kst=_first_day(month_index_of(TRAIN_FIRST_MONTH)),
        train_to_month_kst=_first_day(award_month_index - 2),
        validation_month_kst=_first_day(award_month_index - 1),
        validation_b0_ratio=trained.validation_ratio.quantize(Decimal("0.000001")),
        lambda_value=Decimal(repr(trained.weights.mix)).quantize(Decimal("0.0001")),
        # B0를 넘는 걸음이 없으면 처음 가중치와 λ=0이 남는다. λ=0이면 가중치·걸음이 값에 닿지 않고, 표의 걸음 열은 양수여야 하므로
        # 학습한 마지막 걸음을 적는다. 그 사실은 검증 비율 1.0과 λ 0으로 함께 읽힌다.
        chosen_step=trained.chosen_step or config.steps,
        train_unit_count=trained.train_unit_count,
        past_round_count=past_round_count,
        memory_window_months=WINDOW_MONTHS,
        memory_minimum_rounds=MINIMUM_ROUNDS,
        torch_version=torch_version,
        torch_seed=config.torch_seed,
        numpy_seed=config.numpy_seed,
    )


def _log(message: str) -> None:
    # workflow 로그에 걸음마다 진행을 남긴다. 결과 문서는 끝나야 나오므로, 한 시간 동안 조용하면 멈춘 것과 구별할 수 없다.
    print(f"[learned-pick-train] {message}", file=sys.stderr, flush=True)


# (창고, 개찰 달, 인자) → (모형, torch 판). 시험은 torch 없이 DB 흐름을 보려고 바꿔 끼운다.
TrainFunction = Callable[[TrainingStore, int, TrainingConfig], tuple[TrainedModel, str]]


def train_with_torch(
    store: TrainingStore, award_month_index: int, config: TrainingConfig
) -> tuple[TrainedModel, str]:
    # torch는 여기서만 적재한다. `learn` 꼴 이미지에만 있고 CI 타입체크 환경에는 없다.
    import torch  # pyright: ignore[reportMissingImports]

    from eatbid.learned_pick.trainer import Trainer

    trainer = Trainer(
        store,
        award_month=award_month_index,
        first_train_month=month_index_of(TRAIN_FIRST_MONTH),
        config=config,
        log=_log,
    )
    return trainer.train(), str(torch.__version__)


def train_learned_pick_model(
    connection: Any,
    store: PsycopgLearnedPickStore,
    *,
    as_of: datetime,
    built_at: datetime,
    build_sha: str,
    now: Callable[[], datetime],
    award_month: str | None = None,
    config: TrainingConfig = FREEZE_CONFIG,
    train: TrainFunction | None = None,
    failure_category: str = "CONFIGURATION",
) -> LearnedPickTrainResult:
    seoul = as_of.astimezone(SEOUL_TIME)
    current = seoul.year * 12 + seoul.month - 1
    award_month_index = current if award_month is None else month_index_of(award_month)
    month = month_name_of(award_month_index)
    if award_month_index > current:
        raise LearnedPickTrainError(
            f"{month} 모형은 검증 달 {month_name_of(award_month_index - 1)}이 끝난 뒤에만 배운다"
        )
    if award_month_index - 2 < month_index_of(TRAIN_FIRST_MONTH):
        raise LearnedPickTrainError(f"{month} 모형은 학습 단위 달이 없다")
    active = _active_model(connection)
    if active is not None and active == (award_month_index, "operational"):
        return LearnedPickTrainResult(
            status="skipped", reason="already-trained", award_month=month
        )
    latest = read_history_schedule(connection).latest
    if latest is None:
        return LearnedPickTrainResult(
            status="skipped", reason="no-publication", award_month=month
        )

    started = time.monotonic()
    market = _read_market(connection, award_month_index)
    read_seconds = time.monotonic() - started
    _log(
        f"{month} 읽기 {market.n_rounds}공고 {len(market.bids['party'])}투찰 {read_seconds:.0f}s"
    )
    started = time.monotonic()
    training_store = TrainingStore(market)
    store_seconds = time.monotonic() - started
    _log(f"창고 {training_store.pair_count}짝 {store_seconds:.0f}s")

    trained, torch_version = (train or train_with_torch)(
        training_store, award_month_index, config
    )
    row = model_row(
        trained,
        award_month_index=award_month_index,
        past_round_count=market.n_rounds,
        config=config,
        torch_version=torch_version,
    )
    computed_at = now()
    plan = LearnedPickBuildPlan(
        mart_name="learned_pick_model",
        source_release_id=latest.source_release_id,
        publication_id=latest.publication_id,
        calc_version=train_calc_version(month),
        builder_version=build_sha,
        as_of=as_of,
        started_at=built_at,
        computed_at=computed_at,
    )
    opened = store.open_build(plan)
    if opened.status != "active":
        try:
            if opened.status == "building":
                store.fill_model(opened.build_id, row)
                store.verify_build(plan, opened.build_id, 1)
            store.activate_build(plan, opened.build_id)
        except Exception:
            store.fail_build(opened.build_id, failure_category)
            raise
    return LearnedPickTrainResult(
        status="active",
        reason="already-active" if opened.status == "active" else None,
        award_month=month,
        build_id=opened.build_id,
        model_sha256=row.model_sha256,
        validation_ratio=trained.validation_ratio,
        mix=trained.weights.mix,
        chosen_step=trained.chosen_step,
        train_unit_count=trained.train_unit_count,
        validation_unit_count=trained.validation_unit_count,
        past_round_count=market.n_rounds,
        past_bid_count=len(market.bids["party"]),
        pair_count=training_store.pair_count,
        history=tuple(
            CheckpointRecord(
                step=c.step,
                loss=c.loss,
                ratios=tuple((lam, r) for lam, r in c.ratios.items()),
            )
            for c in trained.history
        ),
        read_seconds=read_seconds,
        store_seconds=store_seconds,
        train_seconds=trained.seconds,
        peak_memory_mib=_peak_memory_mib(),
    )
