"""두 정시 수집이 같은 초에 시작해 바이트까지 같은 목록을 저장하는 상황을 실제 PostgreSQL로 확인한다(#1441)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime
from threading import Barrier
from uuid import uuid4

import psycopg
import pytest

from eatbid.ingest.models import CapturedObservation, CaptureRequest
from eatbid.ingest.postgres_repository import PsycopgObservationRepository
from eatbid.ingest.postgres_run_planning import (
    IngestIntegrityError,
    RawBlobIntegrityError,
)
from eatbid.source.client import SourceResponse
from eatbid.storage.object_store import StoredRawObject

from ..unit.fakes import MemoryRawObjectStore
from .conftest import MigratedDatabase

NOW = datetime(2026, 12, 25, 0, 50, 6, tzinfo=UTC)
# 부딪치는 틈은 유일 제약을 미리 살핀 뒤 색인에 넣기까지의 짧은 순간이라, 연결 여럿이 되풀이해야 충돌 대상을 하나만 적은
# 문장이 걸린다. 모든 제약을 넘기는 문장은 순서가 어떻게 섞여도 통과하므로 시험이 가끔 실패하는 일은 없다.
CONNECTIONS = 6
ROUNDS = 150


def _목록요청(repository: PsycopgObservationRepository, *, page: str) -> CaptureRequest:
    run_id = uuid4()
    repository.start_run(
        run_id=run_id,
        mode="poll-open",
        build_sha="a" * 64,
        parser_version="eat-v1",
        started_at=NOW,
        expected_count=ROUNDS,
    )
    planned = repository.plan_request_unit(
        run_id=run_id,
        source="eat",
        endpoint="bid-list",
        params={"page": page},
        expected_count=ROUNDS,
    )
    return CaptureRequest(
        planned.request_unit_id,
        planned.run_id,
        planned.source,
        planned.endpoint,
        planned.params,
    )


def _저장한다(
    repository: PsycopgObservationRepository,
    request: CaptureRequest,
    stored: StoredRawObject,
    body: bytes,
) -> CapturedObservation:
    return repository.record_observation(
        request=request,
        response=SourceResponse(200, body, NOW),
        stored=stored,
        failure_category=None,
    )


def test_같은_원본을_동시에_저장해도_모든_수집이_관측을_남긴다(
    migrated_db: MigratedDatabase,
) -> None:
    connections = [migrated_db.connect() for _ in range(CONNECTIONS)]
    try:
        repositories = [PsycopgObservationRepository(connection) for connection in connections]
        requests = [
            _목록요청(repository, page=f"concurrent-{index}")
            for index, repository in enumerate(repositories)
        ]
        store = MemoryRawObjectStore(now=lambda: NOW)
        bodies = [f"<list>{uuid4()}</list>".encode() for _ in range(ROUNDS)]
        objects = [store.put(source="eat", endpoint="bid-list", body=body) for body in bodies]
        barrier = Barrier(CONNECTIONS)

        def 모두_저장한다(index: int) -> list[str]:
            failures: list[str] = []
            for body, stored in zip(bodies, objects, strict=True):
                barrier.wait(timeout=30)
                try:
                    _저장한다(repositories[index], requests[index], stored, body)
                except (psycopg.Error, IngestIntegrityError) as error:
                    failures.append(f"{type(error).__name__}: {error}")
            return failures

        with ThreadPoolExecutor(max_workers=CONNECTIONS) as executor:
            failures = [
                failure
                for result in executor.map(모두_저장한다, range(CONNECTIONS))
                for failure in result
            ]

        assert failures == []
        with connections[0].cursor() as cursor:
            cursor.execute(
                """
                select count(*), count(distinct content_sha256)
                from ingest.raw_observation where run_id = any(%s)
                """,
                ([request.run_id for request in requests],),
            )
            assert cursor.fetchone() == (CONNECTIONS * ROUNDS, ROUNDS)
            cursor.execute(
                "select count(*) from ingest.raw_blob where content_sha256 = any(%s)",
                ([stored.content_sha256 for stored in objects],),
            )
            assert cursor.fetchone() == (ROUNDS,)
    finally:
        for connection in connections:
            connection.close()


def test_같은_객체_이름에_다른_내용이_있으면_저장을_멈춘다(
    migrated_db: MigratedDatabase,
) -> None:
    connection = migrated_db.connect()
    try:
        repository = PsycopgObservationRepository(connection)
        request = _목록요청(repository, page="object-key-conflict")
        store = MemoryRawObjectStore(now=lambda: NOW)
        body = f"<list>{uuid4()}</list>".encode()
        stored = store.put(source="eat", endpoint="bid-list", body=body)
        _저장한다(repository, request, stored, body)
        other = store.put(source="eat", endpoint="bid-list", body=body + b"<!-- other -->")

        with pytest.raises(RawBlobIntegrityError):
            _저장한다(repository, request, replace(other, object_key=stored.object_key), body)

        with connection.cursor() as cursor:
            cursor.execute(
                "select content_sha256 from ingest.raw_blob where object_key = %s",
                (stored.object_key,),
            )
            assert cursor.fetchall() == [(stored.content_sha256,)]
            cursor.execute(
                "select captured_count from ingest.run where run_id = %s", (request.run_id,)
            )
            assert cursor.fetchone() == (1,)
    finally:
        connection.close()
