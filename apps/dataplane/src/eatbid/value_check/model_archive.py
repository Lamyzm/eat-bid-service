"""모듈 책임: 이미지에 실린 연구 달별 K2 모형(`value_check/archive/k2-<달>.npz`·메타)을 활성화하지 않는 모형 build로 보관해 재생이 읽게 한다.

지금 달 모형 올리기(`learned_pick/model_import.py`)는 올리자마자 활성화하고 앞 모형을 물린다. 지난 달 모형을 그 길로 올리면 지금 쓰는 값의
모형이 바뀌고, 물린 build는 되살리지 않으므로 되돌릴 길도 없다. 그래서 같은 검사(`model_row`)와 같은 저장소 쓰기(개시·채움·검증)를 쓰되
활성화만 하지 않는다 — `verified`로 남은 모형 build는 값 계산이 읽지 않고(활성만 읽는다) 재생만 읽는다(`reader.read_models`).

멱등 키는 지금 달 올리기와 같은 꼴(`k2-npz-v1-<sha 12자>`)이다. 키에 발행이 실리므로 발행이 바뀐 뒤 다시 부르면 같은 바이트가 새
build로 또 쌓일 수 있다 — 그래서 같은 sha256의 모형이 이미 활성·검증·물림으로 있으면 그 build를 쓰고 새로 쓰지 않는다. 운영 DB 쓰기라
제출은 사용자가 정한 뒤에만 한다.
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from decimal import Decimal
from importlib import resources
from typing import Any

from eatbid.learned_pick.model_import import (
    MODEL_IMPORT_VERSION,
    FrozenModel,
    ModelImportError,
    model_row,
)
from eatbid.learned_pick.store import LearnedPickBuildPlan, PsycopgLearnedPickStore
from eatbid.mart.history_schedule import read_history_schedule
from eatbid.transaction_scope import require_idle
from eatbid.value_check.results import ArchivedMonth, ModelArchiveResult

_NAME = re.compile(r"^k2-(\d{4}-\d{2})\.npz$")

_KNOWN_SQL = """
select distinct on (m.model_sha256) m.model_sha256, m.build_id
  from mart.learned_pick_model m
  join mart.build b on b.build_id = m.build_id
 where b.mart_name = 'learned_pick_model' and b.status in ('active', 'verified', 'superseded')
 order by m.model_sha256, m.build_id desc
"""


def archived_models() -> list[FrozenModel]:
    """이미지에 실린 달별 모형을 달 순서로 읽는다. 메타가 다른 달을 말하면 멈춘다."""
    folder = resources.files("eatbid.value_check").joinpath("archive")
    models: list[FrozenModel] = []
    names = sorted(entry.name for entry in folder.iterdir() if entry.is_file())
    for name in names:
        matched = _NAME.match(name)
        if matched is None:
            continue
        month = matched.group(1)
        meta_file = folder.joinpath(f"k2-{month}.json")
        if not meta_file.is_file():
            raise ModelImportError(f"{month} 모형의 메타가 이미지에 없다")
        # 비율·λ를 float로 거치지 않게 실수는 Decimal로 읽는다(지금 달 올리기와 같다).
        meta = json.loads(meta_file.read_text(encoding="utf-8"), parse_float=Decimal)
        if meta.get("opening_month") != month:
            raise ModelImportError(
                f"{month} 파일의 메타가 다른 개찰 달({meta.get('opening_month')})을 말한다"
            )
        models.append(
            FrozenModel(weights=folder.joinpath(name).read_bytes(), meta=meta)
        )
    if not models:
        raise ModelImportError("보관할 달별 모형이 이미지에 없다")
    return models


def _known_models(connection: Any) -> dict[str, int]:
    require_idle(
        connection,
        message="model archive read requires an idle connection",
        error_type=ModelImportError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        cursor.execute(_KNOWN_SQL)
        return {str(row[0]).strip(): int(row[1]) for row in cursor.fetchall()}


def archive_value_check_models(
    connection: Any,
    store: PsycopgLearnedPickStore,
    models: list[FrozenModel],
    *,
    as_of: datetime,
    built_at: datetime,
    build_sha: str,
    failure_category: str = "CONFIGURATION",
) -> ModelArchiveResult:
    # 모든 모형을 쓰기 전에 검사한다. 하나라도 메타와 다르면 아무것도 쓰지 않는다.
    rows = [model_row(model) for model in models]
    latest = read_history_schedule(connection).latest
    if latest is None:
        raise ModelImportError(
            "발행이 하나도 없어 모형 build의 입력 시점을 정할 수 없다"
        )
    known = _known_models(connection)
    archived: list[ArchivedMonth] = []
    for model, row in zip(models, rows, strict=True):
        month = str(model.meta["opening_month"])
        if row.model_sha256 in known:
            archived.append(
                ArchivedMonth(month, known[row.model_sha256], row.model_sha256, True)
            )
            continue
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
        if opened.status != "building":
            archived.append(
                ArchivedMonth(month, opened.build_id, row.model_sha256, reused=True)
            )
            continue
        try:
            store.fill_model(opened.build_id, row)
            store.verify_build(plan, opened.build_id, 1)
        except Exception:
            store.fail_build(opened.build_id, failure_category)
            raise
        archived.append(
            ArchivedMonth(month, opened.build_id, row.model_sha256, reused=False)
        )
    return ModelArchiveResult(status="verified", months=tuple(archived))
