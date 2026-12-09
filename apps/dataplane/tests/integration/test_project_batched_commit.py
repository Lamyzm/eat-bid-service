"""발행 반영이 공고 회차 묶음마다 짧은 거래로 커밋되고, 죽은 뒤 체크포인트부터 이어지는지 실제 PostgreSQL에서 본다.

`test_project_streaming.py`와 나눈 이유: 그쪽은 메모리 batch가 지문에 독립인지, 여기는 거래 경계와 진행 원장
(`projecting`·체크포인트)이 ADR 0084 결정 1대로 움직이는지다.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from uuid import UUID, uuid4

import pytest

from eatbid.core.postgres_projection_progress import ProjectionBatchProgress
from eatbid.core.postgres_repository import PsycopgCanonicalProjectionRepository
from eatbid.pipeline.project import project_publication, verify_published_publication
from eatbid.pipeline.validate import validate_run

from .conftest import MigratedDatabase, PipelineServices
from .test_normalize_validate import (
    BUILD_SHA,
    VALIDATED_AT,
    capture_detail,
    normalize_one,
    start_run,
)
from .test_project import ACTIVATED_AT

FIXTURE = Path(__file__).parents[1] / "fixtures" / "eat" / "bid-detail-one.xml"
MEMBER_COUNT = 23
COMMIT_BATCH = 7


class _Crash(RuntimeError):
    """묶음 커밋 뒤 pod가 죽은 것을 흉내 낸다. 계약 위반이 아니라 발행을 failed로 두지 않는다."""


def _validated(services: PipelineServices, count: int) -> tuple[UUID, UUID]:
    token = uuid4().hex[:8]
    run_id = start_run(services, expected_count=count)
    body = FIXTURE.read_bytes()
    for index in range(count):
        observation_id = capture_detail(
            services,
            run_id=run_id,
            external_bid_id=f"batched-{token}-{index:05d}",
            body=body,
        )
        normalize_one(services, observation_id)
    publication_id = uuid4()
    result = validate_run(
        run_id=run_id,
        publication_id=publication_id,
        validated_at=VALIDATED_AT,
        repository=services.publication_repository,
    )
    assert result.status == "validated"
    services.connection.commit()
    return run_id, publication_id


def _repository(
    migrated_db: MigratedDatabase,
    services: PipelineServices,
    *,
    commit_batch_size: int,
    report: Callable[[ProjectionBatchProgress], None] = lambda _: None,
) -> PsycopgCanonicalProjectionRepository:
    return PsycopgCanonicalProjectionRepository(
        services.connection,
        migrated_db.connect,
        commit_batch_size=commit_batch_size,
        report_progress=report,
    )


def _ledger(services: PipelineServices, publication_id: UUID) -> tuple[object, ...]:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            select p.status, p.projected_member_count, r.status,
                   (select count(*) from ingest.publication_record pr
                      join core.auction_revision ar using (normalized_record_id)
                     where pr.publication_id = p.publication_id)
              from ingest.publication p join ingest.run r using (run_id)
             where p.publication_id = %s
            """,
            (publication_id,),
        )
        row = cursor.fetchone()
        assert row is not None
        return tuple(row)


def test_묶음_크기만큼_나눠_커밋하고_지문은_한_번에_다시_검증한_것과_같다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    """왜: 한 달 창을 한 거래로 반영하면 40~58분 동안 배포·백업·VACUUM이 막힌다(ADR 0084). 나눠 커밋해도 봉인된
    지문은 발행 전체에 대해 하나여야 한다."""
    _, publication_id = _validated(pipeline_services, MEMBER_COUNT)
    reports: list[ProjectionBatchProgress] = []

    result = project_publication(
        publication_id=publication_id,
        projector_version=BUILD_SHA,
        activated_at=ACTIVATED_AT,
        repository=_repository(
            migrated_db,
            pipeline_services,
            commit_batch_size=COMMIT_BATCH,
            report=reports.append,
        ),
    )

    assert [report.members for report in reports] == [7, 7, 7, 2]
    assert [report.projected_member_count for report in reports] == [7, 14, 21, 23]
    assert all(report.manifest_size == MEMBER_COUNT for report in reports)
    assert result.members_projected == MEMBER_COUNT
    assert result.auction_revisions_inserted == MEMBER_COUNT
    assert _ledger(pipeline_services, publication_id) == (
        "published",
        MEMBER_COUNT,
        "published",
        MEMBER_COUNT,
    )
    evidence = verify_published_publication(
        publication_id=publication_id,
        projector_version=BUILD_SHA,
        repository=pipeline_services.projection_repository,
    )
    assert evidence.canonical_fingerprint == result.canonical_fingerprint


