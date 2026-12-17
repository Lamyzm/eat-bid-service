"""감시 회차(`watch-tick`, ADR 0115 결정 3)를 실제 PostgreSQL에서 처음부터 끝까지 돌린다.

정시 수집과 같은 명령을 한 프로세스가 잇는지, 새 공고가 없는 회차가 목록만 봉인하는지, 끝 처리와 20분 정리가 열린 run만
닫는지를 본다. 공유 시험 DB라 회차마다 고유 Workflow uid와 공고 키를 쓴다.
"""

from __future__ import annotations

import argparse
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

from eatbid.composition import Application
from eatbid.ingest.models import CaptureRequest
from eatbid.ingest.postgres_release_repository import PsycopgSourceReleaseRepository
from eatbid.ingest.postgres_watch import ABANDONED_AFTER, PsycopgWatchRepository
from eatbid.pipeline.watch_tick import WatchTickPlan
from eatbid.source.client import SourceResponse

from .conftest import PipelineServices

FIXTURES = Path(__file__).parents[1] / "fixtures" / "eat"
BUILD_SHA = "c" * 64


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


class _원천:
    """목록과 상세를 endpoint로 가르는 가짜 eaT다. 부른 요청 수가 회차 줄의 `source_calls`가 된다."""

    def __init__(self, list_body: bytes, detail_status: int = 200) -> None:
        self.list_body = list_body
        self.detail_status = detail_status
        self.endpoints: list[str] = []

    def fetch(self, request: CaptureRequest) -> SourceResponse:
        endpoint = request.endpoint
        self.endpoints.append(endpoint)
        now = datetime.now(UTC)
        if endpoint == "bid-list":
            return SourceResponse(200, self.list_body, now)
        if self.detail_status != 200:
            return SourceResponse(self.detail_status, b"missing", now)
        return SourceResponse(200, (FIXTURES / "bid-detail-one.xml").read_bytes(), now)


def _애플리케이션(services: PipelineServices, source: _원천) -> Application:
    return Application(
        connection=services.connection,
        http_client=source,
        raw_store=services.store,
        ingest_repository=services.repository,
        release_repository=PsycopgSourceReleaseRepository(services.connection),
        normalization_repository=services.normalization_repository,
        publication_repository=services.publication_repository,
        replay_repository=services.replay_repository,
        projection_repository=services.projection_repository,
        watch_repository=PsycopgWatchRepository(services.connection),
        sent_requests=lambda: len(source.endpoints),
    )


def _회차(
    services: PipelineServices, source: _원천, *, uid: UUID, started_at: datetime
) -> object:
    return _애플리케이션(services, source).run_command(
        "watch_tick",
        argparse.Namespace(
            workflow_uid=uid,
            started_at=started_at,
            build_sha=BUILD_SHA,
            parser_version="eat-v1",
            workflow_name=f"eatbid-watch-{uid.hex[:8]}",
        ),
    )


def _스위치를_푼다(services: PipelineServices, now: datetime) -> None:
    # 공유 표의 한 줄이다. 다른 시험이 남긴 멈춤·물러서기가 이 회차를 held·paused로 바꾸지 않게 연다.
    # 확인 시각이 물러서기 시각보다 앞이면 물러서기가 이어진다. 남아 있는 물러서기 시각 이후로 확인한다.
    watch = PsycopgWatchRepository(services.connection)
    watch.resume(now=now)
    since = watch.read_control().backoff_since
    watch.acknowledge(
        now=now if since is None else max(now, since), acknowledged_by="시험"
    )


def _run_상태(
    services: PipelineServices, run_id: UUID
) -> tuple[str, str | None] | None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "select status, failure_category from ingest.run where run_id = %s",
            (run_id,),
        )
        row = cursor.fetchone()
    return (
        None if row is None else (str(row[0]), None if row[1] is None else str(row[1]))
    )


def _release_상태(services: PipelineServices, release_id: UUID) -> str:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "select status from ingest.source_release where source_release_id = %s",
            (release_id,),
        )
        row = cursor.fetchone()
    assert row is not None
    return str(row[0])


