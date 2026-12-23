"""모듈 책임: 추첨 후보 표가 생기기 전에 공개한 개정본의 후보를 정규화 기록에서 `core.reserve_price_draw`로 옮긴다.

운영자가 한 번 돌리는 이행이다(ADR 0134 결정 2). 마이그레이션은 대기 중인 파일을 한 트랜잭션으로 적용하므로 약 189만
개정본을 거기서 옮기면 문장 제한과 잠금 시간을 넘는다. 그래서 개정본 id 범위마다 커밋한다. 이미 있는 줄은 건드리지
않으므로 끊겨도 다시 부르면 남은 것부터 채우고, 다 옮긴 뒤 부르면 아무것도 바꾸지 않는다. 옮기기가 끝나고 재검증이
줄 없음을 충돌로 보도록 조일 때 이 모듈도 함께 지운다.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from eatbid.core.postgres_code_values import resolve_code_value
from eatbid.core.repository import ProjectionTransactionScopeError
from eatbid.source.eat.code_schemes import RESERVE_PRICE_SELECTION_FLAG
from eatbid.transaction_scope import require_idle

# 묶음 하나가 훑을 개정본 id 수다. 후보는 공고마다 늘 15개라 업체명 이행과 달리 묶음 크기가 출렁이지 않아 고정한다.
DEFAULT_BATCH_REVISIONS = 5_000

_REVISION_RANGE_SQL = "select min(auction_revision_id), max(auction_revision_id) from core.auction_revision"

# 옮길 묶음에 나온 뽑힘 표시다. 투영은 처음 보는 코드도 코드값으로 남기므로 옮기기도 같은 함수로 먼저 앉힌다. Y와 N만
# 아는 것으로 두면 셋째 값이 나온 묶음에서 옮기기만 멈춘다. 본문은 이 조회가 이미 읽어 두어 아래 복사가 다시 읽지 않는다.
_SELECTION_CODES_SQL = """
select distinct candidate.value #>> '{chosen,code}'
  from core.auction_revision revision
  join ingest.normalized_record record using (normalized_record_id)
  cross join lateral jsonb_array_elements(record.normalized_payload #> '{reservePriceDraw,candidates}') candidate
 where revision.auction_revision_id between %(first)s and %(last)s
   and not exists (
     select 1 from core.reserve_price_draw draw
      where draw.auction_revision_id = revision.auction_revision_id
   )
"""

# 투영(`postgres_reserve_price_writer.py`)과 같은 줄을 만든다. 원문을 다시 해석하지 않고 봉인된 정규화 본문만 읽는다.
# 본문 전체를 계약으로 다시 읽지 않는 이유는 속도다 — 후보 배열만 꺼내면 명단 수십 줄을 파이썬 객체로 만들지 않는다.
# 두 길이 같은 줄을 낸다는 것은 통합 시험이 지킨다. id 순서로 넣는 이유는 같은 개정본을 다시 투영하는 재처리와 겹칠 때
# 서로 엇갈려 기다리는 일을 줄이기 위해서다.
_COPY_SQL = """
with selection as materialized (
  select value.code, value.code_value_id
    from core.code_value value
    join core.code_scheme scheme using (code_scheme_id)
   where scheme.namespace = %(namespace)s
), pending as materialized (
  select revision.auction_revision_id, revision.auction_attempt_id, revision.observation_id,
         record.normalized_payload #> '{reservePriceDraw,candidates}' as candidates
    from core.auction_revision revision
    join ingest.normalized_record record using (normalized_record_id)
   where revision.auction_revision_id between %(first)s and %(last)s
     and not exists (
       select 1 from core.reserve_price_draw draw
        where draw.auction_revision_id = revision.auction_revision_id
     )
)
insert into core.reserve_price_draw (
  auction_revision_id, auction_attempt_id, candidate_sequences, candidate_ratios,
  candidate_amounts, currency, selection_code_value_ids, observation_id
)
select pending.auction_revision_id, pending.auction_attempt_id, draw.sequences, draw.ratios,
       draw.amounts, draw.currency, draw.selections, pending.observation_id
  from pending
  cross join lateral (
    select array_agg(candidate.value ->> 'sequence' order by candidate.ordinal) as sequences,
           array_agg((candidate.value #>> '{ratio,value}')::numeric order by candidate.ordinal) as ratios,
           array_agg((candidate.value #>> '{amount,amount}')::numeric order by candidate.ordinal) as amounts,
           min(candidate.value #>> '{amount,currency}') as currency,
           array_agg(selection.code_value_id order by candidate.ordinal) as selections
      from jsonb_array_elements(pending.candidates) with ordinality as candidate(value, ordinal)
      left join selection on selection.code = candidate.value #>> '{chosen,code}'
  ) draw
 where jsonb_array_length(pending.candidates) > 0
 order by pending.auction_revision_id
on conflict (auction_revision_id) do nothing
"""

# 끝난 뒤에도 줄이 없는 개정본이다. 정규화 기록에 추첨 후보가 없는 공고라 0이 아니어도 실패가 아니다.
_WITHOUT_DRAW_SQL = """
select count(*) from core.auction_revision revision
 where not exists (
   select 1 from core.reserve_price_draw draw
    where draw.auction_revision_id = revision.auction_revision_id
 )
"""


@dataclass(frozen=True, slots=True)
class ReservePriceBackfillProgress:
    """묶음 하나를 커밋한 직후의 누계다. 오래 걸리는 일이라 끝까지 아무 말이 없으면 멈춘 것과 구별되지 않는다."""

    last_revision_id: int
    max_revision_id: int
    batches: int
    draws_inserted: int


@dataclass(frozen=True, slots=True)
class ReservePriceBackfillReport:
    batches: int
    draws_inserted: int
    revisions_without_draw: int

    def to_document(self) -> dict[str, object]:
        return {
            "batches": self.batches,
            "draws_inserted": self.draws_inserted,
            "revisions_without_draw": self.revisions_without_draw,
        }


def backfill_reserve_price_draws(
    connection: Any,
    *,
    batch_revisions: int = DEFAULT_BATCH_REVISIONS,
    on_progress: Callable[[ReservePriceBackfillProgress], None] | None = None,
) -> ReservePriceBackfillReport:
    """시작할 때 있던 개정본을 id 순서로 훑어 후보를 옮긴다. 묶음마다 커밋한다.

    시작한 뒤 생긴 개정본은 보지 않는다. 그 줄은 투영이 같은 트랜잭션에서 직접 넣는다. 같은 개정본을 재처리하는 투영과
    겹치면 먼저 넣은 쪽의 커밋을 기다렸다가 그 줄을 그대로 둔다. 순서가 엇갈려 교착이 나면 이 묶음만 되돌아가고 명령은
    다시 할 수 있는 실패(exit 69)로 끝난다.
    """
    if batch_revisions < 1:
        raise ValueError("batch_revisions must be positive")
    # 남의 트랜잭션 위에서 시작하면 아래 묶음 블록이 savepoint가 되어 "묶음마다 커밋"이 거짓이 된다(ADR 0059).
    require_idle(
        connection,
        message="reserve price backfill requires an idle repository connection",
        error_type=ProjectionTransactionScopeError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute(_REVISION_RANGE_SQL)
        first_id, max_id = cursor.fetchone()

    batches = 0
    draws_inserted = 0
    position = first_id
    while position is not None and position <= max_id:
        last_id = min(position + batch_revisions - 1, max_id)
        # 묶음 하나가 한 단위다. 블록을 나가며 커밋하므로 뒤 묶음에서 죽어도 여기까지는 남는다.
        with connection.transaction(), connection.cursor() as cursor:
            revisions = {"first": position, "last": last_id}
            cursor.execute(_SELECTION_CODES_SQL, revisions)
            for (code,) in cursor.fetchall():
                resolve_code_value(
                    cursor,
                    namespace=RESERVE_PRICE_SELECTION_FLAG.namespace,
                    code=code,
                    allow_insert=True,
                )
            cursor.execute(
                _COPY_SQL,
                {**revisions, "namespace": RESERVE_PRICE_SELECTION_FLAG.namespace},
            )
            draws_inserted += int(cursor.rowcount)
        batches += 1
        position = last_id + 1
        if on_progress is not None:
            on_progress(
                ReservePriceBackfillProgress(
                    last_revision_id=last_id,
                    max_revision_id=max_id,
                    batches=batches,
                    draws_inserted=draws_inserted,
                )
            )

    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute(_WITHOUT_DRAW_SQL)
        (without_draw,) = cursor.fetchone()
    return ReservePriceBackfillReport(
        batches=batches,
        draws_inserted=draws_inserted,
        revisions_without_draw=int(without_draw),
    )