def test_묶음_사이에서_죽으면_반영된_회차는_남고_다음_실행이_체크포인트부터_잇는다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    """왜: 58분째 교착이면 지금은 처음부터 다시 한다. 묶음이면 커밋된 회차는 각각 완결로 남고(사용자 승인) 다음
    실행은 남은 묶음만 쓴다. 그 사이 validate를 다시 불러도 같은 검증으로 돌아와야 DAG 재시도가 이어진다."""
    run_id, publication_id = _validated(pipeline_services, MEMBER_COUNT)

    def crash_after_second(progress: ProjectionBatchProgress) -> None:
        if progress.projected_member_count == 2 * COMMIT_BATCH:
            raise _Crash("pod lost after commit")

    with pytest.raises(_Crash):
        project_publication(
            publication_id=publication_id,
            projector_version=BUILD_SHA,
            activated_at=ACTIVATED_AT,
            repository=_repository(
                migrated_db,
                pipeline_services,
                commit_batch_size=COMMIT_BATCH,
                report=crash_after_second,
            ),
        )
    assert _ledger(pipeline_services, publication_id) == (
        "projecting",
        2 * COMMIT_BATCH,
        "validated",
        2 * COMMIT_BATCH,
    )

    again = validate_run(
        run_id=run_id,
        publication_id=publication_id,
        validated_at=VALIDATED_AT,
        repository=pipeline_services.publication_repository,
    )
    pipeline_services.connection.commit()
    assert again.status == "validated"

    reports: list[ProjectionBatchProgress] = []
    result = project_publication(
        publication_id=publication_id,
        projector_version=BUILD_SHA,
        activated_at=ACTIVATED_AT,
        repository=_repository(
            migrated_db,
            pipeline_services,
            commit_batch_size=COMMIT_BATCH,
            report=reports.append,
        ),
    )
    assert [report.first_position for report in reports] == [14, 21]
    assert result.auction_revisions_inserted == MEMBER_COUNT - 2 * COMMIT_BATCH
    assert result.members_projected == MEMBER_COUNT
    assert _ledger(pipeline_services, publication_id)[0] == "published"
    evidence = verify_published_publication(
        publication_id=publication_id,
        projector_version=BUILD_SHA,
        repository=pipeline_services.projection_repository,
    )
    assert evidence.canonical_fingerprint == result.canonical_fingerprint


def test_묶음_크기_0은_한_거래로_반영하고_반영_중이던_발행도_그_거래에서_마저_끝낸다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    """왜: 0은 되돌리기 스위치다. 묶음으로 반영하다 멈춘 발행이 남아 있어도 옛 동작으로 돌리면 그 발행을 끝낼 수
    있어야 코드를 되돌리기 전에 `projecting`을 비울 수 있다."""
    _, publication_id = _validated(pipeline_services, MEMBER_COUNT)

    def crash_after_first(progress: ProjectionBatchProgress) -> None:
        raise _Crash("pod lost after commit")

    with pytest.raises(_Crash):
        project_publication(
            publication_id=publication_id,
            projector_version=BUILD_SHA,
            activated_at=ACTIVATED_AT,
            repository=_repository(
                migrated_db,
                pipeline_services,
                commit_batch_size=COMMIT_BATCH,
                report=crash_after_first,
            ),
        )
    assert _ledger(pipeline_services, publication_id)[:2] == (
        "projecting",
        COMMIT_BATCH,
    )

    reports: list[ProjectionBatchProgress] = []
    result = project_publication(
        publication_id=publication_id,
        projector_version=BUILD_SHA,
        activated_at=ACTIVATED_AT,
        repository=_repository(
            migrated_db, pipeline_services, commit_batch_size=0, report=reports.append
        ),
    )
    assert reports == []
    assert result.auction_revisions_inserted == MEMBER_COUNT - COMMIT_BATCH
    assert _ledger(pipeline_services, publication_id) == (
        "published",
        MEMBER_COUNT,
        "published",
        MEMBER_COUNT,
    )


def leave_projecting(services: PipelineServices, migrated_db: MigratedDatabase) -> UUID:
    """첫 묶음을 커밋한 뒤 죽은 발행 하나를 만든다. 다른 시험이 반영 중 상태를 재료로 쓴다."""
    _, publication_id = _validated(services, MEMBER_COUNT)

    def crash(progress: ProjectionBatchProgress) -> None:
        raise _Crash("pod lost after commit")

    with pytest.raises(_Crash):
        project_publication(
            publication_id=publication_id,
            projector_version=BUILD_SHA,
            activated_at=ACTIVATED_AT,
            repository=_repository(
                migrated_db, services, commit_batch_size=COMMIT_BATCH, report=crash
            ),
        )
    return publication_id


def test_repository는_음수_묶음_크기를_거부한다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    for commit_batch_size in (-1, True):
        with pytest.raises(ValueError, match="batch size"):
            _repository(
                migrated_db, pipeline_services, commit_batch_size=commit_batch_size
            )
