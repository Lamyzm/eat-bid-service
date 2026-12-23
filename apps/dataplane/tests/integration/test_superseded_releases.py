"""끊긴 정시 회차를 다음 회차가 봉인된 뒤 닫는 규칙(ADR 0135)을 실제 PostgreSQL로 고정한다.

왜 통합 시험인가: 닫을 회차를 고르는 판정이 모두 SQL 안에 있다. 시험마다 고유한 `source`를 써서 같은 DB에 남은 다른 시험의
회차를 닫거나 닫힌 것으로 세지 않는다.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import psycopg
import pytest

from eatbid.ingest.postgres_release_repository import PsycopgSourceReleaseRepository

from .conftest import MigratedDatabase, PipelineServices

BUILD_SHA = "3" * 64
FINGERPRINT = "4" * 64
# 봉인한 회차가 만들어진 시각이다. 끊긴 회차는 이보다 앞선 시각으로 만든다.
SEALED_AS_OF = datetime(2026, 9, 1, 12, tzinfo=UTC)
NOW = SEALED_AS_OF + timedelta(minutes=5)


class _회차표:
    """회차 하나(release 하나와 run 둘)를 원하는 상태로 적고, 닫은 뒤의 상태를 읽는다."""

    def __init__(self, services: PipelineServices) -> None:
        self._connection: psycopg.Connection[tuple[object, ...]] = services.connection
        self.source = f"test-1300-{uuid4().hex[:12]}"
        self.repository = PsycopgSourceReleaseRepository(services.connection)

    def 적는다(
        self,
        mode: str,
        *,
        ago: timedelta,
        release_status: str = "planned",
        run_status: str = "running",
        run_category: str | None = None,
        source: str | None = None,
    ) -> tuple[UUID, UUID]:
        release_id, discovery_run_id, detail_run_id = uuid4(), uuid4(), uuid4()
        as_of = SEALED_AS_OF - ago
        with self._connection.transaction(), self._connection.cursor() as cursor:
            # DB trigger가 release를 `planned`로만 받는다. 봉인할 회차도 구성원을 모두 적은 뒤에 봉인한다.
            cursor.execute(
                """
                insert into ingest.source_release
                  (source_release_id, source, release_name, status, as_of)
                values (%s, %s, %s, 'planned', %s)
                """,
                (release_id, source or self.source, f"회차 {release_id}", as_of),
            )
            for run_id, status, category in (
                (discovery_run_id, "validated", None),
                (detail_run_id, run_status, run_category),
            ):
                cursor.execute(
                    """
                    insert into ingest.run
                      (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
                       failure_category, expected_count, captured_count, published_count)
                    values (%s, %s, %s, %s, 'eat-v1', %s, %s, %s, 0, 0, 0)
                    """,
                    (
                        run_id,
                        mode,
                        status,
                        BUILD_SHA,
                        as_of,
                        as_of if status == "failed" else None,
                        category,
                    ),
                )
                cursor.execute(
                    "insert into ingest.source_release_run (source_release_id, run_id) values (%s, %s)",
                    (release_id, run_id),
                )
            if release_status == "sealed":
                self._봉인한다(cursor, release_id)
        return release_id, detail_run_id

    @staticmethod
    def _봉인한다(cursor: psycopg.Cursor[tuple[object, ...]], release_id: UUID) -> None:
        cursor.execute(
            """
            insert into ingest.source_release_dataset
              (source_release_id, endpoint, dataset, record_type, parser_version, schema_fingerprint,
               expected_count, observed_count, normalized_count, quarantined_count, required)
            values (%s, 'bid-detail', 'eat-bid-detail', 'auction.v1', 'eat-v1', %s, 0, 0, 0, 0, true)
            """,
            (release_id, FINGERPRINT),
        )
        cursor.execute(
            """
            update ingest.source_release
               set status = 'sealed', manifest_sha256 = %s, sealed_at = %s
             where source_release_id = %s
            """,
            (uuid4().hex * 2, NOW, release_id),
        )

    def 관측을_적는다(
        self, release_id: UUID, run_id: UUID, *, fetched_at: datetime
    ) -> int:
        digest = uuid4().hex * 2
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                """
                insert into ingest.request_unit
                  (run_id, source, endpoint, request_params, request_params_hash,
                   expected_count, observed_count, status)
                values (%s, %s, 'bid-detail', '{}'::jsonb, %s, 1, 1, 'captured')
                returning request_unit_id
                """,
                (run_id, self.source, uuid4().hex * 2),
            )
            unit = cursor.fetchone()
            assert unit is not None
            cursor.execute(
                """
                insert into ingest.raw_blob
                  (content_sha256, object_key, byte_length, content_type, content_encoding, stored_at)
                values (%s, %s, 10, 'application/xml', 'gzip', %s)
                """,
                (digest, f"raw/{self.source}/{digest}.xml.gz", fetched_at),
            )
            cursor.execute(
                """
                insert into ingest.raw_observation
                  (run_id, request_unit_id, source, endpoint, request_params,
                   fetched_at, http_status, content_sha256)
                values (%s, %s, %s, 'bid-detail', '{}'::jsonb, %s, 200, %s)
                returning observation_id
                """,
                (run_id, unit[0], self.source, fetched_at, digest),
            )
            observation = cursor.fetchone()
            assert observation is not None
            cursor.execute(
                "insert into ingest.source_release_observation (source_release_id, observation_id) "
                "values (%s, %s)",
                (release_id, observation[0]),
            )
        return int(str(observation[0]))

    def 정규화를_적는다(
        self, run_id: UUID, observation_id: int, *, attempted_at: datetime
    ) -> None:
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                """
                insert into ingest.normalization_attempt
                  (run_id, observation_id, parser_version, status, attempted_at, schema_fingerprint)
                values (%s, %s, 'eat-v1', 'normalized', %s, %s)
                """,
                (run_id, observation_id, attempted_at, FINGERPRINT),
            )

    def 닫는다(
        self, sealed_release_id: UUID, *, now: datetime = NOW
    ) -> tuple[UUID, ...]:
        return self.repository.close_superseded_releases(sealed_release_id, now=now)

    def 잠금을_오래_기다리지_않는다(self) -> None:
        """`skip locked`가 빠지면 시험이 끝없이 멈추지 않고 실패하게 한다. 연결은 시험마다 새로 연다."""
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute("set lock_timeout = '2s'")

    def 상태(self, release_id: UUID, run_id: UUID) -> tuple[object, ...]:
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                """
                select release.status, release.failure_category, run.status, run.failure_category
                  from ingest.source_release as release, ingest.run as run
                 where release.source_release_id = %s and run.run_id = %s
                """,
                (release_id, run_id),
            )
            row = cursor.fetchone()
        assert row is not None
        return row


@pytest.fixture
def 회차표(pipeline_services: PipelineServices) -> _회차표:
    return _회차표(pipeline_services)


@pytest.mark.parametrize("mode", ["poll-open", "daily-reconcile", "poll-results"])
def test_같은_모드의_더_늦은_회차가_봉인되면_앞의_끊긴_회차를_오래된_순서로_닫는다(
    회차표: _회차표, mode: str
) -> None:
    둘째 = 회차표.적는다(mode, ago=timedelta(hours=1))
    첫째 = 회차표.적는다(mode, ago=timedelta(hours=2))
    봉인, _ = 회차표.적는다(
        mode, ago=timedelta(0), release_status="sealed", run_status="validated"
    )

    assert 회차표.닫는다(봉인) == (첫째[0], 둘째[0])

    assert 회차표.상태(*첫째) == ("failed", "INTERRUPTED", "failed", "INTERRUPTED")
    assert 회차표.상태(*둘째) == ("failed", "INTERRUPTED", "failed", "INTERRUPTED")
    # 같은 봉인으로 다시 불러도 이미 닫은 회차를 또 닫지 않는다.
    assert 회차표.닫는다(봉인) == ()


def test_run이_이미_실패로_끝난_회차는_그_원인을_release에_옮겨_닫는다(
    회차표: _회차표,
) -> None:
    막힌_회차 = 회차표.적는다(
        "poll-open",
        ago=timedelta(hours=1),
        run_status="failed",
        run_category="SOURCE_THROTTLED",
    )
    봉인, _ = 회차표.적는다(
        "poll-open", ago=timedelta(0), release_status="sealed", run_status="validated"
    )

    assert 회차표.닫는다(봉인) == (막힌_회차[0],)

    assert 회차표.상태(*막힌_회차) == (
        "failed",
        "SOURCE_THROTTLED",
        "failed",
        "SOURCE_THROTTLED",
    )


def test_다른_모드와_다른_소스와_더_늦은_회차는_닫지_않는다(회차표: _회차표) -> None:
    """모든 회차가 30분 넘게 멎은 뒤에 닫는다. 그래야 모드, 소스, 시각 조건을 유휴 조건이 대신 막아 주지 않는다."""
    남는_회차 = [
        회차표.적는다("daily-reconcile", ago=timedelta(hours=1)),
        회차표.적는다("poll-results", ago=timedelta(hours=1)),
        회차표.적는다("backfill", ago=timedelta(hours=1)),
        회차표.적는다("watch", ago=timedelta(hours=1)),
        회차표.적는다("poll-open", ago=timedelta(hours=1), source=f"{회차표.source}-b"),
        회차표.적는다("poll-open", ago=timedelta(0)),
        회차표.적는다("poll-open", ago=-timedelta(minutes=1)),
    ]
    봉인, _ = 회차표.적는다(
        "poll-open", ago=timedelta(0), release_status="sealed", run_status="validated"
    )

    assert 회차표.닫는다(봉인, now=NOW + timedelta(hours=6)) == ()

    assert [회차표.상태(*회차) for 회차 in 남는_회차] == [
        ("planned", None, "running", None)
    ] * 7


@pytest.mark.parametrize("mode", ["backfill", "watch"])
def test_백필과_감시_회차가_봉인돼도_같은_모드의_앞_회차를_닫지_않는다(
    회차표: _회차표, mode: str
) -> None:
    앞_회차 = 회차표.적는다(mode, ago=timedelta(hours=1))
    봉인, _ = 회차표.적는다(
        mode, ago=timedelta(0), release_status="sealed", run_status="validated"
    )

    assert 회차표.닫는다(봉인) == ()

    assert 회차표.상태(*앞_회차) == ("planned", None, "running", None)


def test_봉인되지_않은_회차를_대면_아무것도_닫지_않는다(회차표: _회차표) -> None:
    앞_회차 = 회차표.적는다("poll-open", ago=timedelta(hours=1))
    봉인_전, _ = 회차표.적는다("poll-open", ago=timedelta(0))

    assert 회차표.닫는다(봉인_전) == ()

    assert 회차표.상태(*앞_회차) == ("planned", None, "running", None)


def test_30분_안에_시작했거나_관측하거나_정규화한_회차는_살아_있다고_보고_둔다(
    회차표: _회차표,
) -> None:
    방금 = NOW - timedelta(minutes=29)
    오래전 = NOW - timedelta(hours=3)
    시작 = 회차표.적는다("poll-open", ago=timedelta(minutes=20))
    받는_중 = 회차표.적는다("poll-open", ago=timedelta(hours=4))
    회차표.관측을_적는다(*받는_중, fetched_at=방금)
    정규화_중 = 회차표.적는다("poll-open", ago=timedelta(hours=4))
    관측 = 회차표.관측을_적는다(*정규화_중, fetched_at=오래전)
    회차표.정규화를_적는다(정규화_중[1], 관측, attempted_at=방금)
    멎음 = 회차표.적는다("poll-open", ago=timedelta(hours=4))
    관측 = 회차표.관측을_적는다(*멎음, fetched_at=오래전)
    회차표.정규화를_적는다(멎음[1], 관측, attempted_at=오래전)
    봉인, _ = 회차표.적는다(
        "poll-open", ago=timedelta(0), release_status="sealed", run_status="validated"
    )

    assert 회차표.닫는다(봉인) == (멎음[0],)

    for 회차 in (시작, 받는_중, 정규화_중):
        assert 회차표.상태(*회차) == ("planned", None, "running", None)


def test_다른_연결이_잠근_회차는_기다리지_않고_다음_봉인에_맡긴다(
    회차표: _회차표, migrated_db: MigratedDatabase
) -> None:
    앞_회차 = 회차표.적는다("poll-open", ago=timedelta(hours=1))
    봉인, _ = 회차표.적는다(
        "poll-open", ago=timedelta(0), release_status="sealed", run_status="validated"
    )
    회차표.잠금을_오래_기다리지_않는다()
    with (
        migrated_db.connect() as 이어_가는_연결,
        이어_가는_연결.transaction(),
        이어_가는_연결.cursor() as cursor,
    ):
        cursor.execute(
            "select 1 from ingest.source_release where source_release_id = %s for no key update",
            (앞_회차[0],),
        )
        assert 회차표.닫는다(봉인) == ()

    assert 회차표.닫는다(봉인) == (앞_회차[0],)
