"""업체 재생이 실패한 뒤의 길을 실제 PostgreSQL로 본다(#1308): 일시 오류는 정한 횟수까지 다시 계산하고, 계산 오류는 되풀이하지 않고,
실패한 build와 같은 키로 다시 막히지 않고, 등록 업체의 실패도 감시에 걸린다.

이 파일의 발행은 학습 맞춤 시험의 발행보다 늦어 최신 발행으로 남으므로 다른 파일과 DB를 나눠 쓰지 않는다.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import psycopg
import pytest

from eatbid.monitoring.expectations import EXPECTATIONS
from eatbid.value_check import job
from eatbid.value_check.reader import read_check_state
from eatbid.value_check.store import PsycopgValueCheckStore

from . import conftest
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

migrated_db = conftest.fresh_db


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


@pytest.mark.parametrize("stage", ["fill", "verify_build"])
def test_뺄_업체만_있는_회차가_일시_오류로_실패해도_다음_회차가_뺀다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    scored_pair: tuple[int, int, Any],
    stage: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """전에는 실패한 build와 키가 같아 그 달 내내 5분마다 같은 오류로 죽었다."""
    _, stays, as_of = scored_pair
    monkeypatch.setattr(
        store, stage, _raises(psycopg.errors.AdminShutdown("시험이 낸 끊김"))
    )
    with pytest.raises(psycopg.errors.AdminShutdown):
        _run(pipeline_services, store, as_of)
    monkeypatch.undo()

    result = _run(pipeline_services, store, as_of)

    assert (result.status, result.dropped_targets) == ("active", 1)
    assert _parties(pipeline_services, result.build_id) == {stays}


@pytest.mark.parametrize("stage", ["fill", "verify_build"])
def test_빼기가_일시_오류가_아닌_까닭으로_실패하면_되풀이하지_않고_감시에_남고_다음_계산이_함께_뺀다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    scored_pair: tuple[int, int, Any],
    stage: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party, stays, as_of = scored_pair
    monkeypatch.setattr(store, stage, _raises(ValueError("시험이 낸 빼기 오류")))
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


def test_이어진_일시_오류는_성공이_끼면_새로_세고_결과를_못_남긴_회차는_끊지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party = _published_firm(pipeline_services)
    target = _add(pipeline_services, party)
    companion = _add(pipeline_services, party + 930_000)
    as_of = AS_OF + timedelta(days=304)

    def attempts() -> int:
        run = read_check_state(pipeline_services.connection).last_runs[party]
        return len(run.transient_failures)

    def fail() -> int:
        with monkeypatch.context() as patch:
            patch.setattr(
                job, "score_firm", _raises(psycopg.errors.AdminShutdown("끊김"))
            )
            with pytest.raises(psycopg.errors.AdminShutdown):
                _run(pipeline_services, store, as_of)
        return _last_build(pipeline_services)[0]

    fail()
    fail()
    assert attempts() == 2
    assert _run(pipeline_services, store, as_of).supplier_party_id == party
    assert attempts() == 0
    assert _run(pipeline_services, store, as_of).supplier_party_id == party + 930_000

    with pipeline_services.connection.transaction():
        pipeline_services.connection.execute(
            "update app.value_check_target set period_months = 24 where value_check_target_id = %s",
            (target,),
        )
    fail()
    # DB가 내려가 실패를 적지 못하면 build가 `building`으로 남는다. 그 사이 다른 업체가 빠져 키가 바뀌면 다음 회차는 그
    # build를 이어받지 않는다.
    with monkeypatch.context() as patch:
        patch.setattr(store, "fail_build", lambda *_: None)
        dead = fail()
    assert _last_build(pipeline_services) == (dead, "building", None)
    _remove(pipeline_services, companion)
    assert fail() > dead
    assert attempts() == 2


def test_값을_받는_등록_업체의_성적_계산이_실패해도_감시에_걸린다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """확인 대상이 아닌 고객 업체다. 감시는 실제 시계로 판정하므로 지금을 기준으로 재생한다 — 뒤 시험이 달 넘김을 못 쓰게 되니 이 파일 맨
    끝에 둔다. 달 넘김 뒤의 실패도 마지막 실행이 활성 성적보다 뒤의 실패라는 점에서 이 경우와 같다."""
    key = "value-check-target-waiting"
    party = _published_firm(pipeline_services)
    _grant(pipeline_services, _business_number_of(pipeline_services, party))
    now = datetime.now(UTC)
    assert _run(pipeline_services, store, now).supplier_party_id == party
    assert _expectation(pipeline_services, key, party) == []

    # 활성 성적은 이번 달 것이라 늦은 달 조건은 거짓이다. 더 긴 기간의 다시 계산만 실패한다.
    target = _add(pipeline_services, party)
    with pipeline_services.connection.transaction():
        pipeline_services.connection.execute(
            "update app.value_check_target set period_months = 24 where value_check_target_id = %s",
            (target,),
        )
    monkeypatch.setattr(
        job, "score_firm", _raises(job.ValueCheckComputeError("시험이 낸 계산 오류"))
    )
    with pytest.raises(job.ValueCheckComputeError):
        _run(pipeline_services, store, now)
    assert _expectation(pipeline_services, key, party) == ["failed"]

    # 긴 기간을 거두면 12달 성적이 이미 있어 할 일이 없으므로 닫힌다.
    _remove(pipeline_services, target)
    assert _expectation(pipeline_services, key, party) == []


def test_등록_업체의_성적이_한_번도_계산되지_못했으면_감시에_걸린다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party = _published_firm(pipeline_services)
    _run(pipeline_services, store, datetime.now(UTC))
    workspace = _grant(pipeline_services, _business_number_of(pipeline_services, party))
    with pipeline_services.connection.transaction():
        # 대상이 된 시각은 이용권·등록·업체 관측 가운데 가장 늦은 것이다. 셋 다 한 시간 앞으로 옮긴다.
        pipeline_services.connection.execute(
            "update app.registered_business set registered_at = now() - interval '1 hour' where workspace_id = %s",
            (workspace,),
        )
        pipeline_services.connection.execute(
            "update core.supplier_party set created_at = least(created_at, now() - interval '1 hour') where supplier_party_id = %s",
            (party,),
        )
    monkeypatch.setattr(
        job, "score_firm", _raises(job.ValueCheckComputeError("시험이 낸 계산 오류"))
    )
    with pytest.raises(job.ValueCheckComputeError):
        _run(pipeline_services, store, datetime.now(UTC))

    assert _expectation(pipeline_services, "value-check-target-waiting", party) == [
        "failed"
    ]


def _waiting(services: PipelineServices) -> set[int]:
    expectation = next(
        item for item in EXPECTATIONS if item.key == "value-check-target-waiting"
    )
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(expectation.sql, expectation.parameters)
        # 첫 열이 업체 번호다(`key_columns`).
        return {int(row[0]) for row in cursor.fetchall()}


def test_사업장_열_곳을_한꺼번에_넣으면_줄이_움직이는_동안은_알리지_않고_멈추거나_혼자_남으면_알린다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """줄이 멈췄는지는 실제 시계로 판정한다. 방금 시작한 계산을 남기므로 이 파일 맨 끝에 둔다(#1323)."""
    _published_firm(pipeline_services)
    # 한 공고의 투찰 업체가 열 곳이 안 돼 합성 번호를 쓴다. 투찰이 없는 업체도 줄에 서고 계산된다.
    parties = list(range(9_100_001, 9_100_011))
    for party in parties:
        _add(pipeline_services, party)

    def added(ago: timedelta) -> None:
        with pipeline_services.connection.transaction():
            pipeline_services.connection.execute(
                "update app.value_check_target set added_at = %s where removed_at is null",
                (datetime.now(UTC) - ago,),
            )

    def run(started_ago: timedelta) -> Any:
        now = datetime.now(UTC)
        return job.run_value_check_replay(
            pipeline_services.connection,
            store,
            as_of=now,
            built_at=now - started_ago,
            build_sha=BUILD_SHA,
        )

    # 넣은 지 45분인데 마지막 계산이 40분 전에 시작됐다: 줄이 멈췄다.
    added(timedelta(minutes=45))
    first = run(timedelta(minutes=40)).supplier_party_id
    waiting = set(parties) - {first}
    assert _waiting(pipeline_services) == waiting

    # 방금 시작했지만 결론을 못 남기고 죽은 회차는 줄이 움직인 증거가 아니다. 맨 앞 업체에서 죽기를 되풀이하면 뒤 업체도 모두 막힌다.
    with monkeypatch.context() as patch:
        patch.setattr(store, "fail_build", lambda *_: None)
        patch.setattr(
            job, "score_firm", _raises(psycopg.errors.AdminShutdown("시험이 낸 끊김"))
        )
        with pytest.raises(psycopg.errors.AdminShutdown):
            run(timedelta(0))
    assert _last_build(pipeline_services)[1] == "building"
    assert _waiting(pipeline_services) == waiting

    # 방금 다음 업체를 집었다. 일시 오류로 실패해도 곧 다시 계산하므로 아무도 알리지 않는다.
    with monkeypatch.context() as patch:
        patch.setattr(
            job, "score_firm", _raises(psycopg.errors.AdminShutdown("시험이 낸 끊김"))
        )
        with pytest.raises(psycopg.errors.AdminShutdown):
            run(timedelta(0))
    assert _waiting(pipeline_services) == set()

    # 줄은 움직이지만 열 곳을 다 돌고도 남을 시간(30분 + 10분 × 10)이 지났다.
    added(timedelta(minutes=125))
    assert _waiting(pipeline_services) == set()
    added(timedelta(minutes=135))
    assert _waiting(pipeline_services) == waiting

    # 계산 오류는 다시 집지 않으므로 줄이 움직여도 그 업체만 바로 알린다.
    added(timedelta(minutes=45))
    with monkeypatch.context() as patch:
        patch.setattr(
            job,
            "score_firm",
            _raises(job.ValueCheckComputeError("시험이 낸 계산 오류")),
        )
        with pytest.raises(job.ValueCheckComputeError):
            run(timedelta(0))
    assert len(_waiting(pipeline_services)) == 1
