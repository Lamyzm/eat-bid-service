"""느린 질의 probe가 실제 pg_stat_statements와 monitoring.statement_watch 위에서 열리고·잇고·풀리는지 고정한다.

공용 migrated_db 컨테이너는 shared_preload_libraries가 없어 통계가 모이지 않는다. 운영 postgres와 같은 인자로 따로 띄운다.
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
        yield dsn
    finally:
        container.stop()


def test_API_역할의_느린_질의는_열리고_호출_없는_창에도_이어지고_빨라지면_풀린다(통계_켠_db: str) -> None:
    api_dsn = 통계_켠_db.replace("eatbid:eatbid-slow@", "eatbid_api:api@")
    with psycopg.connect(통계_켠_db) as connection, psycopg.connect(api_dsn, autocommit=True) as api:

        def run_query(sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
            with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(sql, parameters)
                return list(cursor.fetchall())

        def execute(sql: str, parameters: Mapping[str, Any]) -> None:
            with connection.transaction(), connection.cursor() as cursor:
                cursor.execute(sql, parameters)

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

        # 감시 역할 자신의 질의(superuser인 이 연결)는 보지 않는다.
        with connection.cursor() as cursor:
            cursor.execute("select pg_sleep(0.3)")
        connection.commit()
        assert 회차(48) == []
