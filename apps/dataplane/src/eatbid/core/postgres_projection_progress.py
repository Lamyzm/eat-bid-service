"""모듈 책임: 회차 묶음 반영의 진행 원장(`ingest.publication`의 `projecting` 상태와 체크포인트)을 잠그고 옮기며,
묶음 하나의 구성원 행을 그 묶음 거래 안에서 잠근다(ADR 0084 결정 1).

무엇을 어떤 순서로 반영할지는 `postgres_repository`가, 행을 어떻게 쓰는지는 writer들이 갖는다. 여기는 "지금
이 거래가 체크포인트의 다음 자리를 쓸 차례인가"와 "다 썼는가"만 판정한다.
"""

from __future__ import annotations

import json
import sys
from dataclasses import asdict, dataclass
from typing import Any
from uuid import UUID

import psycopg

from eatbid.core.repository import ProjectionContractError

# 묶음 하나가 core에 커밋하는 구성원(= 공고 회차) 수의 기본값이다. 0은 "한 거래로 전부"이며 옛 동작이다.
#
# 근거: 2026-12 운영의 백필·재처리 발행은 1만6천~2만 건을 한 거래로 40~58분에 반영했다(ADR 0070, 0084 진단 표).
# 구성원 하나에 0.12~0.22초다. 목표는 거래 하나에 수 초라서 20이면 2.4~4.4초다. 로컬 통합 시험의 실측은 이보다
# 열 배쯤 빠르다(경합·디스크 없음) — 운영 값을 로컬 값으로 정하면 거래가 다시 길어진다. 묶음마다 걸린 시간이
# stderr에 한 줄씩 남으므로(`ProjectionBatchProgress`) 운영 실측으로 다시 맞춘다. 거래 머리(run·발행 행 잠금,
# 체크포인트 갱신)는 밀리초라 2만 건 창이 1,000 거래가 돼도 그 몫은 몇 초다.
DEFAULT_PUBLICATION_PROJECTION_BATCH_SIZE = 20
UNBOUNDED_PROJECTION_BATCH = 0


@dataclass(frozen=True, slots=True)
class ProjectionBatchProgress:
    """커밋한 묶음 하나의 기록이다. 묶음 크기를 운영 실측으로 다시 맞추는 재료라 로그 한 줄로 남긴다."""

    publication_id: str
    first_position: int
    members: int
    projected_member_count: int
    manifest_size: int
    seconds: float
    attempts: int


def report_batch_progress(progress: ProjectionBatchProgress) -> None:
    """stderr에 JSON 한 줄로 쓴다. stdout은 CLI 결과 JSON 자리라 섞으면 Argo 출력 파라미터가 깨진다."""
    print(
        json.dumps(
            {"event": "projection-batch", **asdict(progress)},
            sort_keys=True,
            separators=(",", ":"),
        ),
        file=sys.stderr,
    )


def begin_projecting(cursor: psycopg.Cursor[Any], *, publication_id: UUID) -> None:
    """검증된 발행을 반영 중으로 올린다. run은 `validated`에 둔다 — run 상태 어휘를 늘리지 않으려는 것이고,
    발행이 활성화될 때 둘이 함께 `published`가 된다."""
    cursor.execute(
        """
        update ingest.publication
           set status = 'projecting', projected_member_count = 0,
               projection_progressed_at = clock_timestamp()
         where publication_id = %s and status = 'validated'
        """,
        (publication_id,),
    )
    if cursor.rowcount != 1:
        raise ProjectionContractError(
            "publication projecting transition was not serialized"
        )


def lock_projecting_checkpoint(
    cursor: psycopg.Cursor[Any], *, publication_id: UUID, run_id: UUID
) -> int | None:
    """run → 발행 순으로 잠그고 지금 체크포인트를 돌려준다. 다른 실행이 이미 활성화했으면 None이다.

    잠금 순서는 validate·활성화와 같이 run이 먼저다. 그래서 같은 발행을 두 실행이 반영해도 run 행에서 줄을 서고,
    뒤 실행은 앞 실행이 옮긴 체크포인트를 읽어 다음 자리부터 쓴다. 위치를 실행이 기억하지 않고 DB에서 읽는 이유가
    이것이다 — 기억한 위치로 쓰면 두 실행 중 하나가 "체크포인트가 움직였다"로 발행을 실패시킨다.
    """
    cursor.execute(
        "select status from ingest.run where run_id = %s for no key update",
        (run_id,),
    )
    run = cursor.fetchone()
    cursor.execute(
        """
        select run_id, status, projected_member_count
          from ingest.publication where publication_id = %s for no key update
        """,
        (publication_id,),
    )
    publication = cursor.fetchone()
    if run is None or publication is None or publication[0] != run_id:
        raise ProjectionContractError("projecting publication does not exist")
    statuses = (str(run[0]), str(publication[1]))
    if statuses == ("published", "published"):
        return None
    if statuses != ("validated", "projecting"):
        raise ProjectionContractError("publication is not projecting")
    return int(publication[2])


def lock_batch_members(
    cursor: psycopg.Cursor[Any], *, publication_id: UUID, batch_ids: tuple[int, ...]
) -> None:
    """묶음 하나의 구성원 행만 잠근다. 발행 전체를 잠그던 한 거래와 달리 묶음 거래는 자기 몫만 쥔다."""
    cursor.execute(
        """
        select n.normalized_record_id
          from ingest.publication_record pr
          join ingest.normalized_record n using (normalized_record_id)
          join ingest.raw_observation o using (observation_id)
         where pr.publication_id = %s and pr.normalized_record_id = any(%s)
         order by n.normalized_record_id
         for no key update of pr, n, o
        """,
        (publication_id, list(batch_ids)),
    )
    locked = tuple(int(row[0]) for row in cursor.fetchall())
    if locked != tuple(sorted(batch_ids)):
        raise ProjectionContractError(
            "publication member lineage differs from frozen manifest"
        )


def advance_checkpoint(
    cursor: psycopg.Cursor[Any],
    *,
    publication_id: UUID,
    first_position: int,
    next_position: int,
) -> None:
    """묶음 쓰기와 같은 거래에서 체크포인트를 옮긴다. 그래서 커밋된 core 행과 체크포인트는 어긋날 수 없다."""
    cursor.execute(
        """
        update ingest.publication
           set projected_member_count = %s,
               projection_progressed_at = clock_timestamp()
         where publication_id = %s and status = 'projecting'
           and projected_member_count = %s
        """,
        (next_position, publication_id, first_position),
    )
    if cursor.rowcount != 1:
        raise ProjectionContractError(
            "publication projection checkpoint was not serialized"
        )


def count_members_without_revision(
    cursor: psycopg.Cursor[Any], *, publication_id: UUID
) -> int:
    """활성화 전 관계 집합 확인이다. 체크포인트가 끝까지 갔는데 revision이 없는 구성원이 있으면 진행 원장이 거짓이다."""
    cursor.execute(
        """
        select count(*)
          from ingest.publication_record pr
         where pr.publication_id = %s
           and not exists (
                 select 1 from core.auction_revision ar
                  where ar.normalized_record_id = pr.normalized_record_id
               )
        """,
        (publication_id,),
    )
    row = cursor.fetchone()
    if row is None:
        raise ProjectionContractError("publication relation check returned no row")
    return int(row[0])
