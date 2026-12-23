"""모듈 책임: 소스 보류 저장소가 실제 PostgreSQL에서 보류를 적고, 열린 보류만 돌려주며, 같은 차단을 두 번 세지 않고, 길이가
지수로 느는지 고정한다."""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import psycopg

from eatbid.ingest.postgres_hold_repository import PsycopgSourceHoldRepository

from .conftest import MigratedDatabase


def test_차단을_보면_보류가_생기고_열린_보류만_읽히며_지난_하루의_수만큼_길어진다(
    migrated_db: MigratedDatabase,
) -> None:
    t0 = datetime(2026, 9, 16, 12, 0, tzinfo=UTC)
    with migrated_db.connect() as connection:
        저장소 = PsycopgSourceHoldRepository(connection)
        assert 저장소.open_hold("eat-test", now=t0) is None

        run = uuid4()
        첫째 = 저장소.record_throttle(
            source="eat-test", run_id=run, detail="HTTP 429 on bid-detail", now=t0
        )
        assert 첫째.release_after == t0 + timedelta(minutes=15)
        assert 첫째.held_by_run_id == run

        열린 = 저장소.open_hold("eat-test", now=t0 + timedelta(minutes=1))
        assert 열린 is not None and 열린.hold_id == 첫째.hold_id
        assert 저장소.open_hold("eat-test", now=t0 + timedelta(minutes=16)) is None

        둘째 = 저장소.record_throttle(
            source="eat-test",
            run_id=None,
            detail="HTTP 403 on bid-list",
            now=t0 + timedelta(minutes=20),
        )
        assert 둘째.release_after == t0 + timedelta(minutes=50)

        # 하루가 지나면 다시 15분부터다. 어제의 차단이 오늘의 보류를 길게 만들지 않는다.
        셋째 = 저장소.record_throttle(
            source="eat-test",
            run_id=None,
            detail="HTTP 429",
            now=t0 + timedelta(hours=25),
        )
        assert 셋째.release_after == t0 + timedelta(hours=25, minutes=15)

        # 다른 소스의 보류는 이 소스를 막지 않는다.
        assert 저장소.open_hold("other", now=t0 + timedelta(minutes=1)) is None


def test_보류_조회는_transaction을_남기지_않아_뒤따르는_쓰기가_스스로_커밋된다(
    migrated_db: MigratedDatabase,
) -> None:
    """왜: 이 조회는 정시 수집이 소스를 부르기 전 첫 DB 접근이다. 여기서 연 암묵 transaction이 남으면
    뒤따르는 discover의 쓰기가 전부 savepoint가 되어 프로세스 종료 때 되돌아간다. 단계는 성공으로
    끝나고 행만 사라지므로 어떤 실패 신호도 남지 않는다(2026-09-17 정시 수집 21시간 중단, EAT-264)."""
    now = datetime(2026, 9, 17, 8, 0, tzinfo=UTC)
    with migrated_db.connect() as connection:
        저장소 = PsycopgSourceHoldRepository(connection)

        저장소.open_hold("eat-idle", now=now)

        assert connection.info.transaction_status == psycopg.pq.TransactionStatus.IDLE
        # 열린 보류가 있어도 마찬가지다 — 행을 돌려주는 경로도 블록 안에서 끝나야 한다.
        저장소.record_throttle(
            source="eat-idle", run_id=None, detail="HTTP 429", now=now
        )
        저장소.open_hold("eat-idle", now=now + timedelta(minutes=1))

        assert connection.info.transaction_status == psycopg.pq.TransactionStatus.IDLE


def _보류_수(connection: psycopg.Connection[tuple[object, ...]], source: str) -> int:
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute(
            "select count(*) from ingest.source_hold where source = %s", (source,)
        )
        row = cursor.fetchone()
    assert row is not None
    return int(str(row[0]))


def test_열린_보류가_있는_동안_다시_막혀도_새_보류를_적지_않는다(
    migrated_db: MigratedDatabase,
) -> None:
    """두 수집이 같은 차단을 각각 적으면 한 번 막힌 일이 두 번으로 세어져 다음 보류가 두 단계 길어진다."""
    t0 = datetime(2026, 9, 18, 12, 0, tzinfo=UTC)
    with migrated_db.connect() as connection:
        저장소 = PsycopgSourceHoldRepository(connection)
        첫째 = 저장소.record_throttle(
            source="eat-once", run_id=uuid4(), detail="HTTP 403 on bid-list", now=t0
        )

        둘째 = 저장소.record_throttle(
            source="eat-once",
            run_id=uuid4(),
            detail="HTTP 403 on bid-detail",
            now=t0 + timedelta(seconds=20),
        )

        assert 둘째 == 첫째
        assert _보류_수(connection, "eat-once") == 1

        # 풀린 뒤의 차단은 새 보류이고, 지난 하루에 한 번 막혔으므로 두 번째 단계다.
        풀린_뒤 = t0 + timedelta(minutes=16)
        셋째 = 저장소.record_throttle(
            source="eat-once", run_id=None, detail="HTTP 403 on warmup", now=풀린_뒤
        )
        assert 셋째.hold_id != 첫째.hold_id
        assert 셋째.release_after == 풀린_뒤 + timedelta(minutes=30)


def test_두_수집이_동시에_막혀도_보류는_하나다(migrated_db: MigratedDatabase) -> None:
    t0 = datetime(2026, 9, 19, 12, 0, tzinfo=UTC)

    def 막힘을_적는다(connection: psycopg.Connection[tuple[object, ...]]) -> int:
        return (
            PsycopgSourceHoldRepository(connection)
            .record_throttle(
                source="eat-race", run_id=uuid4(), detail="HTTP 429", now=t0
            )
            .hold_id
        )

    with (
        migrated_db.connect() as 앞,
        migrated_db.connect() as 뒤,
        migrated_db.connect() as 관찰,
        ThreadPoolExecutor(max_workers=1) as pool,
    ):
        with 앞.transaction():
            먼저 = 막힘을_적는다(앞)
            나중 = pool.submit(막힘을_적는다, 뒤)
            # 뒤가 자물쇠 앞에서 기다리는 것을 보고 나서 앞을 커밋한다. 기다리지 않고 지나가면 두 줄이 된다.
            _자물쇠를_기다린다(관찰, 뒤.info.backend_pid)
        assert 나중.result(timeout=10) == 먼저
        assert _보류_수(관찰, "eat-race") == 1


def _자물쇠를_기다린다(
    connection: psycopg.Connection[tuple[object, ...]], backend_pid: int
) -> None:
    마감 = time.monotonic() + 10
    while time.monotonic() < 마감:
        with connection.transaction(), connection.cursor() as cursor:
            cursor.execute(
                "select 1 from pg_locks"
                " where locktype = 'advisory' and not granted and pid = %s",
                (backend_pid,),
            )
            if cursor.fetchone() is not None:
                return
        time.sleep(0.05)
    raise AssertionError("뒤의 수집이 보류 자물쇠를 기다리지 않았다")
