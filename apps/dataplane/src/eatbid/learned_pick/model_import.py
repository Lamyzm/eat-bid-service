"""모듈 책임: 연구 동결 모형(npz와 메타 json)을 검사해 `mart.learned_pick_model` 한 줄의 모형 build로 올리고 활성화한다.

2026-12 한시 보완(ADR 0076): 12월 값은 운영 학습 대신 연구 PC가 동결한 모형을 쓴다. 이미지에 실린 `frozen/k2-<달>.npz`와 메타를
읽어, 바이트의 sha256이 메타와 같고 형식·모양·λ가 맞을 때만 올린다. 하나라도 다르면 쓰지 않고 멈춘다 — 다른 모형이 같은 이름으로
올라가면 화면 장부의 판(모형 sha256 앞 12자리)이 다른 계산을 가리킨다.

모형 build의 계보 입력(release·발행)은 올리는 시각의 마지막 발행이다. 연구 모형이 실제로 읽은 자료 시점은 메타의 `data_fingerprint`와
연구 동결 기록이 소유하고, 이 build는 "어느 발행까지 반영된 운영 DB에 올렸나"만 말한다. 운영 DB 쓰기는 사용자가 정한 뒤에만 부른다.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from importlib import resources
from typing import Any

from eatbid.learned_pick.grid import MINIMUM_ROUNDS, WINDOW_MONTHS
from eatbid.learned_pick.market import month_index_of
from eatbid.learned_pick.model import (
    FORMAT,
    ModelFormatError,
    load_weights,
    weights_sha256,
)
from eatbid.learned_pick.results import ModelImportResult
from eatbid.learned_pick.store import (
    LearnedPickBuildPlan,
    LearnedPickModelRow,
    PsycopgLearnedPickStore,
)
from eatbid.learned_pick.values_job import WEIGHTS_FORMAT
from eatbid.mart.history_schedule import read_history_schedule

# 모형 build 계산 규칙의 판이다. 같은 모형 바이트를 같은 발행에 두 번 올리면 같은 build 하나가 된다.
MODEL_IMPORT_VERSION = "k2-npz-v1"
_TRAINERS = frozenset({"operational", "research-freeze"})


class ModelImportError(RuntimeError):
    """올릴 모형 묶음이 그 메타와 맞지 않는다."""


@dataclass(frozen=True, slots=True)
class FrozenModel:
    weights: bytes
    meta: dict[str, Any]


def frozen_model(month: str) -> FrozenModel:
    """이미지에 실린 연구 동결 모형을 읽는다. 없는 달이면 멈춘다."""
    folder = resources.files("eatbid.learned_pick").joinpath("frozen")
    weights_file = folder.joinpath(f"k2-{month}.npz")
    meta_file = folder.joinpath(f"k2-{month}.json")
    if not weights_file.is_file() or not meta_file.is_file():
        raise ModelImportError(f"{month} 동결 모형이 이미지에 없다")
    # 비율·λ를 float로 거치지 않게 실수는 Decimal로 읽는다.
    meta = json.loads(meta_file.read_text(encoding="utf-8"), parse_float=Decimal)
    if meta.get("opening_month") != month:
        raise ModelImportError(
            f"{month} 파일의 메타가 다른 개찰 달({meta.get('opening_month')})을 말한다"
        )
    return FrozenModel(weights=weights_file.read_bytes(), meta=meta)


def _first_day(month: str) -> date:
    month_index = month_index_of(month)
    return date(month_index // 12, month_index % 12 + 1, 1)


def model_row(model: FrozenModel) -> LearnedPickModelRow:
    """메타를 표 한 줄로 옮긴다. 바이트·형식·λ·입력 수가 메타와 다르면 멈춘다."""
    meta = model.meta
    if meta.get("format") != FORMAT:
        raise ModelImportError(f"메타의 형식이 {FORMAT}가 아니다: {meta.get('format')}")
    sha = weights_sha256(model.weights)
    if sha != meta.get("weights_sha256"):
        raise ModelImportError("모형 바이트의 sha256이 메타와 다르다")
    try:
        weights = load_weights(model.weights)
    except ModelFormatError as error:
        raise ModelImportError(f"모형 바이트를 읽을 수 없다: {error}") from error
    mix = Decimal(meta["lambda"])
    if Decimal(repr(weights.mix)) != mix:
        raise ModelImportError("npz 안의 λ가 메타와 다르다")
    if int(meta["n_in"]) != weights.n_in or int(meta["hidden"]) != weights.hidden:
        raise ModelImportError("메타의 입력 수·은닉 크기가 가중치와 다르다")
    trained_by = str(meta["trained_by"])
    if trained_by not in _TRAINERS:
        raise ModelImportError(f"모르는 학습 주체다: {trained_by}")
    research = trained_by == "research-freeze"
    first_month, last_month = (str(month) for month in meta["train_unit_months"])
    return LearnedPickModelRow(
        award_month_kst=_first_day(str(meta["opening_month"])),
        weights=model.weights,
        weights_format=WEIGHTS_FORMAT,
        model_sha256=sha,
        trained_by="research-freeze" if research else "operational",
        research_freeze_sha256=str(meta["source_pt_sha256"]) if research else None,
        research_code_hash=str(meta["code_hash"]) if research else None,
        train_from_month_kst=_first_day(first_month),
        train_to_month_kst=_first_day(last_month),
        validation_month_kst=_first_day(str(meta["validation_month"])),
        validation_b0_ratio=Decimal(meta["validation_ratio_vs_b0"]).quantize(
            Decimal("0.000001")
        ),
        lambda_value=mix.quantize(Decimal("0.0001")),
        chosen_step=int(meta["validation_step"]),
        train_unit_count=int(meta["train_units"]),
        past_round_count=int(meta["n_past_rounds"]),
        # 값 계산 코드가 쓰는 기억 창·하한이다. 모형이 그 조건으로 배웠다는 사실은 연구 동결 기록이 소유한다.
        memory_window_months=WINDOW_MONTHS,
        memory_minimum_rounds=MINIMUM_ROUNDS,
        torch_version=str(meta["torch"]) if meta.get("torch") else None,
        torch_seed=int(meta["seeds"]["torch"]),
        numpy_seed=int(meta["seeds"]["numpy"]),
    )


def import_learned_pick_model(
    connection: Any,
    store: PsycopgLearnedPickStore,
    model: FrozenModel,
    *,
    as_of: datetime,
    built_at: datetime,
    build_sha: str,
    failure_category: str = "CONFIGURATION",
) -> ModelImportResult:
    row = model_row(model)
    latest = read_history_schedule(connection).latest
    if latest is None:
        raise ModelImportError(
            "발행이 하나도 없어 모형 build의 입력 시점을 정할 수 없다"
        )
    plan = LearnedPickBuildPlan(
        mart_name="learned_pick_model",
        source_release_id=latest.source_release_id,
        publication_id=latest.publication_id,
        calc_version=f"{MODEL_IMPORT_VERSION}-{row.model_sha256[:12]}",
        builder_version=build_sha,
        as_of=as_of,
        started_at=built_at,
        computed_at=built_at,
    )
    opened = store.open_build(plan)
    award_month = str(model.meta["opening_month"])
    if opened.status == "active":
        return ModelImportResult(
            status="active",
            build_id=opened.build_id,
            award_month=award_month,
            model_sha256=row.model_sha256,
            reused=True,
        )
    try:
        if opened.status == "building":
            store.fill_model(opened.build_id, row)
            store.verify_build(plan, opened.build_id, 1)
        store.activate_build(plan, opened.build_id)
    except Exception:
        store.fail_build(opened.build_id, failure_category)
        raise
    return ModelImportResult(
        status="active",
        build_id=opened.build_id,
        award_month=award_month,
        model_sha256=row.model_sha256,
        reused=False,
    )
