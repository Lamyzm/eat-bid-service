from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest
from psycopg import OperationalError
from psycopg import errors as postgres_errors

from eatbid.cli import exit_code_for_error
from eatbid.failures.categories import (
    DATA_QUARANTINED,
    EXIT_CODE_BY_CATEGORY,
    INTERRUPTED,
    OPERATOR_CLOSE_CATEGORIES,
    PRE_VALIDATION_FAILURE_CATEGORIES,
    PROJECTION_CONTRACT,
    SOURCE_CONTRACT,
    SOURCE_THROTTLED,
    TRANSIENT_NETWORK,
    failure_category_for_error,
    is_transient_database_error,
)
from eatbid.failures.errors import (
    PublicationFailedError,
    SourceContractError,
    SourceUnavailableError,
)
from eatbid.pipeline.capture import SourceThrottledError
from eatbid.pipeline.discover import DiscoveryPlan
from eatbid.pipeline.discovery_persistence import RawFirstDiscoveryPersistence
from eatbid.pipeline.normalize import DataQuarantinedError

NOW = datetime(2026, 9, 6, 3, 0, 0, tzinfo=UTC)


class _기록_ingest:
    def __init__(self) -> None:
        self.failures: list[tuple[UUID, str, datetime]] = []

    def fail_run(
        self, *, run_id: UUID, failure_category: str, failed_at: datetime
    ) -> None:
        self.failures.append((run_id, failure_category, failed_at))


def _계획() -> DiscoveryPlan:
    return DiscoveryPlan(
        source_release_id=uuid4(),
        run_id=uuid4(),
        detail_run_id=uuid4(),
        mode="poll-open",
        release_name="eat-2026-09-06",
        as_of=NOW,
        build_sha="a" * 64,
        parser_version="eat-v2",
        started_at=NOW,
        completed_at=NOW,
        start_date="20260906",
        end_date="20260906",
        progress_status_code="1",
        region_code="11",
        page_size=100,
        page_budget=10,
    )


def _영속화(ingest: _기록_ingest) -> RawFirstDiscoveryPersistence:
    return RawFirstDiscoveryPersistence(
        ingest_repository=ingest,  # type: ignore[arg-type]
        release_repository=object(),  # type: ignore[arg-type]
        raw_store=object(),  # type: ignore[arg-type]
        baseline_reader=object(),  # type: ignore[arg-type]
        first_seen=object(),  # type: ignore[arg-type]
    )


@pytest.mark.parametrize(
    ("error", "expected"),
    [
        (SourceUnavailableError("no response", attempts=3), TRANSIENT_NETWORK),
        (SourceThrottledError(429), SOURCE_THROTTLED),
        (SourceContractError("broken schema"), SOURCE_CONTRACT),
        (DataQuarantinedError(7, "unknown code"), DATA_QUARANTINED),
        (RuntimeError("missing secret"), "CONFIGURATION"),
    ],
)
def test_예외_종류가_그대로_failure_category가_된다(
    error: Exception, expected: str
) -> None:
    assert failure_category_for_error(error) == expected


def test_기록된_발행_실패는_ledger의_category를_그대로_exit_code로_옮긴다() -> None:
    quarantined = PublicationFailedError(DATA_QUARANTINED, publication_id=uuid4())
    contract = PublicationFailedError(SOURCE_CONTRACT, publication_id=uuid4())
    # 프로세스 어휘에 없는 category는 코드가 예상 못 한 상태이므로 설정 오류로 드러난다.
    unknown = PublicationFailedError(PROJECTION_CONTRACT, publication_id=uuid4())

    assert failure_category_for_error(quarantined) == DATA_QUARANTINED
    assert exit_code_for_error(quarantined) == 65
    assert exit_code_for_error(contract) == 76
    assert failure_category_for_error(unknown) == "CONFIGURATION"


def test_exit_code와_failure_category가_같은_판정을_쓴다() -> None:
    error = SourceUnavailableError("no response", attempts=3)

    assert failure_category_for_error(error) == TRANSIENT_NETWORK
    assert exit_code_for_error(error) == 69


