"""업체 재생이 실패한 뒤의 길을 실제 PostgreSQL로 본다(#1308): 일시 오류는 정한 횟수까지 다시 계산하고, 계산 오류는 되풀이하지 않고,
실패한 build와 같은 키로 다시 막히지 않고, 등록 업체의 실패도 감시에 걸린다.

기준 시각은 `test_value_check_replay.py`가 쓴 달들보다 뒤라 앞 시험의 성적이 있어도 달 넘김으로 다시 매긴다.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import timedelta
from typing import Any

import psycopg
import pytest

from eatbid.monitoring.expectations import EXPECTATIONS
from eatbid.value_check import job
from eatbid.value_check.store import PsycopgValueCheckStore

from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import _business_number_of, _end_all_passes, _grant
from .test_value_check_replay import (
    AS_OF,
    BUILD_SHA,
    _add,
    _published_firm,
    _remove,
    _run,
    _scores,
    _tick,
)


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgValueCheckStore:
    return PsycopgValueCheckStore(pipeline_services.connection, migrated_db.connect)


@pytest.fixture(autouse=True)
def clean_targets(pipeline_services: PipelineServices) -> Iterator[None]:
    def clean() -> None:
        with (
            pipeline_services.connection.transaction(),
            pipeline_services.connection.cursor() as cursor,
        ):
            cursor.execute(
                "update app.value_check_target set removed_at = now(), removed_by_principal_id = added_by_principal_id where removed_at is null"
            )
        _end_all_passes(pipeline_services)

    clean()
    yield
    clean()


def _last_build(services: PipelineServices) -> tuple[int, str, str | None]:
    ((build_id, status, category),) = fetch_all(
        services,
        """
        select build_id, status, failure_category from mart.build
         where mart_name = 'value_model_score' order by build_id desc limit 1
        """,
    )
    return int(build_id), str(status), category


def _expectation(services: PipelineServices, key: str, party: int) -> list[str]:
    """그 기대가 이 업체를 두고 낸 위반의 마지막 계산 상태들이다."""
    expectation = next(item for item in EXPECTATIONS if item.key == key)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(expectation.sql, expectation.parameters)
        names = [column.name for column in cursor.description or ()]
        rows = [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]
    return [
        str(row["last_run_status"]) for row in rows if row["supplier_party_id"] == party
    ]


def _raises(error: Exception) -> Any:
    def broken(*_: object, **__: object) -> Any:
        raise error

    return broken


def test_재생_중에_DB_연결이_끊기면_일시_오류로_남기고_다음_회차가_같은_달을_다시_계산한다(
    pipeline_services: PipelineServices,
    migrated_db: MigratedDatabase,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party = _published_firm(pipeline_services)
    _add(pipeline_services, party)
    as_of = AS_OF + timedelta(days=150)
    original = job.score_firm
    connection = migrated_db.connect()

    def cut_then_score(*args: Any, **kwargs: Any) -> Any:
        with pipeline_services.connection.transaction():
            pipeline_services.connection.execute(
                "select pg_terminate_backend(%s)", (connection.info.backend_pid,)
            )
        return original(*args, **kwargs)

    monkeypatch.setattr(job, "score_firm", cut_then_score)
    with pytest.raises(psycopg.OperationalError):
        job.run_value_check_replay(
            connection,
            PsycopgValueCheckStore(connection, migrated_db.connect),
            as_of=as_of,
            built_at=_tick(),
            build_sha=BUILD_SHA,
        )
    connection.close()
    failed_id, status, category = _last_build(pipeline_services)
    assert (status, category) == ("failed", "TRANSIENT_NETWORK")

    monkeypatch.undo()
    again = _run(pipeline_services, store, as_of)

    assert (again.status, again.supplier_party_id) == ("active", party)
    assert again.build_id is not None and again.build_id > failed_id
    # 다시 계산한 성적은 한 번에 성공한 회차와 같은 꼴이다.
    assert (
        len([r for r in _scores(pipeline_services, again.build_id) if r[0] == party])
        == 36
    )


def test_일시_오류가_이어지면_세_번까지만_계산하고_멈춘다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party = _published_firm(pipeline_services)
    _add(pipeline_services, party)
    as_of = AS_OF + timedelta(days=181)
    monkeypatch.setattr(
        job, "score_firm", _raises(psycopg.errors.AdminShutdown("시험이 낸 끊김"))
    )

    for _ in range(3):
        with pytest.raises(psycopg.errors.AdminShutdown):
            _run(pipeline_services, store, as_of)
    monkeypatch.undo()
    stopped = _run(pipeline_services, store, as_of)

    assert stopped.supplier_party_id is None and stopped.waiting_targets == 1
    assert _expectation(pipeline_services, "value-check-target-waiting", party) == [
        "failed"
    ]


def test_계산_오류_뒤에_운영자가_다시_넣으면_실패한_build와_다른_키로_다시_계산한다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party = _published_firm(pipeline_services)
    as_of = AS_OF + timedelta(days=212)
    # 앞 시험이 남긴 성적 줄을 먼저 뺀다. 실패 뒤에 빼기 회차가 끼면 활성 build가 바뀌어 키 충돌이 가려진다.
    _run(pipeline_services, store, as_of)
    target = _add(pipeline_services, party)
    monkeypatch.setattr(
        job, "score_firm", _raises(job.ValueCheckComputeError("시험이 낸 계산 오류"))
    )
    with pytest.raises(job.ValueCheckComputeError):
        _run(pipeline_services, store, as_of)
    failed_id, _, category = _last_build(pipeline_services)
    assert category == "CONFIGURATION"
    monkeypatch.undo()
    assert _run(pipeline_services, store, as_of).supplier_party_id is None

    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "update app.value_check_target set added_at = %s where value_check_target_id = %s",
            (_tick(), target),
        )
    again = _run(pipeline_services, store, as_of)

    assert (again.status, again.supplier_party_id) == ("active", party)
    assert again.build_id is not None and again.build_id > failed_id


@pytest.fixture
def scored_pair(
    pipeline_services: PipelineServices, store: PsycopgValueCheckStore
) -> tuple[int, int, Any]:
    """둘 다 이번 달 성적이 있고 그중 하나를 방금 뺀 상태다. 다음 회차의 할 일은 빼기뿐이다."""
    party = _published_firm(pipeline_services)
    target = _add(pipeline_services, party)
    stays = party + 910_000
    _add(pipeline_services, stays)
    as_of = AS_OF + timedelta(days=243)
    while _run(pipeline_services, store, as_of).status == "active":
        pass
    _remove(pipeline_services, target)
    return party, stays, as_of


def _parties(services: PipelineServices, build_id: int | None) -> set[int]:
    assert build_id is not None
    return {int(row[0]) for row in _scores(services, build_id)}


def test_뺄_업체만_있는_회차가_일시_오류로_실패해도_다음_회차가_뺀다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    scored_pair: tuple[int, int, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """전에는 실패한 build와 키가 같아 그 달 내내 5분마다 같은 오류로 죽었다."""
    _, stays, as_of = scored_pair
    monkeypatch.setattr(
        store, "fill", _raises(psycopg.errors.AdminShutdown("시험이 낸 끊김"))
    )
    with pytest.raises(psycopg.errors.AdminShutdown):
        _run(pipeline_services, store, as_of)
    monkeypatch.undo()

    result = _run(pipeline_services, store, as_of)

    assert (result.status, result.dropped_targets) == ("active", 1)
    assert _parties(pipeline_services, result.build_id) == {stays}


def test_빼기가_일시_오류가_아닌_까닭으로_실패하면_되풀이하지_않고_감시에_남고_다음_계산이_함께_뺀다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    scored_pair: tuple[int, int, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party, stays, as_of = scored_pair
    monkeypatch.setattr(store, "fill", _raises(ValueError("시험이 낸 빼기 오류")))
    with pytest.raises(ValueError, match="빼기 오류"):
        _run(pipeline_services, store, as_of)
    failed_id, _, _ = _last_build(pipeline_services)
    monkeypatch.undo()

    stopped = _run(pipeline_services, store, as_of)

    assert (stopped.status, stopped.reason) == ("skipped", "drop-failed")
    assert _last_build(pipeline_services)[0] == failed_id
    assert _expectation(pipeline_services, "value-check-drop-stuck", party) == [
        "failed"
    ]

    newcomer = party + 920_000
    _add(pipeline_services, newcomer)
    computed = _run(pipeline_services, store, as_of)
    assert computed.supplier_party_id == newcomer
    assert _parties(pipeline_services, computed.build_id) == {stays, newcomer}
    assert _expectation(pipeline_services, "value-check-drop-stuck", party) == []


def test_값을_받는_등록_업체의_성적_계산이_실패해도_감시에_걸린다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """확인 대상이 아닌 고객 업체다. 지난달까지 성적이 있던 업체가 이번 달 계산에 실패한 경우도 잡는다."""
    party = _published_firm(pipeline_services)
    _grant(pipeline_services, _business_number_of(pipeline_services, party))
    as_of = AS_OF + timedelta(days=273)
    assert _run(pipeline_services, store, as_of).supplier_party_id == party
    key = "value-check-target-waiting"

    monkeypatch.setattr(
        job, "score_firm", _raises(job.ValueCheckComputeError("시험이 낸 계산 오류"))
    )
    with pytest.raises(job.ValueCheckComputeError):
        _run(pipeline_services, store, as_of + timedelta(days=31))

    assert _expectation(pipeline_services, key, party) == ["failed"]
