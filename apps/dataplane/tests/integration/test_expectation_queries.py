"""모듈 책임: 기대 질의가 실제 PostgreSQL에서 의도한 행만 내는지 고정한다."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import psycopg

from eatbid.monitoring.expectations import (
    EXPECTATIONS,
    MONTH_WINDOW_PREDICATE,
    evaluate,
)

from .conftest import MigratedDatabase

SEOUL = ZoneInfo("Asia/Seoul")


def _기대(key: str):
    return next(expectation for expectation in EXPECTATIONS if expectation.key == key)


def test_수집_신선도_기대는_영업시간_밖에서_울리지_않는다(
    migrated_db: MigratedDatabase,
) -> None:
    """빈 표에 걸었을 때 창 안이면 위반, 창 밖이면 침묵이어야 한다.

    2026-09-14 21시에 이 질의가 `last_poll_open_at=None`으로 울렸다. 영업시간 판정이 `where`에 있어
    창 밖에서는 행이 하나도 안 남았고, 집계 질의는 그래도 한 행을 내므로 `max()`가 NULL이 되어
    `is null` 가지가 참이 됐다. 매일 저녁과 주말마다 나던 거짓 경보다.

    기대값을 파이썬 시계에서 계산하는 이유는 이 검사가 하루 중 언제 돌든 같은 판정을 해야 하기
    때문이다. `now()`를 고정하지 않고도 두 갈래를 모두 덮는다.
    """
    expectation = _기대("capture-freshness")
    지금 = datetime.now(SEOUL)
    창_안 = 지금.isoweekday() <= 5 and (
        int(expectation.parameters["window_start_hour"])
        <= 지금.hour
        <= int(expectation.parameters["window_end_hour"])
    )

    with migrated_db.connect() as connection, connection.cursor() as cursor:
        cursor.execute(expectation.sql, expectation.parameters)
        rows = cursor.fetchall()

    # 표가 비어 있으므로 창 안이면 "한 번도 안 돌았다"가 진짜 위반이고, 창 밖이면 할 말이 없어야 한다.
    assert bool(rows) is 창_안


def test_발행_실패_창_기대는_전진이_보는_달_전체_창만_고른다(
    migrated_db: MigratedDatabase,
) -> None:
    """poll-open의 하루 창과 반달 창은 전진 대상이 아니므로 이 기대의 대상도 아니다.

    2026-09-16 20260916 하루 창이 옛 이미지의 발행 실패 하나를 들고 하루 종일 완결이 오가며 위반을
    열었다 닫았다 했다(EAT-240). 조건식을 view 밖에서 값 표에 걸어 실제 PostgreSQL 판정을 고정한다.
    """
    assert MONTH_WINDOW_PREDICATE in _기대("failed-publication-window").sql

    with migrated_db.connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "select window_start from (values"
            " ('20260301', '20260331'), ('20260916', '20260916'), ('20260201', '20260228'),"
            " ('20260101', '20260115'), ('20260401', '20260430'), ('20240201', '20240229')"
            f") as w(window_start, window_end) where {MONTH_WINDOW_PREDICATE} order by 1"
        )
        picked = [row[0] for row in cursor.fetchall()]

    assert picked == ["20240201", "20260201", "20260301", "20260401"]


def test_모든_기대_질의가_빈_스키마에서도_실행된다(
    migrated_db: MigratedDatabase,
) -> None:
    """질의가 깨지면 `evaluate`가 그것을 위반으로 올린다. 그 길로 새는 기대가 없어야 한다.

    `request_unit.updated_at`처럼 존재하지 않는 컬럼을 가정해 만든 전례가 있다(EAT-170).
    """
    with migrated_db.connect() as connection:

        def run_query(
            sql: str, parameters: dict[str, object]
        ) -> list[dict[str, object]]:
            with connection.cursor() as cursor:
                cursor.execute(sql, parameters)
                columns = [column.name for column in cursor.description or ()]
                return [
                    dict(zip(columns, row, strict=True)) for row in cursor.fetchall()
                ]

        violations = evaluate(run_query)

    assert [
        violation.key for violation in violations if "check-failed" in violation.key
    ] == []


def _발행_회차(cursor, *, mode: str, started_at: datetime, count: int) -> str:
    run_id = str(uuid4())
    cursor.execute(
        """
        insert into ingest.run (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
                                expected_count, captured_count, published_count)
        values (%s, %s, 'published', %s, 'eat-v3', %s, %s, %s, %s, %s)
        """,
        (
            run_id,
            mode,
            "c" * 40,
            started_at,
            started_at + timedelta(minutes=1),
            count,
            count,
            count,
        ),
    )
    return run_id


@contextmanager
def _되돌리는_연결(
    migrated_db: MigratedDatabase,
) -> Iterator[psycopg.Connection[tuple[object, ...]]]:
    """시험 DB는 세션 공유라 넣은 행을 남기면 빈 표를 가정한 시험이 깨진다. 끝에 늘 되돌린다."""
    with migrated_db.connect() as connection:
        try:
            yield connection
        finally:
            connection.rollback()


def _판정(connection, key: str) -> list[str]:
    """같은 연결의 커밋 안 한 행을 읽는다."""
    expectation = _기대(key)

    def run_query(sql: str, parameters: dict[str, object]) -> list[dict[str, object]]:
        with connection.cursor() as cursor:
            cursor.execute(sql, parameters)
            columns = [column.name for column in cursor.description or ()]
            return [dict(zip(columns, row, strict=True)) for row in cursor.fetchall()]

    return [violation.key for violation in evaluate(run_query, (expectation,))]


def test_0건_발행_기대는_늘_공고를_내던_모드의_마지막_회차가_0건일_때만_연다(
    migrated_db: MigratedDatabase,
) -> None:
    """poll-results의 0건은 정상이라 열지 않고, daily-reconcile은 다음 생산적 발행이 오면 닫힌다(#549)."""
    지금 = datetime.now(SEOUL)
    with _되돌리는_연결(migrated_db) as connection:
        with connection.cursor() as cursor:
            _발행_회차(
                cursor,
                mode="daily-reconcile",
                started_at=지금 - timedelta(days=2),
                count=700,
            )
            _발행_회차(
                cursor,
                mode="daily-reconcile",
                started_at=지금 - timedelta(days=1),
                count=0,
            )
            _발행_회차(
                cursor,
                mode="poll-results",
                started_at=지금 - timedelta(hours=1),
                count=0,
            )
            _발행_회차(
                cursor, mode="replay", started_at=지금 - timedelta(hours=3), count=1800
            )
        assert _판정(connection, "zero-yield-run") == ["zero-yield-run:daily-reconcile"]

        with connection.cursor() as cursor:
            _발행_회차(
                cursor,
                mode="daily-reconcile",
                started_at=지금 - timedelta(minutes=5),
                count=650,
            )
        assert _판정(connection, "zero-yield-run") == []


def test_실제_수집_신선도_기대는_회차가_돌았는데_공고가_안_나올_때만_연다(
    migrated_db: MigratedDatabase,
) -> None:
    """회차 자체가 없는 공백은 capture-freshness 몫이라, 빈 회차가 정해 둔 수만큼 돌아야 연다(#549).

    기준과 판정 창은 마이그레이션 시드 행(`ingest.collection_source`)이 소유한다(#551). 판정 창은 now()에 걸려 있으므로
    capture-freshness 시험처럼 기대값을 파이썬 시계와 그 행에서 계산한다.
    """
    지금 = datetime.now(SEOUL)
    with migrated_db.connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "select judge_start_hour, judge_end_hour, productive_stale_min_runs"
            " from ingest.collection_source where source = 'eat' and mode = 'poll-open'"
        )
        시작, 끝, 빈_회차_문턱 = cursor.fetchone() or (None, None, None)
    assert 빈_회차_문턱 == 3
    창_안 = 지금.isoweekday() <= 5 and int(시작) <= 지금.hour <= int(끝)
    with _되돌리는_연결(migrated_db) as connection:
        with connection.cursor() as cursor:
            _발행_회차(
                cursor,
                mode="poll-open",
                started_at=지금 - timedelta(minutes=90),
                count=12,
            )
            for 분 in (40, 30):
                _발행_회차(
                    cursor,
                    mode="poll-open",
                    started_at=지금 - timedelta(minutes=분),
                    count=0,
                )
        # 빈 회차 둘은 아직 문턱 밑이다.
        assert "productive-freshness:poll-open" not in _판정(
            connection, "productive-freshness"
        )

        with connection.cursor() as cursor:
            _발행_회차(
                cursor,
                mode="poll-open",
                started_at=지금 - timedelta(minutes=20),
                count=0,
            )
        assert (
            "productive-freshness:poll-open"
            in _판정(connection, "productive-freshness")
        ) is 창_안

        with connection.cursor() as cursor:
            _발행_회차(
                cursor,
                mode="poll-open",
                started_at=지금 - timedelta(minutes=10),
                count=3,
            )
        assert "productive-freshness:poll-open" not in _판정(
            connection, "productive-freshness"
        )