def test_새_공고는_발행까지_가고_같은_목록의_다음_회차는_목록만_봉인한다(
    pipeline_services: PipelineServices,
) -> None:
    # Workflow 시작 시각은 늘 과거다. 두 회차 모두 지금보다 앞에 둬야 run의 끝 시각이 시작보다 늦다.
    started = datetime.now(UTC).replace(microsecond=0) - timedelta(minutes=5)
    _스위치를_푼다(pipeline_services, started - timedelta(seconds=1))
    key = f"98{uuid4().int % 10**5:05d}"
    first_uid, second_uid = uuid4(), uuid4()

    first_source = _원천(_목록(key))
    first = _회차(pipeline_services, first_source, uid=first_uid, started_at=started)

    assert (first.outcome, first.new_count) == ("published", 1)  # type: ignore[attr-defined]
    assert first_source.endpoints.count("bid-detail") == 1
    assert first.source_calls == len(first_source.endpoints)  # type: ignore[attr-defined]
    first_plan = WatchTickPlan(
        workflow_uid=first_uid,
        started_at=started,
        build_sha=BUILD_SHA,
        parser_version="eat-v1",
    )
    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "select status from ingest.publication where publication_id = %s",
            (first_plan.publication_id,),
        )
        assert cursor.fetchone() == ("published",)
        cursor.execute(
            "select mode from ingest.run where run_id = %s", (first_plan.detail_run_id,)
        )
        assert cursor.fetchone() == ("watch",)

    second_source = _원천(_목록(key))
    second = _회차(
        pipeline_services,
        second_source,
        uid=second_uid,
        started_at=started + timedelta(minutes=2),
    )

    # 발행된 공고는 new가 아니다. 상세를 부르지 않고, 목록 release를 봉인하고, 기대 0건 상세 run을 닫는다.
    assert (second.outcome, second.new_count, second.detail_run_id) == (
        "no-new",
        0,
        None,
    )  # type: ignore[attr-defined]
    assert "bid-detail" not in second_source.endpoints
    second_plan = WatchTickPlan(
        workflow_uid=second_uid,
        started_at=started,
        build_sha=BUILD_SHA,
        parser_version="eat-v1",
    )
    assert _release_상태(pipeline_services, second_plan.source_release_id) == "sealed"
    assert _run_상태(pipeline_services, second_plan.detail_run_id) == (
        "published",
        None,
    )
    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "select outcome, new_count from ingest.watch_tick where workflow_uid = any(%s) order by started_at",
            ([first_uid, second_uid],),
        )
        assert cursor.fetchall() == [("published", 1), ("no-new", 0)]


def test_상세_404_하나는_회차를_실패시키지_않고_발행_검증의_허용_수가_정한다(
    pipeline_services: PipelineServices,
) -> None:
    started = datetime.now(UTC).replace(microsecond=0)
    _스위치를_푼다(pipeline_services, started - timedelta(seconds=1))
    key = f"97{uuid4().int % 10**5:05d}"

    tick = _회차(
        pipeline_services,
        _원천(_목록(key), detail_status=404),
        uid=uuid4(),
        started_at=started,
    )

    assert tick.outcome == "published"  # type: ignore[attr-defined]
    watch = PsycopgWatchRepository(pipeline_services.connection)
    # 발행된 제외 원장의 공고라 다음 회차에서 new가 아니다 — 같은 404를 2분마다 다시 부르지 않는다.
    assert watch.select_new(source_system="eat", external_bid_ids=[key]) == ()


def test_멈춤_회차는_eaT를_부르지_않고_run도_만들지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    started = datetime.now(UTC).replace(microsecond=0)
    watch = PsycopgWatchRepository(pipeline_services.connection)
    watch.pause(
        now=started - timedelta(seconds=1),
        duration=timedelta(minutes=5),
        paused_by="시험",
        reason="시험",
    )
    source = _원천(_목록("9600001"))
    uid = uuid4()
    try:
        tick = _회차(pipeline_services, source, uid=uid, started_at=started)
    finally:
        watch.resume(now=started)

    assert (tick.outcome, tick.source_calls) == ("paused", 0)  # type: ignore[attr-defined]
    assert source.endpoints == []
    assert _run_상태(pipeline_services, uid) is None


def test_끝_처리와_20분_정리는_감시_run만_닫고_planned_release를_실패로_닫는다(
    pipeline_services: PipelineServices,
) -> None:
    started = (
        datetime.now(UTC).replace(microsecond=0)
        - ABANDONED_AFTER
        - timedelta(minutes=1)
    )
    _스위치를_푼다(pipeline_services, started - timedelta(seconds=1))
    uid = uuid4()
    plan = WatchTickPlan(
        workflow_uid=uid,
        started_at=started,
        build_sha=BUILD_SHA,
        parser_version="eat-v1",
    )
    key = f"96{uuid4().int % 10**5:05d}"
    # 상세에서 죽은 회차를 흉내 낸다: discover까지만 돌아 목록 run은 닫히고 상세 run과 planned release가 열려 있다.
    application = _애플리케이션(pipeline_services, _원천(_목록(key)))
    application.run_command(
        "discover",
        argparse.Namespace(
            mode="watch",
            run_id=plan.discovery_run_id,
            source_release_id=plan.source_release_id,
            detail_run_id=plan.detail_run_id,
            release_name=f"watch {started.isoformat()} {uid}",
            workflow_name=None,
            as_of=started,
            build_sha=BUILD_SHA,
            parser_version="eat-v1",
            started_at=started,
            completed_at=started,
            start_date="",
            end_date="",
            progress_status_code="",
            region_code="",
            page_size=1000,
        ),
    )
    opened = _run_상태(pipeline_services, plan.detail_run_id)
    assert opened is not None and opened[0] in ("planned", "running")
    watch = PsycopgWatchRepository(pipeline_services.connection)

    # 다른 Workflow의 끝 처리는 이 회차의 run을 건드리지 않는다.
    assert (
        watch.close_open_runs(category="INTERRUPTED", now=started, run_ids=(uuid4(),))
        == ()
    )
    # 다음 회차의 20분 정리가 닫는다.
    closed = watch.close_open_runs(
        category="INTERRUPTED",
        now=datetime.now(UTC),
        started_before=datetime.now(UTC) - ABANDONED_AFTER,
    )

    assert plan.detail_run_id in closed
    assert _run_상태(pipeline_services, plan.detail_run_id) == ("failed", "INTERRUPTED")
    assert _release_상태(pipeline_services, plan.source_release_id) == "failed"
