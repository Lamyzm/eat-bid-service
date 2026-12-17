from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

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
def migrated_db() -> MigratedDatabase:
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
        yield MigratedDatabase(dsn=dsn, container_name=container_name)
    finally:
        container.stop()
        with pytest.raises(NotFound):
            wrapped.reload()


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
