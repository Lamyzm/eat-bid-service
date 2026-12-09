"""모듈 책임: 발행 하나의 run·발행 행·공고 topology·봉인된 구성원과 제외 원장을 PostgreSQL에서 잠가 읽고, 그 상태가
투영 가능한 모양인지와 구성원 payload가 봉인과 같은지를 판정한다.

거래를 어디서 끊고 무엇을 언제 쓰는지는 `postgres_repository`가 갖는다. 여기는 한 거래 안에서 "무엇을 잠그고 어떤
모양이어야 하는가"만 갖는다 — 한 거래 반영, 묶음 반영, 공개 재검증이 같은 판정을 거치게 하려는 것이다.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

import psycopg

from eatbid.core.models import AuctionProjection
from eatbid.core.postgres_topology import (
    LockedAuctionTopology,
    LockedExclusion,
    lock_auction_topology,
    lock_publication_exclusions,
)
from eatbid.core.projection_stream import MemberEvidence, batched_ids
from eatbid.core.repository import FrozenPublicationMember, ProjectionContractError


@dataclass(frozen=True, slots=True)
class PublicationState:
    run_id: UUID
    run_mode: str
    started_at: datetime
    publication_status: str
    run_status: str
    build_sha: str
    parser_version: str
    expected_count: int
    normalized_count: int
    published_count: int
    # 원장에 적고 뺀 레코드 수(ADR 0061). 발행되는 수는 언제나 `expected_count - excluded_count`다.
    excluded_count: int
    run_excluded_count: int
    validated_at: datetime | None
    activated_at: datetime | None
    canonical_fingerprint: str | None
    projector_version: str | None
    run_published_count: int
    failure_category: str | None
    ended_at: datetime | None
    # 묶음 반영의 체크포인트다. manifest 앞에서부터 몇 구성원을 core에 커밋했는가.
    projected_member_count: int


def lock_projection_inputs(
    cursor: psycopg.Cursor[Any], publication_id: UUID
) -> tuple[PublicationState, LockedAuctionTopology]:
    cursor.execute(
        "select run_id from ingest.publication where publication_id = %s",
        (publication_id,),
    )
    owner = cursor.fetchone()
    if owner is None:
        raise ProjectionContractError("publication does not exist")
    run_id = owner[0]
    cursor.execute(
        """
        select mode, started_at, status, build_sha, parser_version,
               expected_count, published_count, failure_category, ended_at,
               excluded_count
        from ingest.run where run_id = %s for no key update
        """,
        (run_id,),
    )
    run = cursor.fetchone()
    if run is None:
        raise ProjectionContractError("publication owner does not exist")
    topology = lock_auction_topology(
        cursor,
        run_id=run_id,
        run_mode=str(run[0]),
        parser_version=str(run[4]),
    )
    cursor.execute(
        """
        select run_id, status, expected_count, normalized_count,
               published_count, validated_at, activated_at,
               canonical_fingerprint, projector_version, excluded_count,
               projected_member_count
        from ingest.publication where publication_id = %s for no key update
        """,
        (publication_id,),
    )
    publication = cursor.fetchone()
    if publication is None or publication[0] != run_id:
        raise ProjectionContractError("publication does not exist")
    if int(publication[2]) != int(run[5]):
        raise ProjectionContractError(
            "publication expected count differs from locked run"
        )
    return (
        PublicationState(
            run_id=run_id,
            run_mode=str(run[0]),
            started_at=run[1],
            publication_status=str(publication[1]),
            run_status=str(run[2]),
            build_sha=str(run[3]),
            parser_version=str(run[4]),
            expected_count=int(publication[2]),
            normalized_count=int(publication[3]),
            published_count=int(publication[4]),
            excluded_count=int(publication[9]),
            run_excluded_count=int(run[9]),
            validated_at=publication[5],
            activated_at=publication[6],
            canonical_fingerprint=(
                str(publication[7]) if publication[7] is not None else None
            ),
            projector_version=(
                str(publication[8]) if publication[8] is not None else None
            ),
            run_published_count=int(run[6]),
            failure_category=(str(run[7]) if run[7] is not None else None),
            ended_at=run[8],
            projected_member_count=int(publication[10]),
        ),
        topology,
    )


def verify_state_metadata(state: PublicationState) -> None:
    # 발행될 수는 기대에서 원장에 적은 제외를 뺀 것이다(ADR 0061). 제외가 0이면 이전의
    # "기대 = 정규화 = 발행"과 같다.
    publishable_count = state.expected_count - state.excluded_count
    if (
        state.validated_at is None
        or state.excluded_count < 0
        or state.normalized_count != publishable_count
        or state.run_excluded_count != state.excluded_count
    ):
        raise ProjectionContractError("publication validation metadata is incomplete")
    if state.publication_status in {"validated", "projecting"}:
        # 반영 중인 발행은 공개 증거가 아직 없다는 점에서 검증된 발행과 같다. 체크포인트만 다르며, 검증된
        # 발행은 아직 한 건도 반영하지 않았으므로 0이어야 한다.
        if (
            any(
                value is not None
                for value in (
                    state.activated_at,
                    state.canonical_fingerprint,
                    state.projector_version,
                    state.failure_category,
                    state.ended_at,
                )
            )
            or state.published_count != 0
            or state.run_published_count != 0
            or (
                state.publication_status == "validated"
                and state.projected_member_count != 0
            )
        ):
            raise ProjectionContractError(
                "validated publication metadata is inconsistent"
            )
    elif (
        state.activated_at is None
        or state.canonical_fingerprint is None
        or state.projector_version is None
        or state.ended_at is None
        or state.failure_category is not None
        or state.published_count != publishable_count
        or state.run_published_count != publishable_count
    ):
        raise ProjectionContractError("published publication metadata is inconsistent")


def lock_members(
    cursor: psycopg.Cursor[Any],
    *,
    publication_id: UUID,
    topology: LockedAuctionTopology,
    expected_count: int,
    normalized_count: int,
    excluded_count: int,
) -> tuple[tuple[int, ...], tuple[LockedExclusion, ...]]:
    """봉인된 manifest·제외 원장과 구성원 행을 전부 잠그고 구성원 id와 원장 행을 돌려준다.

    잠금은 발행 전체를 한 번에 잡아야 한다 — batch마다 잠그면 뒤 batch를 잠그기 전에 다른 실행이
    앞 batch의 관측을 바꿀 수 있다. 대신 payload는 여기서 읽지 않는다. id 16,000개는 작지만
    payload 16,000개는 노드 메모리를 넘긴다(EAT-94).

    구성원은 기대에서 제외를 뺀 수와 같아야 하고, 원장은 지금 격리된 시도의 관측과 정확히 같은
    `normalize` 단계 행이어야 한다. 투영과 공개 재검증이 같은 대조를 거치므로 제외는 구성원과 함께
    봉인된 사실이 된다(ADR 0061 결정 4). `project` 단계 제외는 이 경로가 아직 만들지 않으므로(EAT-295)
    원장에 있으면 격리 관측과 어긋나 계약 위반으로 닫힌다.
    """
    cursor.execute(
        """
        select normalized_record_id
        from ingest.publication_record
        where publication_id = %s
        order by normalized_record_id
        for no key update
        """,
        (publication_id,),
    )
    manifest_ids = tuple(int(row[0]) for row in cursor.fetchall())
    if (
        len(manifest_ids) != expected_count - excluded_count
        or len(manifest_ids) != normalized_count
    ):
        raise ProjectionContractError("publication manifest cardinality differs")
    if (
        len(topology.candidate_ids) != expected_count
        or not topology.settled
        or topology.member_ids != manifest_ids
    ):
        raise ProjectionContractError("publication candidate topology differs")
    exclusions = lock_publication_exclusions(cursor, publication_id=publication_id)
    if (
        len(exclusions) != excluded_count
        or tuple(exclusion.observation_id for exclusion in exclusions)
        != topology.quarantined_observation_ids
        or any(exclusion.stage != "normalize" for exclusion in exclusions)
    ):
        raise ProjectionContractError(
            "publication exclusion ledger differs from quarantined lineage"
        )
    if not manifest_ids:
        return (), exclusions

    cursor.execute(
        """
        select n.normalized_record_id
        from ingest.publication_record pr
        join ingest.normalized_record n using (normalized_record_id)
        join ingest.raw_observation o using (observation_id)
        where pr.publication_id = %s
        order by n.normalized_record_id
        for no key update of pr, n, o
        """,
        (publication_id,),
    )
    locked_ids = tuple(int(row[0]) for row in cursor.fetchall())
    if locked_ids != manifest_ids:
        raise ProjectionContractError(
            "publication member lineage differs from frozen manifest"
        )
    return manifest_ids, exclusions


def read_member_batches(
    cursor: psycopg.Cursor[Any],
    manifest_ids: tuple[int, ...],
    *,
    run_parser_version: str,
    batch_size: int,
) -> Iterator[tuple[MemberEvidence, ...]]:
    """잠근 구성원의 payload를 manifest 순서대로 batch씩 읽는다.

    `for no key update`를 다시 붙이지 않는 이유는 이 transaction이 `lock_members`에서 이미 그 행을 잠갔기
    때문이다. batch가 요청한 id와 돌아온 id가 하나라도 다르면 잠근 뒤에 행이 사라진 것이므로 계약
    위반으로 닫는다.
    """
    for batch_ids in batched_ids(manifest_ids, batch_size):
        cursor.execute(
            """
            select n.normalized_record_id, n.observation_id, o.source, o.endpoint,
                   n.record_type, n.source_entity_id, n.normalized_payload,
                   n.parser_version, o.content_sha256, o.fetched_at
            from ingest.normalized_record n
            join ingest.raw_observation o using (observation_id)
            where n.normalized_record_id = any(%s)
            order by n.normalized_record_id
            """,
            (list(batch_ids),),
        )
        rows = cursor.fetchall()
        if tuple(int(row[0]) for row in rows) != batch_ids:
            raise ProjectionContractError(
                "publication member lineage differs from frozen manifest"
            )
        batch: list[MemberEvidence] = []
        for row in rows:
            payload = row[6]
            if not isinstance(payload, dict):
                raise ProjectionContractError(
                    "normalized payload must be a JSON object"
                )
            batch.append(
                MemberEvidence(
                    member=FrozenPublicationMember(
                        normalized_record_id=int(row[0]),
                        observation_id=int(row[1]),
                        source_system=str(row[2]),
                        endpoint=str(row[3]),
                        run_parser_version=run_parser_version,
                        record_type=str(row[4]),
                        source_entity_id=str(row[5]),
                        normalized_payload=payload,
                        parser_version=str(row[7]),
                        raw_content_sha256=str(row[8]),
                    ),
                    observed_at=row[9],
                )
            )
        del rows
        yield tuple(batch)


def verify_factory_output(
    member: FrozenPublicationMember, projection: AuctionProjection
) -> None:
    try:
        canonical = json.dumps(
            member.normalized_payload,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        ).encode("utf-8")
    except (TypeError, ValueError) as error:
        raise ProjectionContractError("locked normalized payload is invalid") from error
    expected = (
        member.normalized_record_id,
        member.observation_id,
        member.source_system,
        member.endpoint,
        member.parser_version,
        member.raw_content_sha256,
        member.source_entity_id,
        hashlib.sha256(canonical).hexdigest(),
    )
    actual = (
        projection.normalized_record_id,
        projection.observation_id,
        projection.source_system,
        projection.endpoint,
        projection.parser_version,
        projection.raw_content_sha256,
        projection.external_bid_id,
        projection.normalized_payload_sha256,
    )
    if actual != expected:
        raise ProjectionContractError(
            "projection factory output differs from locked member"
        )
