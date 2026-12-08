"""DB가 쥐는 자물쇠(ADR 0084 결정 2)가 실제 PostgreSQL에서 줄을 세우고, 쥔 연결이 끊기면 저절로 풀리는지 본다."""

from __future__ import annotations

from argparse import Namespace
from datetime import UTC, datetime, timedelta

import psycopg
import pytest

from eatbid.composition import Application
from eatbid.database_locks import advisory_lock, lock_key

from .conftest import MigratedDatabase


def test_기다리지_않는_쪽은_다른_실행이_쥔_동안_잡지_못하고_놓이면_잡는다(
    migrated_db: MigratedDatabase,
) -> None:
    """왜: 예약 mart 빌드는 다른 빌드가 쥐고 있으면 "할 일 없음"으로 끝나야 한다. 다음 회차가 따라잡는다."""
    with advisory_lock(
        migrated_db.connect, "mart:org_round_summary", wait=False
    ) as first:
        assert first is True
        with advisory_lock(
            migrated_db.connect, "mart:org_round_summary", wait=False
        ) as second:
            assert second is False
        # 이름이 다르면 서로 막지 않는다. mart 종류별 자물쇠다.
        with advisory_lock(
            migrated_db.connect, "mart:win_rate_distribution_monthly", wait=False
        ) as other:
            assert other is True
    with advisory_lock(
        migrated_db.connect, "mart:org_round_summary", wait=False
    ) as again:
        assert again is True


def test_기다리는_쪽은_lock_timeout을_넘기면_일시_실패로_끝난다(
    migrated_db: MigratedDatabase,
) -> None:
    """왜: 옛 Argo mutex는 무한 대기였고 그 대기가 Forbid로 사이 회차를 지웠다. 기다림에는 끝이 있어야 한다."""
    with (
        advisory_lock(migrated_db.connect, "core:reference-publication", wait=True),
        pytest.raises(psycopg.errors.LockNotAvailable),
        advisory_lock(
            migrated_db.connect,
            "core:reference-publication",
            wait=True,
            lock_timeout=timedelta(milliseconds=200),
        ),
    ):
        pytest.fail("두 번째 실행이 자물쇠를 잡으면 안 된다")


def test_쥔_연결이_끊기면_서버가_자물쇠를_놓는다(migrated_db: MigratedDatabase) -> None:
    """왜: Argo mutex는 쥔 파드가 보고 없이 죽으면 영구히 남아 10분마다 풀어야 했다(ADR 0069). 연결이 끊기면 끝이어야 한다."""
    classid, objid = lock_key("mart:learned_pick")
    holder = migrated_db.connect()
    holder.autocommit = True
    holder.execute("select pg_advisory_lock(%s::int4, %s::int4)", (classid, objid))
    with advisory_lock(migrated_db.connect, "mart:learned_pick", wait=False) as held:
        assert held is False
    holder.close()
    with advisory_lock(migrated_db.connect, "mart:learned_pick", wait=False) as held:
        assert held is True


def test_자물쇠_연결은_거래를_열어_두지_않는다(migrated_db: MigratedDatabase) -> None:
    """왜: 쥐는 동안 거래가 열려 있으면 그 연결이 VACUUM을 막는다. 자물쇠는 session 수준이라 거래가 필요 없다."""
    with (
        advisory_lock(migrated_db.connect, "mart:open_auction_snapshot", wait=True),
        migrated_db.connect() as observer,
    ):
        row = observer.execute(
            """
            select count(*) from pg_locks l join pg_stat_activity a using (pid)
             where l.locktype = 'advisory' and l.granted
               and a.xact_start is not null
            """
        ).fetchone()
        assert row == (0,)


def test_학습_맞춤_값_예약은_자물쇠가_잡혀_있으면_할_일_없음으로_끝난다(
    migrated_db: MigratedDatabase,
) -> None:
    """왜: 모형 올리기와 값 계산은 한 자물쇠다. 예약은 기다리지 않고 skipped로 성공해 다음 회차에 맡긴다."""
    with migrated_db.connect() as connection:
        application = Application(
            connection=connection, http_client=None, lock_connect=migrated_db.connect
        )
        now = datetime(2026, 12, 9, tzinfo=UTC)
        with advisory_lock(migrated_db.connect, "mart:learned_pick", wait=False):
            result = application.learned_pick_values(
                Namespace(as_of=now, built_at=now, build_sha="test")
            )
    assert (result.status, result.reason) == ("skipped", "lock-busy")
