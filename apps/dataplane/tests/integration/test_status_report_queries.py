"""모듈 책임: 상태 보고의 DB 질의가 실제 스키마(ingest.run·publication_exclusion·backfill_coverage)에서 돌아 크롤러·발행·DB 구획을 채우는지 고정한다."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from psycopg.rows import dict_row

from eatbid.monitoring.report_schedule import report_slot
from eatbid.monitoring.status_collect import (
    CRAWLER_RUNS_SQL,
    StatusSources,
    collect_status_report,
)
from eatbid.monitoring.status_facts import CrawlerFacts, PublicationFacts, Unavailable
from eatbid.monitoring.status_report import format_status_report

from .conftest import MigratedDatabase


def test_실제_스키마에서_상태_보고의_DB_구획이_확인_못_함_없이_채워진다(
    migrated_db: MigratedDatabase,
) -> None:
    """단위 검사는 SQL 문자열을 그대로 믿는다. 열 이름·interval 평균·view 이름이 틀리면 여기서만 드러나고, 틀린 채
    배포되면 보고의 크롤러 구획이 매일 "확인 못 함"으로 조용히 비어 있게 된다."""
    지금 = datetime(2026, 9, 29, 11, 18, tzinfo=UTC)
    자리 = report_slot(지금)
    assert 자리 is not None

    with migrated_db.connect() as connection:

        def run_query(
            sql: str, parameters: Mapping[str, Any]
        ) -> Sequence[Mapping[str, Any]]:
            with connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(sql, parameters)
                return list(cursor.fetchall())

        보고 = collect_status_report(
            environment="test",
            slot=자리,
            now=지금,
            run_query=run_query,
            sources=StatusSources(),
            problems=(),
        )
        with connection.cursor(row_factory=dict_row) as cursor:
            # migrated_db는 여러 통합 검사가 나눠 쓴다. 앞선 검사가 남긴 run이 있을 수 있으므로 같은 조건을 직접 센다.
            cursor.execute(
                "select count(*) as n from ingest.run where mode = 'poll-open'"
                " and started_at >= %(start)s and started_at < %(end)s",
                {"start": 자리.start, "end": 자리.end},
            )
            started = cursor.fetchone()["n"]  # type: ignore[index]

    assert isinstance(보고.crawler, CrawlerFacts), 보고.crawler
    # 저녁 보고 구간은 KST 0시부터 20시 10분 전까지다. 10분마다 도는 회차는 0:00부터 20:00까지 121번이다.
    assert 보고.crawler.planned == 121
    assert 보고.crawler.started == started
    # 감시 줄 질의도 실제 열 이름으로 돈다. 깨지면 보고가 감시 줄만 조용히 "확인 못 함"으로 둔다.
    assert not isinstance(보고.crawler.watch, Unavailable), 보고.crawler.watch
    assert isinstance(보고.publication, PublicationFacts), 보고.publication
    assert isinstance(보고.database.size_bytes, int) and 보고.database.size_bytes > 0
    assert len(format_status_report(보고)) <= 4096
    assert 지금 - timedelta(days=1) < 자리.end <= 지금


def test_나중에_닫힌_끊긴_회차의_시간은_회차_소요에_들지_않는다(
    migrated_db: MigratedDatabase,
) -> None:
    """`INTERRUPTED`의 `ended_at`은 멎은 시각이 아니라 닫은 시각이다(ADR 0135). 다른 시험의 회차와 섞이지 않게 먼 날짜를 쓰고, 그 날짜가
    수집 신선도 시험에 남지 않게 끝에 롤백한다."""
    시작 = datetime(2031, 3, 1, tzinfo=UTC)
    with (
        migrated_db.connect() as connection,
        connection.transaction(force_rollback=True),
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        for status, category, minutes in (
            ("published", None, 12),
            ("failed", "SOURCE_THROTTLED", 20),
            ("failed", "INTERRUPTED", 300),
        ):
            cursor.execute(
                """
                insert into ingest.run
                  (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
                   failure_category, expected_count, captured_count, published_count)
                values (%s, 'poll-open', %s, %s, 'eat-v1', %s, %s, %s, 0, 0, 0)
                """,
                (
                    uuid4(),
                    status,
                    "5" * 64,
                    시작,
                    시작 + timedelta(minutes=minutes),
                    category,
                ),
            )
        cursor.execute(
            CRAWLER_RUNS_SQL,
            {
                "start": 시작,
                "end": 시작 + timedelta(days=1),
                "running_since": 시작,
            },
        )
        줄 = cursor.fetchone()

    assert 줄 is not None
    assert (줄["succeeded"], 줄["failed"], 줄["unfinished"]) == (1, 2, 0)
    assert 줄["average_duration"] == timedelta(minutes=16)
    assert 줄["longest_duration"] == timedelta(minutes=20)
