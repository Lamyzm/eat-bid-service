"""eaT가 어느 요청에서 우리를 막든 보류 한 줄이 남고 다음 정시 회차가 eaT를 부르지 않는지 실제 PostgreSQL에서 확인한다
(ADR 0055 결정 2·3, ADR 0133 결정 5)."""

from __future__ import annotations

import argparse
from collections.abc import Iterator, Mapping
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

import httpx
import pytest

from eatbid.composition import Application
from eatbid.failures.errors import SourceThrottledError
from eatbid.ingest.postgres_hold_repository import PsycopgSourceHoldRepository
from eatbid.ingest.postgres_release_repository import PsycopgSourceReleaseRepository
from eatbid.pipeline.source_hold import SourceHeldError
from eatbid.source.eat.http_client import WARMUP_PATH, EatHttpClient

from .conftest import PipelineServices

LIST_BODY = (
    (Path(__file__).parents[1] / "fixtures" / "eat" / "bid-list-one.xml")
    .read_bytes()
    .replace(b"5610615", b"9610733")
)
BID_ID = "9610733"
BUILD_SHA = "a" * 64


class _eaT(httpx.BaseTransport):
    """준비 요청·목록·상세를 가르는 가짜 eaT다. 이름을 적은 요청만 그 상태로 막는다."""

    def __init__(self, blocked: Mapping[str, int] | None = None) -> None:
        self._blocked = dict(blocked or {})
        self.requests: list[str] = []

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        kind = (
            "warmup"
            if request.url.path == WARMUP_PATH
            else "bid-list"
            if b"P_BID_BGNG_DT" in request.read()
            else "bid-detail"
        )
        self.requests.append(kind)
        return httpx.Response(self._blocked.get(kind, 200), content=LIST_BODY)


@pytest.fixture
def 보류_시험(pipeline_services: PipelineServices) -> Iterator[PipelineServices]:
    """소스 이름이 운영과 같은 `eat`라서 열린 보류를 남기면 뒤에 도는 시험이 멈춘다. 앞뒤로 비운다."""
    _보류를_비운다(pipeline_services)
    try:
        yield pipeline_services
    finally:
        pipeline_services.connection.rollback()
        _보류를_비운다(pipeline_services)


def _보류를_비운다(services: PipelineServices) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute("delete from ingest.source_hold where source = 'eat'")


def _애플리케이션(services: PipelineServices, source: _eaT) -> Application:
    return Application(
        connection=services.connection,
        http_client=EatHttpClient(transport=source),
        raw_store=services.store,
        ingest_repository=services.repository,
        release_repository=PsycopgSourceReleaseRepository(services.connection),
        hold_repository=PsycopgSourceHoldRepository(services.connection),
    )


def _발견_인자(
    mode: str = "poll-open", *, start_date: str = "", end_date: str = ""
) -> argparse.Namespace:
    now = datetime.now(UTC)
    run_id = uuid4()
    return argparse.Namespace(
        mode=mode,
        run_id=run_id,
        source_release_id=uuid4(),
        detail_run_id=uuid4(),
        release_name=f"{mode} 보류 시험 {run_id}",
        workflow_name=None,
        as_of=now,
        started_at=now,
        completed_at=now + timedelta(seconds=1),
        start_date=start_date,
        end_date=end_date,
        progress_status_code="",
        region_code="",
        page_size=100,
        build_sha=BUILD_SHA,
        parser_version="eat-v1",
    )


def _보류들(services: PipelineServices) -> list[tuple[str, UUID | None]]:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "select detail, held_by_run_id from ingest.source_hold"
            " where source = 'eat' order by hold_id"
        )
        return [(str(row[0]), row[1]) for row in cursor.fetchall()]  # type: ignore[misc]


def _실패_범주(services: PipelineServices, run_id: UUID) -> tuple[object, ...] | None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "select status, failure_category from ingest.run where run_id = %s",
            (run_id,),
        )
        return cursor.fetchone()


@pytest.mark.parametrize(
    ("blocked", "status_code", "calls"),
    [
        ("warmup", 403, ["warmup"]),
        ("warmup", 429, ["warmup"]),
        ("bid-list", 403, ["warmup", "bid-list"]),
        ("bid-list", 429, ["warmup", "bid-list"]),
    ],
)
def test_준비_요청이나_목록이_막히면_보류_한_줄을_남기고_다음_회차는_부르지_않는다(
    보류_시험: PipelineServices, blocked: str, status_code: int, calls: list[str]
) -> None:
    막힌 = _eaT({blocked: status_code})
    args = _발견_인자()

    with pytest.raises(SourceThrottledError):
        _애플리케이션(보류_시험, 막힌).run_command("discover", args)

    assert 막힌.requests == calls
    assert _보류들(보류_시험) == [(f"HTTP {status_code} on {blocked}", args.run_id)]
    assert _실패_범주(보류_시험, args.run_id) == ("failed", "SOURCE_THROTTLED")

    # 다른 정시 수집도 같은 보류를 읽는다. 부르지 않은 회차는 새 보류의 근거가 아니다.
    열린_뒤 = _eaT()
    with pytest.raises(SourceHeldError):
        _애플리케이션(보류_시험, 열린_뒤).run_command(
            "discover", _발견_인자("poll-results")
        )
    assert 열린_뒤.requests == []
    assert len(_보류들(보류_시험)) == 1


def test_상세를_부르는_파드의_준비_요청이_막혀도_보류를_남긴다(
    보류_시험: PipelineServices,
) -> None:
    """목록과 상세는 파드가 달라 준비 요청을 각각 보낸다. 상세 파드의 첫 요청이 막힌 경우다.

    상세 계획은 백필로 만든다. 정시 수집은 DB에서 가장 최근에 봉인된 회차의 목록을 기준으로 읽는데, 앞서 돈 다른 시험이
    봉인한 회차의 원본은 이 시험의 저장소에 없다.
    """
    args = _발견_인자("backfill", start_date="20260901", end_date="20260901")
    _애플리케이션(보류_시험, _eaT()).run_command("discover", args)
    막힌 = _eaT({"warmup": 403})

    with pytest.raises(SourceThrottledError):
        _애플리케이션(보류_시험, 막힌).run_command(
            "capture",
            argparse.Namespace(
                source_release_id=args.source_release_id,
                run_id=args.detail_run_id,
                external_bid_id=BID_ID,
            ),
        )

    assert 막힌.requests == ["warmup"]
    assert _보류들(보류_시험) == [("HTTP 403 on warmup", args.detail_run_id)]
