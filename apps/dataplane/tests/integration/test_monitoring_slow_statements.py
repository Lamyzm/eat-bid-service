"""느린 질의 probe가 실제 pg_stat_statements와 monitoring.statement_watch 위에서 열리고·잇고·풀리는지 고정한다.

공용 migrated_db 컨테이너는 shared_preload_libraries가 없어 통계가 모이지 않는다. 운영 postgres와 같은 인자로 따로 띄운다.
감시 연결은 superuser가 아니라 운영 dataplane과 같은 꼴(NOSUPERUSER NOINHERIT, `pg_read_all_stats`를 grant별 INHERIT로
받음)의 역할로 잇는다. superuser로 돌리면 권한이 빠진 운영에서만 생기는 "조용한 0건"을 시험이 못 본다.
"""

from __future__ import annotations

import os
import subprocess
from collections.abc import Iterator, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import psycopg
import pytest
from psycopg.rows import dict_row
from testcontainers.community.postgres import PostgresContainer

from eatbid.monitoring.slow_statements import evaluate_slow_statements

from .conftest import REPOSITORY_ROOT

느린_경계 = timedelta(milliseconds=150)


@pytest.fixture(scope="module")
def 통계_켠_db() -> Iterator[str]:
    container = (
        PostgresContainer(
            "postgres:16-alpine",
            username="eatbid",
            password="eatbid-slow",
            dbname="eatbid",
            driver=None,
        )
        .with_name(f"eatbid-dataplane-slow-{uuid4().hex}")
        .with_command("postgres -c shared_preload_libraries=pg_stat_statements,auto_explain")
    )
    container.start()
    try:
        host = container.get_container_host_ip()
        port = container.get_exposed_port(5432)
        dsn = f"postgresql://eatbid:eatbid-slow@{host}:{port}/eatbid"
        subprocess.run(
            ["pnpm", "--filter", "@eatbid/db", "build"],
            cwd=REPOSITORY_ROOT,
            check=True,
            capture_output=True,
        )
        subprocess.run(
            ["node", "packages/db/dist/migrate.js"],
            cwd=REPOSITORY_ROOT,
            env={**os.environ, "DATABASE_URL": dsn},
            check=True,
            capture_output=True,
        )
        with psycopg.connect(dsn, autocommit=True) as owner:
            owner.execute("create role eatbid_api login password 'api' nosuperuser noinherit")
            owner.execute("grant connect on database eatbid to eatbid_api")
            # 운영 db-provisioning.sql이 감시 역할에 주는 것과 같은 몫이다.
            owner.execute("create role eatbid_watch login password 'watch' nosuperuser noinherit")
            owner.execute("grant connect on database eatbid to eatbid_watch")
            owner.execute("revoke all on public.pg_stat_statements, public.pg_stat_statements_info from public")
            owner.execute("grant select on public.pg_stat_statements to eatbid_watch")
            owner.execute("grant usage on schema monitoring to eatbid_watch")
            owner.execute("grant select, insert, update on monitoring.statement_watch to eatbid_watch")
        yield dsn
    finally:
        container.stop()


def _연결_함수(connection: psycopg.Connection[Any]) -> tuple[Any, Any]:
    def run_query(sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
        with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(sql, parameters)
            return list(cursor.fetchall())

    def execute(sql: str, parameters: Mapping[str, Any]) -> None:
        with connection.transaction(), connection.cursor() as cursor:
            cursor.execute(sql, parameters)

    return run_query, execute


def test_pg_read_all_stats가_없으면_감시가_0건이_아니라_검사_실패를_낸다(통계_켠_db: str) -> None:
    watch_dsn = 통계_켠_db.replace("eatbid:eatbid-slow@", "eatbid_watch:watch@")
    api_dsn = 통계_켠_db.replace("eatbid:eatbid-slow@", "eatbid_api:api@")
    with psycopg.connect(api_dsn, autocommit=True) as api:
        api.execute("select pg_sleep(%s)", (0.3,))
    with psycopg.connect(watch_dsn) as connection:
        run_query, execute = _연결_함수(connection)
        위반 = evaluate_slow_statements(
            run_query, execute, now=datetime(2026, 12, 8, 11, 0, tzinfo=UTC), slow_after=느린_경계
        )
    assert [v.key for v in 위반] == ["slow-statement:check-failed"]
    assert "pg_read_all_stats" in 위반[0].detail


def test_API_역할의_느린_질의는_열리고_호출_없는_창에도_이어지고_빨라지면_풀린다(통계_켠_db: str) -> None:
    with psycopg.connect(통계_켠_db, autocommit=True) as owner:
        owner.execute("grant pg_read_all_stats to eatbid_watch with inherit true, set false")
        # 앞 시험이 남긴 통계를 비워 이 시험의 첫 창이 깨끗하게 시작하게 한다.
        owner.execute("select pg_stat_statements_reset()")
    watch_dsn = 통계_켠_db.replace("eatbid:eatbid-slow@", "eatbid_watch:watch@")
    api_dsn = 통계_켠_db.replace("eatbid:eatbid-slow@", "eatbid_api:api@")
    with psycopg.connect(watch_dsn) as connection, psycopg.connect(api_dsn, autocommit=True) as api:
        run_query, execute = _연결_함수(connection)

        def 회차(분: int) -> list[str]:
            지금 = datetime(2026, 12, 8, 12, 분, tzinfo=UTC)
            return [v.key for v in evaluate_slow_statements(run_query, execute, now=지금, slow_after=느린_경계)]

        # 같은 문장은 매개변수가 달라도 queryid가 하나다. 느린 호출 둘 → 열림.
        api.execute("select pg_sleep(%s)", (0.3,))
        api.execute("select pg_sleep(%s)", (0.3,))
        첫_회차 = 회차(3)
        assert len(첫_회차) == 1 and 첫_회차[0].startswith("slow-statement:")

        # 호출이 없는 창은 판정을 잇는다.
        assert 회차(18) == 첫_회차

        # 빨라진 호출들이 창 평균을 경계 아래로 내리면 풀린다(누적 평균은 아직 높아도).
        for _ in range(4):
            api.execute("select pg_sleep(%s)", (0.0,))
        assert 회차(33) == []

        with connection.cursor() as cursor:
            cursor.execute("select count(*), bool_or(slow) from monitoring.statement_watch")
            assert cursor.fetchone() == (1, False)

        # 감시 역할 자신의 질의는 보지 않는다.
        with connection.cursor() as cursor:
            cursor.execute("select pg_sleep(0.3)")
        connection.commit()
        assert 회차(48) == []
