"""모듈 책임: 발행 하나를 PostgreSQL에서 잠그고, 봉인된 구성원·제외 원장과 실행 상태가 서로 어긋나지 않는지
확인한 뒤 core 투영을 공고 회차 묶음 거래로 커밋하고 마지막 짧은 거래에서 발행을 활성화한다(ADR 0084 결정 1).

행을 쓰는 방법은 writer 모듈들이, 체크포인트 원장은 `postgres_projection_progress`가 갖고, 여기는 무엇을 어떤
순서로 잠그고 거래를 어디서 끊으며 어떤 실패를 어떤 범주로 기록할지를 갖는다.
"""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from enum import Enum
from typing import Any, TypeVar
from uuid import UUID

import psycopg

from eatbid.core.models import (
    AuctionProjection,
    ProjectionFingerprintItem,
    ProjectResult,
    canonical_projection_fingerprint,
    sealed_publication_fingerprint,
)
from eatbid.core.postgres_projection_progress import (
    DEFAULT_PUBLICATION_PROJECTION_BATCH_SIZE,
    UNBOUNDED_PROJECTION_BATCH,
    ProjectionBatchProgress,
    advance_checkpoint,
    begin_projecting,
    count_members_without_revision,
    lock_batch_members,
    lock_projecting_checkpoint,
    report_batch_progress,
)
from eatbid.core.postgres_projection_writer import CanonicalProjectionWriter
from eatbid.core.postgres_publication_inputs import (
    PublicationState,
    lock_members,
    lock_projection_inputs,
    read_member_batches,
    verify_factory_output,
    verify_state_metadata,
)
from eatbid.core.postgres_topology import (
    LockedAuctionTopology,
)
from eatbid.core.projection_models import AppliedProjectionCounts
from eatbid.core.projection_stream import (
    PROJECTION_BATCH_SIZE,
    batched_ids,
    fingerprint_member_batches,
    project_member_batches,
)
from eatbid.core.repository import (
    ProjectionContractError,
    ProjectionFactory,
    ProjectionTransactionScopeError,
    PublishedProjectionEvidence,
)
from eatbid.transaction_scope import require_idle

PROJECTION_CONTRACT = "PROJECTION_CONTRACT"

# 교착으로 되돌려진 거래를 몇 번까지 다시 하나. 거래 하나가 묶음 하나라 PostgreSQL이 교착을 끊으며 그 묶음만
# 되돌리므로 같은 입력으로 다시 해도 남는 것이 없다. 그래도 끝없이 돌리지 않는 이유는, 같은 자리에서 거듭
# 교착한다면 일시적인 경합이 아니라 잠금 순서가 틀린 것이라 드러나야 하기 때문이다.
#
# 잠금 방식도 여기서 정한다. core·ingest의 행 잠금은 `FOR UPDATE`가 아니라 `FOR NO KEY UPDATE`다.
# mart 표는 core·ingest 행을 외래키로 가리키고, 행을 넣을 때마다 PostgreSQL은 가리키는 행에
# `FOR KEY SHARE`를 건다. `FOR UPDATE`는 그것과 충돌해 뮤텍스 밖에서 도는 mart 빌드와 교착했다
# (2026-09-19~28에 7번, daily-reconcile 발행 둘이 통째로 버려짐, EAT-286). 투영은 잠근 행을 지우거나
# 키를 바꾸지 않으므로 `FOR NO KEY UPDATE`로 잃는 보호가 없다. 규칙은 `test_row_lock_mode.py`가 지킨다.
#
# 발행끼리 함께 쓰는 공유 행(코드값·기관·업체·업체 계정·공고)은 그보다 약한 `FOR KEY SHARE`다(ADR 0070). 발행은
# 2026-10-16부터 mutex 없이 동시에 돈다. `FOR NO KEY UPDATE`는 이 거래가 고치는 자기 발행·실행 상태 행에만 남는다.
PROJECTION_DEADLOCK_ATTEMPTS = 3

# 발행 상태마다 짝이 되는 run 상태다. 반영 중인 발행의 run은 `validated`에 머문다(`begin_projecting` 참조).
_RUN_STATUS_FOR_PUBLICATION = {
    "validated": "validated",
    "projecting": "validated",
    "published": "published",
}