def test_응답없는_일시실패로_죽은_discovery_run은_TRANSIENT_NETWORK로_남는다() -> None:
    ingest = _기록_ingest()
    plan = _계획()

    _영속화(ingest).fail_run(
        plan, SourceUnavailableError("eaT request failed", attempts=3)
    )

    assert ingest.failures == [(plan.run_id, TRANSIENT_NETWORK, plan.completed_at)]


def test_차단과_계약위반은_각자의_카테고리로_남는다() -> None:
    ingest = _기록_ingest()
    plan = _계획()
    영속화 = _영속화(ingest)

    영속화.fail_run(plan, SourceThrottledError(429))
    영속화.fail_run(plan, SourceContractError("broken schema"))

    assert [failure[1] for failure in ingest.failures] == [
        SOURCE_THROTTLED,
        SOURCE_CONTRACT,
    ]


def test_운영자가_닫는_어휘는_프로세스_어휘에_INTERRUPTED만_더한다() -> None:
    assert OPERATOR_CLOSE_CATEGORIES == frozenset(EXIT_CODE_BY_CATEGORY) | {INTERRUPTED}
    # 결론 없이 끝난 실행의 이름이지 종료 코드가 아니다. 검증 뒤 실패는 planned release에 맞지 않는다.
    assert INTERRUPTED not in EXIT_CODE_BY_CATEGORY
    assert PROJECTION_CONTRACT not in OPERATOR_CLOSE_CATEGORIES


def test_TRANSIENT_NETWORK는_replay로_복구하는_검증전_실패에_속한다() -> None:
    assert TRANSIENT_NETWORK in PRE_VALIDATION_FAILURE_CATEGORIES
    assert {SOURCE_CONTRACT, DATA_QUARANTINED} <= PRE_VALIDATION_FAILURE_CATEGORIES
    # 검증을 통과한 뒤 publication을 얼린 실패는 부분 topology를 허용하지 않는다.
    assert PROJECTION_CONTRACT not in PRE_VALIDATION_FAILURE_CATEGORIES


@pytest.mark.parametrize(
    "error",
    [
        postgres_errors.DeadlockDetected("deadlock detected"),
        postgres_errors.SerializationFailure("could not serialize access"),
        postgres_errors.LockNotAvailable("could not obtain lock"),
    ],
)
def test_PostgreSQL_동시성_충돌은_설정_오류가_아니라_다시_돌리면_풀리는_일시_장애다(
    error: Exception,
) -> None:
    """2026-09 daily-reconcile 두 창의 project가 core.organization 교착으로 죽었는데 exit 64로 남아
    설정 사고처럼 보였다(EAT-296). 종료 코드와 기록 category가 같은 판정을 쓰는지도 함께 본다."""
    assert failure_category_for_error(error) == TRANSIENT_NETWORK
    assert exit_code_for_error(error) == 69


def test_동시성_충돌이_아닌_PostgreSQL_오류는_여전히_설정_오류다() -> None:
    assert (
        failure_category_for_error(postgres_errors.UndefinedColumn("no such column"))
        == "CONFIGURATION"
    )


@pytest.mark.parametrize(
    ("error", "transient"),
    [
        (OperationalError("server closed the connection unexpectedly"), True),
        (postgres_errors.ConnectionFailure("connection failure"), True),
        (postgres_errors.AdminShutdown("terminating connection"), True),
        (postgres_errors.CannotConnectNow("starting up"), True),
        (postgres_errors.TooManyConnections("too many clients"), True),
        (postgres_errors.DeadlockDetected("deadlock detected"), True),
        (postgres_errors.QueryCanceled("statement timeout"), False),
        (postgres_errors.DiskFull("no space left"), False),
        (postgres_errors.OutOfMemory("out of memory"), False),
        (postgres_errors.UndefinedColumn("no such column"), False),
        (ValueError("계산 오류"), False),
    ],
)
def test_연결_끊김과_동시성_충돌만_다시_계산할_DB_일시_오류다(
    error: Exception, transient: bool
) -> None:
    assert is_transient_database_error(error) is transient


def test_연결_끊김은_수집이_다음_건을_이어서_부르는_범주로_보내지_않는다() -> None:
    """chunk는 TRANSIENT_NETWORK면 다음 건을 부른다. 기록할 연결이 끊긴 채 소스를 계속 부르면 안 된다."""
    assert (
        failure_category_for_error(OperationalError("the connection is closed"))
        == "CONFIGURATION"
    )
