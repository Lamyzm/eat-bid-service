"""감시 줄 바탕(#806, ADR 0115 결정 3)을 실제 PostgreSQL로 본다.

감시 회차를 만드는 `watch-tick`은 #636이 들인다. 여기서는 정시 수집으로 만든 상세 run의 모드를 `watch`로 바꿔, 같은 capture·
normalize·validate 함수가 감시 모드에서 404를 공고 단위로 받는지와 `new` 판정·실패 수·회차 기록·스위치를 본다.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID

import psycopg
import pytest

from eatbid.composition import Application
from eatbid.failures.errors import SourceContractError
from eatbid.ingest.postgres_first_seen import PsycopgFirstSeenRecorder
from eatbid.ingest.postgres_release_repository import PsycopgSourceReleaseRepository
from eatbid.ingest.postgres_watch import PsycopgWatchRepository, WatchTick
from eatbid.pipeline.discover import DiscoveryPlan, DiscoveryResult, discover_release
from eatbid.pipeline.discovery_persistence import RawFirstDiscoveryPersistence
from eatbid.pipeline.exclusion_scope import record_scoped_reason_code
from eatbid.pipeline.normalize import DataQuarantinedError
from eatbid.pipeline.refetch_baseline import PsycopgRefetchBaselineReader
from eatbid.source.client import SourceResponse

from ..unit.fakes import StaticSourceClient
from .conftest import PipelineServices

FIXTURES = Path(__file__).parents[1] / "fixtures" / "eat"
BUILD_SHA = "b" * 64
T0 = datetime(2026, 9, 8, 0, 0, tzinfo=UTC)
PUBLISHED_KEY = "5610615"


def _정체성(round_number: int) -> dict[str, UUID]:
    prefix = f"80{round_number:02d}0000-0000-0000-0000-00000000000"
    return {
        "run_id": UUID(f"{prefix}1"),
        "source_release_id": UUID(f"{prefix}2"),
        "detail_run_id": UUID(f"{prefix}3"),
        "publication_id": UUID(f"{prefix}4"),
    }


def _목록(*keys: str) -> bytes:
    rows = "".join(
        f'<Row><Col id="TOT_CNT">{len(keys)}</Col><Col id="ETN_BID_ID">{key}</Col>'
        '<Col id="BID_CNT">0</Col><Col id="ETN_BID_STT_NM">입찰공고</Col>'
        '<Col id="BID_END_DT">20991231100000000</Col>'
        '<Col id="LAST_CHG_DT">20260902175956000</Col>'
        '<Col id="BID_STRT_DT">20260908090000000</Col></Row>'
        for key in keys
    )
    return (
        '<Root xmlns="http://www.nexacroplatform.com/platform/dataset">'
        f'<Dataset id="ds_list"><Rows>{rows}</Rows></Dataset></Root>'
    ).encode()


def _발견(
    services: PipelineServices, *, round_number: int, body: bytes, as_of: datetime, mode: str = "poll-open"
) -> DiscoveryResult:
    identity = _정체성(round_number)
    persistence = RawFirstDiscoveryPersistence(
        ingest_repository=services.repository,
        release_repository=PsycopgSourceReleaseRepository(services.connection),
        raw_store=services.store,
        baseline_reader=PsycopgRefetchBaselineReader(services.connection, services.store),
        first_seen=PsycopgFirstSeenRecorder(services.connection),
    )
    return discover_release(
        DiscoveryPlan(
            source_release_id=identity["source_release_id"],
            run_id=identity["run_id"],
            detail_run_id=identity["detail_run_id"],
            mode=mode,  # type: ignore[arg-type]
            release_name=f"#806 회차 {round_number}",
            as_of=as_of,
            build_sha=BUILD_SHA,
            parser_version="eat-v1",
            started_at=as_of,
            completed_at=as_of,
            start_date="20260908",
            end_date="20260908",
            progress_status_code="",
            region_code="",
            page_size=100,
            page_budget=1,
        ),
        persistence,
        StaticSourceClient(SourceResponse(200, body, as_of)),
    )


def _애플리케이션(services: PipelineServices, response: SourceResponse) -> Application:
    return Application(
        connection=services.connection,
        http_client=StaticSourceClient(response),
        raw_store=services.store,
        ingest_repository=services.repository,
        release_repository=PsycopgSourceReleaseRepository(services.connection),
        normalization_repository=services.normalization_repository,
        publication_repository=services.publication_repository,
        replay_repository=services.replay_repository,
        projection_repository=services.projection_repository,
    )


def _감시_run으로_바꾼다(services: PipelineServices, run_id: UUID) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute("update ingest.run set mode = 'watch' where run_id = %s", (run_id,))


def _끝까지(services: PipelineServices, result: DiscoveryResult, *, round_number: int, response: SourceResponse) -> str:
    identity = _정체성(round_number)
    application = _애플리케이션(services, response)
    for key in result.detail_external_bid_ids:
        observation = application.capture(
            SimpleNamespace(
                source_release_id=identity["source_release_id"], run_id=identity["detail_run_id"], external_bid_id=key
            )
        )
        try:
            application.normalize(
                SimpleNamespace(
                    source_release_id=identity["source_release_id"],
                    run_id=identity["detail_run_id"],
                    observation_id=observation.observation_id,
                    parser_version="eat-v1",
                    normalized_at=response.fetched_at,
                )
            )
        except DataQuarantinedError:
            pass
    publication = application.validate(
        SimpleNamespace(
            source_release_id=identity["source_release_id"],
            run_id=identity["detail_run_id"],
            publication_id=identity["publication_id"],
            validated_at=response.fetched_at,
        )
    )
    if publication.status == "validated":
        application.project(
            SimpleNamespace(
                source_release_id=identity["source_release_id"],
                run_id=identity["detail_run_id"],
                publication_id=identity["publication_id"],
                build_sha=BUILD_SHA,
                activated_at=response.fetched_at,
            )
        )
    return str(publication.status)


def test_감시_run의_404는_그_공고만_제외하고_발행하며_실패_수를_한_번_센다(
    pipeline_services: PipelineServices,
) -> None:
    detail = (FIXTURES / "bid-detail-one.xml").read_bytes()
    published = _발견(
        pipeline_services, round_number=1, body=(FIXTURES / "bid-list-one.xml").read_bytes(), as_of=T0
    )
    _끝까지(pipeline_services, published, round_number=1, response=SourceResponse(200, detail, T0))

    at = T0 + timedelta(minutes=2)
    missing = _발견(pipeline_services, round_number=2, body=_목록("980601"), as_of=at)
    assert missing.detail_external_bid_ids == ("980601",)
    _감시_run으로_바꾼다(pipeline_services, _정체성(2)["detail_run_id"])

    status = _끝까지(pipeline_services, missing, round_number=2, response=SourceResponse(404, b"missing", at))

    assert status == "validated"
    with pipeline_services.connection.transaction(), pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            "select reason_code from ingest.publication_exclusion where publication_id = %s",
            (_정체성(2)["publication_id"],),
        )
        assert [row[0] for row in cursor.fetchall()] == ["SOURCE_RECORD_MISSING"]
    watch = PsycopgWatchRepository(pipeline_services.connection)
    counted = watch.count_record_failures(
        source_system="eat", run_id=_정체성(2)["detail_run_id"], now=at, reason_code=record_scoped_reason_code
    )
    again = watch.count_record_failures(
        source_system="eat", run_id=_정체성(2)["detail_run_id"], now=at, reason_code=record_scoped_reason_code
    )
    assert (counted, again) == (1, 0)
    # 발행된 공고(①)와 발행된 제외 원장의 공고(②)는 new가 아니다. 처음 보는 공고만 new다.
    assert watch.select_new(source_system="eat", external_bid_ids=[PUBLISHED_KEY, "980601", "980602"]) == ("980602",)


def test_감시_모드가_아닌_run의_404는_지금처럼_회차를_실패시킨다(pipeline_services: PipelineServices) -> None:
    at = T0 + timedelta(minutes=10)
    # 기준 release를 읽지 않는 모드로 낸다 — 공유 시험 DB의 다른 시험 release는 이 시험의 저장소에 raw가 없다.
    result = _발견(pipeline_services, round_number=3, body=_목록("980611"), as_of=at, mode="daily-reconcile")
    identity = _정체성(3)

    with pytest.raises(SourceContractError):
        _애플리케이션(pipeline_services, SourceResponse(404, b"missing", at)).capture(
            SimpleNamespace(
                source_release_id=identity["source_release_id"],
                run_id=identity["detail_run_id"],
                external_bid_id=result.detail_external_bid_ids[0],
            )
        )


def test_감시_줄은_세_번_실패한_공고를_놓는다(pipeline_services: PipelineServices) -> None:
    watch = PsycopgWatchRepository(pipeline_services.connection)
    with pipeline_services.connection.transaction(), pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            "select observation_id from ingest.raw_observation where run_id = %s limit 1", (_정체성(1)["run_id"],)
        )
        row = cursor.fetchone()
        assert row is not None
        for key, count in (("980621", 2), ("980622", 3)):
            cursor.execute(
                """
                insert into ingest.attempt_watch_call
                  (source_system, external_bid_id, failed_count, last_run_id, last_observation_id, last_reason_code, updated_at)
                values ('eat', %s, %s, %s, %s, 'SOURCE_RECORD_MISSING', %s)
                """,
                (key, count, _정체성(1)["run_id"], row[0], T0),
            )

    assert watch.select_new(source_system="eat", external_bid_ids=["980621", "980622"]) == ("980621",)


def test_회차_기록은_같은_Workflow를_한_번만_적고_보류_회차는_run이_없다(pipeline_services: PipelineServices) -> None:
    watch = PsycopgWatchRepository(pipeline_services.connection)
    tick = WatchTick(
        workflow_uid=UUID("80990000-0000-0000-0000-000000000001"),
        started_at=T0,
        ended_at=T0 + timedelta(seconds=20),
        outcome="held",
        new_count=0,
        source_calls=0,
    )

    assert (watch.record_tick(tick), watch.record_tick(tick)) == (True, False)
    with pytest.raises(psycopg.errors.CheckViolation), pipeline_services.connection.transaction(), \
            pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            """
            insert into ingest.watch_tick (workflow_uid, line, started_at, ended_at, outcome, discovery_run_id,
                                           new_count, source_calls)
            values ('80990000-0000-0000-0000-000000000002', 'watch', %s, %s, 'paused', %s, 0, 0)
            """,
            (T0, T0, _정체성(1)["run_id"]),
        )


def test_멈춤은_2시간을_넘지_못하고_확인은_물러서기를_푼다(pipeline_services: PipelineServices) -> None:
    watch = PsycopgWatchRepository(pipeline_services.connection)
    # 스위치는 공유 DB의 한 줄이다. 다른 시험이 지금 시각으로 남긴 확인보다 뒤에 둬야 물러서기 판정이 이 시험의 것이다.
    now = datetime.now(UTC).replace(microsecond=0) + timedelta(days=1)

    with pytest.raises(ValueError, match="2 hours"):
        watch.pause(now=now, duration=timedelta(hours=3), paused_by="운영자", reason="배포")
    until = watch.pause(now=now, duration=timedelta(minutes=30), paused_by="운영자", reason="마이그레이션")
    assert watch.read_control().paused_at(now + timedelta(minutes=10)) is True
    assert until == now + timedelta(minutes=30)
    # 표도 같은 상한을 지킨다 — 코드를 거치지 않은 쓰기도 2시간을 넘지 못한다.
    with pytest.raises(psycopg.errors.CheckViolation), pipeline_services.connection.transaction(), \
            pipeline_services.connection.cursor() as cursor:
        cursor.execute(
            "update ingest.watch_control set paused_until = paused_at + interval '3 hours' where line = 'watch'"
        )

    watch.resume(now=now + timedelta(minutes=5))
    watch.open_backoff(since=now + timedelta(minutes=6), now=now + timedelta(minutes=6))
    assert watch.read_control().backing_off() is True
    watch.acknowledge(now=now + timedelta(minutes=7), acknowledged_by="운영자")
    state = watch.read_control()
    assert state.paused_at(now + timedelta(minutes=10)) is False
    assert state.backing_off() is False