_T = TypeVar("_T")


@dataclass(frozen=True, slots=True)
class _OpenedProjection:
    """반영을 시작하거나 잇는 거래가 잠가서 확인한 결과다. 묶음 거래들은 이것을 다시 잠가 대조한다."""

    run_id: UUID
    parser_version: str
    manifest_ids: tuple[int, ...]


@dataclass(frozen=True, slots=True)
class _AppliedBatch:
    first_position: int
    members: int
    applied: AppliedProjectionCounts


class _BatchOutcome(Enum):
    """묶음을 쓰지 않고 끝난 거래의 이유다."""

    CHECKPOINT_COMPLETE = "checkpoint-complete"
    ACTIVATED_ELSEWHERE = "activated-elsewhere"


class PsycopgCanonicalProjectionRepository:
    def __init__(
        self,
        connection: psycopg.Connection[Any],
        failure_connection_factory: Callable[[], psycopg.Connection[Any]],
        *,
        batch_size: int = PROJECTION_BATCH_SIZE,
        commit_batch_size: int = DEFAULT_PUBLICATION_PROJECTION_BATCH_SIZE,
        report_progress: Callable[
            [ProjectionBatchProgress], None
        ] = report_batch_progress,
    ) -> None:
        if (
            isinstance(batch_size, bool)
            or not isinstance(batch_size, int)
            or batch_size < 1
        ):
            raise ValueError("projection batch size must be a positive integer")
        if (
            isinstance(commit_batch_size, bool)
            or not isinstance(commit_batch_size, int)
            or commit_batch_size < UNBOUNDED_PROJECTION_BATCH
        ):
            raise ValueError(
                "publication projection batch size must be a non-negative integer"
            )
        self._connection = connection
        self._failure_connection_factory = failure_connection_factory
        # 한 번에 메모리에 올리는 구성원 수(EAT-94)다. 거래 경계와는 별개다.
        self._batch_size = batch_size
        # 거래 하나가 커밋하는 구성원 수다. 0이면 발행 하나를 거래 하나로 반영한다(옛 동작, 되돌리기 스위치).
        self._commit_batch_size = commit_batch_size
        self._report_progress = report_progress

    def project_publication(
        self,
        *,
        publication_id: UUID,
        projector_version: str,
        activated_at: datetime,
        projection_factory: ProjectionFactory,
    ) -> ProjectResult:
        """검증된 발행을 core에 반영하고 활성화한다.

        묶음 크기가 0이면 아래 단계를 거래 하나에서 모두 한다. 아니면 단계마다, 쓰기는 묶음마다 거래를 끊는다.

        1. 시작: 발행·run·구성원 id를 잠가 확인하고 `validated`면 `projecting`으로 올린다. 이미 `published`면 쓰지
           않고 다시 검증만 한다(재실행 멱등).
        2. 지문: 쓰지 않고 전 구성원을 투영·검증해 지문 항목을 모은다. 계약 위반은 여기서 드러나 아무 행도 쓰지
           않는다. 죽은 반영을 이을 때 앞 묶음의 지문 항목도 이것으로 되살린다.
        3. 묶음: 체크포인트부터 묶음마다 구성원을 잠가 쓰고 같은 거래에서 체크포인트를 옮긴다.
        4. 활성화: 다시 잠가 체크포인트가 끝까지 갔고 모든 구성원이 revision을 가졌는지 본 뒤 `published`로 올린다.
        """
        require_idle(
            self._connection,
            message="projection requires an idle transaction owned by the repository",
            error_type=ProjectionTransactionScopeError,
        )
        try:
            if self._commit_batch_size == UNBOUNDED_PROJECTION_BATCH:
                return self._transact(
                    lambda cursor: self._project_whole(
                        cursor,
                        publication_id=publication_id,
                        projector_version=projector_version,
                        activated_at=activated_at,
                        projection_factory=projection_factory,
                    )
                )
            return self._project_batched(
                publication_id=publication_id,
                projector_version=projector_version,
                activated_at=activated_at,
                projection_factory=projection_factory,
            )
        except ProjectionContractError:
            self._mark_projection_failed(
                publication_id=publication_id, failed_at=activated_at
            )
            raise

    def _transact(self, work: Callable[[psycopg.Cursor[Any]], _T]) -> _T:
        for attempt in range(1, PROJECTION_DEADLOCK_ATTEMPTS + 1):
            try:
                with (
                    self._connection.transaction(),
                    self._connection.cursor() as cursor,
                ):
                    return work(cursor)
            except psycopg.errors.DeadlockDetected:
                # 마지막 시도까지 교착이면 그대로 올린다. 발행 실패로 표시하지 않는 이유는 계약 위반이
                # 아니어서다 — 발행은 검증된(또는 반영 중인) 채로 남아 다음 실행이 체크포인트부터 잇는다.
                if attempt == PROJECTION_DEADLOCK_ATTEMPTS:
                    raise
        raise AssertionError("unreachable: the loop returns or raises")

    def _project_whole(
        self,
        cursor: psycopg.Cursor[Any],
        *,
        publication_id: UUID,
        projector_version: str,
        activated_at: datetime,
        projection_factory: ProjectionFactory,
    ) -> ProjectResult:
        opened = self._open(
            cursor,
            publication_id=publication_id,
            projector_version=projector_version,
            activated_at=activated_at,
            projection_factory=projection_factory,
        )
        if isinstance(opened, ProjectResult):
            return opened
        items = fingerprint_member_batches(
            read_member_batches(
                cursor,
                opened.manifest_ids,
                run_parser_version=opened.parser_version,
                batch_size=self._batch_size,
            ),
            projection_factory=projection_factory,
            verify_output=verify_factory_output,
        )
        step = self._apply_next_batch(
            cursor,
            publication_id=publication_id,
            opened=opened,
            batch_size=len(opened.manifest_ids),
            projection_factory=projection_factory,
        )
        applied = (
            step.applied
            if isinstance(step, _AppliedBatch)
            else AppliedProjectionCounts()
        )
        fingerprint = self._activate(
            cursor,
            publication_id=publication_id,
            projector_version=projector_version,
            activated_at=activated_at,
            items=items,
        )
        if fingerprint is None:
            raise ProjectionContractError("publication transition was not serialized")
        return self._result(
            publication_id, len(opened.manifest_ids), applied, fingerprint
        )

    def _project_batched(
        self,
        *,
        publication_id: UUID,
        projector_version: str,
        activated_at: datetime,
        projection_factory: ProjectionFactory,
    ) -> ProjectResult:
        def reopen(cursor: psycopg.Cursor[Any]) -> _OpenedProjection | ProjectResult:
            return self._open(
                cursor,
                publication_id=publication_id,
                projector_version=projector_version,
                activated_at=activated_at,
                projection_factory=projection_factory,
            )

        opened = self._transact(reopen)
        if isinstance(opened, ProjectResult):
            return opened
        # 지문 단계는 읽기만 한다. 봉인된 ingest 행은 아무도 고치지 않으므로(정규화 행·관측은 insert뿐이다) 잠그지
        # 않고 짧은 거래로 나눠 읽어도 묶음 거래가 잠가 읽는 것과 같다.
        items: list[ProjectionFingerprintItem] = []
        for chunk in batched_ids(opened.manifest_ids, self._batch_size):
            items.extend(
                self._transact(
                    lambda cursor, chunk=chunk: fingerprint_member_batches(
                        read_member_batches(
                            cursor,
                            chunk,
                            run_parser_version=opened.parser_version,
                            batch_size=self._batch_size,
                        ),
                        projection_factory=projection_factory,
                        verify_output=verify_factory_output,
                    )
                )
            )
        applied = AppliedProjectionCounts()
        while True:
            started = time.monotonic()
            attempts = 0

            def write(cursor: psycopg.Cursor[Any]) -> _AppliedBatch | _BatchOutcome:
                nonlocal attempts
                attempts += 1
                return self._apply_next_batch(
                    cursor,
                    publication_id=publication_id,
                    opened=opened,
                    batch_size=self._commit_batch_size,
                    projection_factory=projection_factory,
                )

            step = self._transact(write)
            if step == _BatchOutcome.ACTIVATED_ELSEWHERE:
                # 같은 발행을 반영하던 다른 실행이 먼저 활성화했다. 옛 한 거래 경로처럼 쓰지 않고 검증만 한다. 건수는
                # 이 실행이 실제로 넣은 것이라 두 실행의 합이 언제나 발행 크기와 맞는다.
                return self._verified_elsewhere(reopen, applied)
            if step == _BatchOutcome.CHECKPOINT_COMPLETE:
                break
            assert isinstance(step, _AppliedBatch)
            applied += step.applied
            self._report_progress(
                ProjectionBatchProgress(
                    publication_id=str(publication_id),
                    first_position=step.first_position,
                    members=step.members,
                    projected_member_count=step.first_position + step.members,
                    manifest_size=len(opened.manifest_ids),
                    seconds=round(time.monotonic() - started, 3),
                    attempts=attempts,
                )
            )
        fingerprint = self._transact(
            lambda cursor: self._activate(
                cursor,
                publication_id=publication_id,
                projector_version=projector_version,
                activated_at=activated_at,
                items=tuple(items),
            )
        )
        if fingerprint is None:
            return self._verified_elsewhere(reopen, applied)
        return self._result(
            publication_id, len(opened.manifest_ids), applied, fingerprint
        )

    def _verified_elsewhere(
        self,
        reopen: Callable[[psycopg.Cursor[Any]], _OpenedProjection | ProjectResult],
        applied: AppliedProjectionCounts,
    ) -> ProjectResult:
        verified = self._transact(reopen)
        if not isinstance(verified, ProjectResult):
            raise ProjectionContractError(
                "published publication returned to projecting"
            )
        return self._result(
            verified.publication_id,
            verified.members_projected,
            applied,
            verified.canonical_fingerprint,
        )

    def _open(
        self,
        cursor: psycopg.Cursor[Any],
        *,
        publication_id: UUID,
        projector_version: str,
        activated_at: datetime,
        projection_factory: ProjectionFactory,
    ) -> _OpenedProjection | ProjectResult:
        state, topology = lock_projection_inputs(cursor, publication_id)
        if state.publication_status == "published":
            return self._verify_published_locked(
                cursor,
                state=state,
                topology=topology,
                publication_id=publication_id,
                projector_version=projector_version,
                activated_at=activated_at,
                projection_factory=projection_factory,
            )
        self._require_projectable(
            state, projector_version=projector_version, activated_at=activated_at
        )
        manifest_ids, _ = lock_members(
            cursor,
            publication_id=publication_id,
            topology=topology,
            expected_count=state.expected_count,
            normalized_count=state.normalized_count,
            excluded_count=state.excluded_count,
        )
        if state.publication_status == "validated":
            begin_projecting(cursor, publication_id=publication_id)
        return _OpenedProjection(
            run_id=state.run_id,
            parser_version=state.parser_version,
            manifest_ids=manifest_ids,
        )

    def _apply_next_batch(
        self,
        cursor: psycopg.Cursor[Any],
        *,
        publication_id: UUID,
        opened: _OpenedProjection,
        batch_size: int,
        projection_factory: ProjectionFactory,
    ) -> _AppliedBatch | _BatchOutcome:
        """체크포인트 다음 묶음 하나를 쓰고 같은 거래에서 체크포인트를 옮긴다.

        구성원 하나가 공고 회차 하나라(validate가 같은 공고 중복을 막는다) 한 회차의 개정본·기관·명단·낙찰은 언제나 한
        거래에 함께 들어간다. 쓸 자리는 잠근 체크포인트가 정한다(`lock_projecting_checkpoint` 참조).
        """
        checkpoint = lock_projecting_checkpoint(
            cursor, publication_id=publication_id, run_id=opened.run_id
        )
        if checkpoint is None:
            return _BatchOutcome.ACTIVATED_ELSEWHERE
        if checkpoint >= len(opened.manifest_ids):
            return _BatchOutcome.CHECKPOINT_COMPLETE
        batch_ids = opened.manifest_ids[checkpoint : checkpoint + batch_size]
        lock_batch_members(cursor, publication_id=publication_id, batch_ids=batch_ids)
        writer = CanonicalProjectionWriter()

        def apply(
            projection: AuctionProjection, observed_at: datetime
        ) -> AppliedProjectionCounts:
            return writer.apply(
                cursor,
                projection=projection,
                observed_at=observed_at,
                allow_insert=True,
            )

        streamed = project_member_batches(
            read_member_batches(
                cursor,
                batch_ids,
                run_parser_version=opened.parser_version,
                batch_size=self._batch_size,
            ),
            projection_factory=projection_factory,
            verify_output=verify_factory_output,
            apply=apply,
        )
        advance_checkpoint(
            cursor,
            publication_id=publication_id,
            first_position=checkpoint,
            next_position=checkpoint + len(batch_ids),
        )
        return _AppliedBatch(
            first_position=checkpoint, members=len(batch_ids), applied=streamed.applied
        )

    def _activate(
        self,
        cursor: psycopg.Cursor[Any],
        *,
        publication_id: UUID,
        projector_version: str,
        activated_at: datetime,
        items: tuple[ProjectionFingerprintItem, ...],
    ) -> str | None:
        """체크포인트가 끝까지 갔고 관계 집합이 맞을 때만 발행을 공개한다. id와 원장만 다시 잠그므로 2만 건 창도 짧다.

        다른 실행이 먼저 활성화했으면 None이다.
        """
        state, topology = lock_projection_inputs(cursor, publication_id)
        if state.publication_status == "published":
            return None
        if state.publication_status != "projecting":
            raise ProjectionContractError("publication is not projecting")
        self._require_projectable(
            state, projector_version=projector_version, activated_at=activated_at
        )
        manifest_ids, exclusions = lock_members(
            cursor,
            publication_id=publication_id,
            topology=topology,
            expected_count=state.expected_count,
            normalized_count=state.normalized_count,
            excluded_count=state.excluded_count,
        )
        if state.projected_member_count != len(manifest_ids) or len(items) != len(
            manifest_ids
        ):
            raise ProjectionContractError(
                "publication projection checkpoint is incomplete"
            )
        if count_members_without_revision(cursor, publication_id=publication_id):
            raise ProjectionContractError(
                "projected publication member has no canonical revision"
            )
        fingerprint = sealed_publication_fingerprint(
            canonical_projection_fingerprint(items),
            (
                (exclusion.observation_id, exclusion.stage, exclusion.reason_code)
                for exclusion in exclusions
            ),
        )
        cursor.execute(
            """
            update ingest.publication
            set status = 'published', activated_at = %s,
                published_count = normalized_count,
                canonical_fingerprint = %s, projector_version = %s
            where publication_id = %s and status = 'projecting'
            """,
            (activated_at, fingerprint, projector_version, publication_id),
        )
        if cursor.rowcount != 1:
            raise ProjectionContractError("publication transition was not serialized")
        cursor.execute(
            """
            update ingest.run
            set status = 'published', ended_at = %s,
                published_count = expected_count - excluded_count
            where run_id = %s and status = 'validated'
            """,
            (activated_at, state.run_id),
        )
        if cursor.rowcount != 1:
            raise ProjectionContractError("run publication transition failed")
        return fingerprint

    @staticmethod
    def _result(
        publication_id: UUID,
        members_projected: int,
        applied: AppliedProjectionCounts,
        fingerprint: str,
    ) -> ProjectResult:
        return ProjectResult(
            publication_id=publication_id,
            members_projected=members_projected,
            auction_attempts_inserted=applied.auction_attempts,
            auction_revisions_inserted=applied.auction_revisions,
            organizations_inserted=applied.organizations,
            code_values_inserted=applied.code_values,
            code_labels_inserted=applied.code_labels,
            relationships_inserted=applied.relationships,
            canonical_fingerprint=fingerprint,
            supplier_parties_inserted=applied.supplier_parties,
            supplier_accounts_inserted=applied.supplier_accounts,
            bid_submissions_inserted=applied.bid_submissions,
            award_decisions_inserted=applied.award_decisions,
            attempt_links_inserted=applied.attempt_links,
            reserve_price_draws_inserted=applied.reserve_price_draws,
        )

    def _require_projectable(
        self,
        state: PublicationState,
        *,
        projector_version: str,
        activated_at: datetime,
    ) -> None:
        if state.publication_status not in {"validated", "projecting"}:
            raise ProjectionContractError(
                "publication must be validated before projection"
            )
        self._require_common_state(state, projector_version=projector_version)
        if state.validated_at is None or activated_at < max(
            state.validated_at, state.started_at
        ):
            raise ProjectionContractError(
                "publication activation chronology is invalid"
            )

    def _require_common_state(
        self, state: PublicationState, *, projector_version: str
    ) -> None:
        if (
            _RUN_STATUS_FOR_PUBLICATION.get(state.publication_status)
            != state.run_status
        ):
            raise ProjectionContractError("publication and run status differ")
        if projector_version != state.build_sha:
            raise ProjectionContractError("projector version differs from locked run")
        verify_state_metadata(state)

    def verify_published_publication(
        self,
        *,
        publication_id: UUID,
        projector_version: str,
        projection_factory: ProjectionFactory,
    ) -> PublishedProjectionEvidence:
        require_idle(
            self._connection,
            message="projection verification requires an idle repository transaction",
            error_type=ProjectionTransactionScopeError,
        )
        with self._connection.transaction(), self._connection.cursor() as cursor:
            state, topology = lock_projection_inputs(cursor, publication_id)
            if state.publication_status != "published":
                raise ProjectionContractError("publication is not published")
            result = self._verify_published_locked(
                cursor,
                state=state,
                topology=topology,
                publication_id=publication_id,
                projector_version=projector_version,
                activated_at=None,
                projection_factory=projection_factory,
            )
            cursor.execute(
                """
                select count(distinct ao.organization_id),
                       count(distinct ar.auction_attempt_id),
                       count(distinct ar.auction_revision_id)
                from ingest.publication_record pr
                join core.auction_revision ar using (normalized_record_id)
                join core.auction_organization ao using (auction_revision_id)
                where pr.publication_id = %s
                """,
                (publication_id,),
            )
            counts = cursor.fetchone()
            if counts is None:
                raise ProjectionContractError(
                    "published canonical evidence query returned no row"
                )
            # 명단·낙찰은 별도 질의다. 위 질의에 조인하면 revision 하나가 명단 행 수만큼 늘어나
            # `count(distinct ...)` 밖의 수가 전부 흔들린다.
            cursor.execute(
                """
                select
                  (select count(*) from core.bid_submission s
                    where s.auction_revision_id = ar.auction_revision_id),
                  (select count(*) from core.award_decision d
                    where d.auction_revision_id = ar.auction_revision_id)
                from ingest.publication_record pr
                join core.auction_revision ar using (normalized_record_id)
                where pr.publication_id = %s
                """,
                (publication_id,),
            )
            roster_counts = cursor.fetchall()
            return PublishedProjectionEvidence(
                publication_id=publication_id,
                members_projected=result.members_projected,
                organization_count=int(counts[0]),
                auction_attempt_count=int(counts[1]),
                auction_revision_count=int(counts[2]),
                canonical_fingerprint=result.canonical_fingerprint,
                bid_submission_count=sum(int(row[0]) for row in roster_counts),
                award_decision_count=sum(int(row[1]) for row in roster_counts),
            )

    def _verify_published_locked(
        self,
        cursor: psycopg.Cursor[Any],
        *,
        state: PublicationState,
        topology: LockedAuctionTopology,
        publication_id: UUID,
        projector_version: str,
        activated_at: datetime | None,
        projection_factory: ProjectionFactory,
    ) -> ProjectResult:
        """이미 공개된 발행을 쓰지 않고 다시 투영해 core 행·지문이 봉인과 같은지 본다(재실행과 종단 검증).

        한 거래에서 전 구성원을 다시 읽으므로 큰 발행이면 길다. 정상 반영 경로는 이것을 쓰지 않는다 — 같은 발행을
        두 번 project하는 재실행과 시험의 종단 검증만 여기로 온다.
        """
        self._require_common_state(state, projector_version=projector_version)
        effective_activated_at = activated_at or state.activated_at
        if (
            state.validated_at is None
            or effective_activated_at is None
            or effective_activated_at < max(state.validated_at, state.started_at)
        ):
            raise ProjectionContractError(
                "publication activation chronology is invalid"
            )
        manifest_ids, exclusions = lock_members(
            cursor,
            publication_id=publication_id,
            topology=topology,
            expected_count=state.expected_count,
            normalized_count=state.normalized_count,
            excluded_count=state.excluded_count,
        )
        writer = CanonicalProjectionWriter()

        def verify(
            projection: AuctionProjection, observed_at: datetime
        ) -> AppliedProjectionCounts:
            return writer.apply(
                cursor,
                projection=projection,
                observed_at=observed_at,
                allow_insert=False,
            )

        streamed = project_member_batches(
            read_member_batches(
                cursor,
                manifest_ids,
                run_parser_version=state.parser_version,
                batch_size=self._batch_size,
            ),
            projection_factory=projection_factory,
            verify_output=verify_factory_output,
            apply=verify,
        )
        fingerprint = sealed_publication_fingerprint(
            streamed.canonical_fingerprint,
            (
                (exclusion.observation_id, exclusion.stage, exclusion.reason_code)
                for exclusion in exclusions
            ),
        )
        if state.canonical_fingerprint != fingerprint:
            raise ProjectionContractError(
                "published canonical fingerprint differs from frozen members"
            )
        if state.projector_version != projector_version:
            raise ProjectionContractError("published projector version differs")
        return self._result(
            publication_id, streamed.members_projected, streamed.applied, fingerprint
        )

    def _mark_projection_failed(
        self, *, publication_id: UUID, failed_at: datetime
    ) -> None:
        with (
            self._failure_connection_factory() as connection,
            connection.transaction(),
            connection.cursor() as cursor,
        ):
            self._mark_projection_failed_locked(
                cursor, publication_id=publication_id, failed_at=failed_at
            )

    @staticmethod
    def _mark_projection_failed_locked(
        cursor: psycopg.Cursor[Any], *, publication_id: UUID, failed_at: datetime
    ) -> None:
        cursor.execute(
            "select run_id from ingest.publication where publication_id = %s",
            (publication_id,),
        )
        owner = cursor.fetchone()
        if owner is None:
            return
        run_id = owner[0]
        cursor.execute(
            """
            select status, started_at from ingest.run
            where run_id = %s for no key update
            """,
            (run_id,),
        )
        run = cursor.fetchone()
        if run is None:
            return
        cursor.execute(
            """
            select run_id, status, validated_at from ingest.publication
            where publication_id = %s for no key update
            """,
            (publication_id,),
        )
        publication = cursor.fetchone()
        if (
            publication is None
            or publication[0] != run_id
            or str(run[0]) != "validated"
            or str(publication[1]) not in {"validated", "projecting"}
        ):
            return
        if publication[2] is None:
            raise ProjectionContractError(
                "projection failure requires a validation timestamp"
            )
        cursor.execute(
            # 반영 중이던 발행이면 앞 묶음이 이미 커밋한 회차는 core에 남는다. 각 회차는 완결이고(ADR 0084 결정 1)
            # 체크포인트가 그 범위를 기록하므로 지우지 않는다. 계약 위반은 지문 단계가 쓰기 전에 잡으므로 여기
            # 오는 반영 중 실패는 쓰기 도중 core와의 충돌뿐이다.
            "update ingest.publication set status = 'failed' where publication_id = %s",
            (publication_id,),
        )
        cursor.execute(
            """
                update ingest.run
                set status = 'failed', failure_category = %s, ended_at = %s
                where run_id = %s and status = 'validated'
                """,
            (
                PROJECTION_CONTRACT,
                max(failed_at, run[1], publication[2]),
                run_id,
            ),
        )
        if cursor.rowcount != 1:
            raise ProjectionContractError("projection failure transition failed")