def test_시드는_모드마다_0건과_신선도_판정_여부를_실측대로_나눈다(
    migrated_db: MigratedDatabase,
) -> None:
    """0건이 정상인 모드(poll-open·poll-results)는 R1에서 빠지고, 늘 공고를 내는 모드만 min_items가 1 이상이다(#551)."""
    with migrated_db.connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "select mode, min_items, productive_stale_after_minutes, rule_version, length(evidence) > 0"
            " from ingest.collection_source where source = 'eat' order by mode"
        )
        행들 = {row[0]: row[1:] for row in cursor.fetchall()}

    assert {mode: 값[0] for mode, 값 in 행들.items()} == {
        "backfill": 1,
        "daily-reconcile": 1,
        "poll-open": 0,
        "poll-results": 0,
        "replay": 1,
    }
    assert {mode for mode, 값 in 행들.items() if 값[1] is not None} == {
        "daily-reconcile",
        "poll-open",
    }
    assert all(값[2] and 값[3] for 값 in 행들.values())


def test_밤_대조_신선도는_창_없이_50시간이_지나면_연다(
    migrated_db: MigratedDatabase,
) -> None:
    """daily-reconcile은 판정 창이 없어 언제 돌든 같은 판정이다. 2일 공백은 정상 범위, 4일 공백은 연다(#551 실측)."""
    지금 = datetime.now(SEOUL)
    with _되돌리는_연결(migrated_db) as connection:
        with connection.cursor() as cursor:
            _발행_회차(
                cursor,
                mode="daily-reconcile",
                started_at=지금 - timedelta(hours=48),
                count=500,
            )
        assert "productive-freshness:daily-reconcile" not in _판정(
            connection, "productive-freshness"
        )

        with connection.cursor() as cursor:
            cursor.execute("delete from ingest.run where mode = 'daily-reconcile'")
            _발행_회차(
                cursor,
                mode="daily-reconcile",
                started_at=지금 - timedelta(days=4),
                count=500,
            )
        assert "productive-freshness:daily-reconcile" in _판정(
            connection, "productive-freshness"
        )
