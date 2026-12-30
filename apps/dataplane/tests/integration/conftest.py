from __future__ import annotations

import os
import subprocess
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

import psycopg
import pytest
from docker.errors import NotFound
from testcontainers.community.postgres import PostgresContainer

from eatbid.core.postgres_repository import PsycopgCanonicalProjectionRepository
from eatbid.ingest.postgres_normalization_repository import (
    PsycopgNormalizationRepository,
)
from eatbid.ingest.postgres_publication_repository import PsycopgPublicationRepository
from eatbid.ingest.postgres_replay_repository import PsycopgReplayRunRepository
from eatbid.ingest.postgres_repository import PsycopgObservationRepository

from ..unit.fakes import MemoryRawObjectStore
from .container_reaper import (
    REAP_LABEL_KEY,
    REAP_LABEL_VALUE,
    owned_container_name,
    reap_orphan_test_containers,
)

REPOSITORY_ROOT = Path(__file__).resolve().parents[4]
FIXTURE_ROOT = Path(__file__).parents[1] / "fixtures"
# 이관만 끝난 빈 DB다. `fresh_db`가 여기서 복사하므로 어떤 시험도 여기에 쓰지 않는다.
EMPTY_DATABASE = "eatbid_empty"


@dataclass(frozen=True)
class MigratedDatabase:
    dsn: str
    container_name: str

    def connect(self) -> psycopg.Connection[tuple[object, ...]]:
        return psycopg.connect(self.dsn)


@dataclass(frozen=True)
class PipelineServices:
    connection: psycopg.Connection[tuple[object, ...]]
    repository: PsycopgObservationRepository
    normalization_repository: PsycopgNormalizationRepository
    publication_repository: PsycopgPublicationRepository
    replay_repository: PsycopgReplayRunRepository
    projection_repository: PsycopgCanonicalProjectionRepository
    store: MemoryRawObjectStore


@pytest.fixture(scope="session")
def session_db() -> Iterator[MigratedDatabase]:
    # 강제 종료된 앞 실행의 container를 먼저 치운다. Ryuk만으로는 이 PC에서 남는 일이 있었다(#857).
    reap_orphan_test_containers()
    container_name = owned_container_name("dataplane-test")
    container = (
        PostgresContainer(
            "postgres:16-alpine",
            username="eatbid",
            password="eatbid-task13",
            dbname="eatbid",
            driver=None,
        )
        .with_name(container_name)
        .with_kwargs(labels={REAP_LABEL_KEY: REAP_LABEL_VALUE})
    )
    container.start()
    wrapped = container.get_wrapped_container()
    try:
        host = container.get_container_host_ip()
        port = container.get_exposed_port(5432)
        dsn = f"postgresql://eatbid:eatbid-task13@{host}:{port}/eatbid"
        subprocess.run(
            ["pnpm", "--filter", "@eatbid/db", "build"],
            cwd=REPOSITORY_ROOT,
            check=True,
            shell=False,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        environment = os.environ.copy()
        environment["DATABASE_URL"] = dsn
        for _ in range(2):
            subprocess.run(
                ["node", "packages/db/dist/migrate.js"],
                cwd=REPOSITORY_ROOT,
                env=environment,
                check=True,
                shell=False,
                capture_output=True,
                text=True,
                encoding="utf-8",
            )
        database = MigratedDatabase(dsn=dsn, container_name=container_name)
        _run_admin_sql(database, f"create database {EMPTY_DATABASE} template eatbid")
        yield database
    finally:
        container.stop()
        with pytest.raises(NotFound):
            wrapped.reload()


def _run_admin_sql(database: MigratedDatabase, statement: str) -> None:
    # DB를 만들고 지우는 문장은 거래 안에서 돌지 않는다. 복사 원본에는 접속이 없어야 하므로 관리용 DB로 붙는다.
    admin = urlsplit(database.dsn)._replace(path="/postgres").geturl()
    with psycopg.connect(admin, autocommit=True) as connection:
        connection.execute(statement.encode())


@pytest.fixture(scope="session")
def migrated_db(session_db: MigratedDatabase) -> MigratedDatabase:
    """모든 파일이 나눠 쓰는 DB다. 앞 파일이 남긴 발행과 build가 그대로 보인다."""
    return session_db


@pytest.fixture(scope="module")
def fresh_db(session_db: MigratedDatabase) -> Iterator[MigratedDatabase]:
    """이관만 끝난 빈 DB를 파일 하나에 따로 준다. 파일에서 `migrated_db = conftest.fresh_db`로 덮어 쓴다.

    DB에 하나뿐인 최신 발행이나 활성 모형 build를 바꾸는 파일이 쓴다. 다시 만들기 금지와 활성 전환의 시각 순서는 운영 규칙이라 시험이
    되돌릴 수 없고, 나눠 쓰는 DB에서는 앞 파일이 늦은 시각으로 남긴 발행이나 build가 뒤 파일의 준비를 막는다.
    """
    name = f"eatbid_{uuid4().hex}"
    _run_admin_sql(session_db, f"create database {name} template {EMPTY_DATABASE}")
    try:
        yield MigratedDatabase(
            dsn=urlsplit(session_db.dsn)._replace(path=f"/{name}").geturl(),
            container_name=session_db.container_name,
        )
    finally:
        _run_admin_sql(session_db, f"drop database {name} with (force)")


@pytest.fixture
def pipeline_services(migrated_db: MigratedDatabase) -> PipelineServices:
    connection = migrated_db.connect()
    try:
        yield PipelineServices(
            connection=connection,
            repository=PsycopgObservationRepository(connection),
            normalization_repository=PsycopgNormalizationRepository(connection),
            publication_repository=PsycopgPublicationRepository(connection),
            replay_repository=PsycopgReplayRunRepository(connection),
            projection_repository=PsycopgCanonicalProjectionRepository(
                connection, migrated_db.connect
            ),
            store=MemoryRawObjectStore(
                now=lambda: datetime(2026, 8, 29, 4, 5, 6, tzinfo=UTC)
            ),
        )
    finally:
        connection.close()
