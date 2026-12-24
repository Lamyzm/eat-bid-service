"""모듈 책임: 추첨 후보 표가 생기기 전에 공개한 공고의 후보를 정규화 기록에서 `core.reserve_price_draw`로 옮긴다.

운영자가 돌리는 일회성 이행이다(ADR 0134 결정 2). 공고마다 가장 새 개정본 하나만 옮긴다. 화면은 그 개정본의 추첨만 읽고,
같은 공고를 다시 수집할 때마다 개정본이 쌓여 모두 옮기면 같은 추첨을 되풀이해 저장하기 때문이다. 마이그레이션은 대기 중인
파일을 한 트랜잭션으로 적용하므로 이만한 양을 거기서 옮기면 문장 제한과 잠금 시간을 넘는다. 그래서 공고 id 범위마다
커밋한다. 이미 있는 줄은 건드리지 않으므로 끊겨도 다시 부르면 남은 것부터 채운다. 다 옮기고 나면 이 모듈을 지운다.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time
from typing import Any, Literal
from zoneinfo import ZoneInfo

from eatbid.core.postgres_code_values import resolve_code_value
from eatbid.core.repository import ProjectionTransactionScopeError

# 최신 개정본 규칙은 한 곳에만 둔다(ADR 0065). 화면이 읽는 `mart.org_round_summary`가 이 조각으로 고르므로 옮기기가 다른
# 규칙을 쓰면 화면이 묻는 개정본에 줄이 없게 된다. `core`가 `mart`를 부르는 곳은 여기뿐이고, 다 옮기면 이 모듈과 함께
# 없어지므로 규칙 파일을 옮기지 않는다.
from eatbid.mart.latest_revision import latest_revision_order
from eatbid.source.eat.code_schemes import RESERVE_PRICE_SELECTION_FLAG
from eatbid.transaction_scope import require_idle

# `count`는 옮길 양만 세고 아무것도 쓰지 않는다. `copy`가 실제로 옮긴다.
ReservePriceBackfillMode = Literal["count", "copy"]
BACKFILL_MODES: tuple[ReservePriceBackfillMode, ...] = ("count", "copy")

# 묶음 하나가 훑을 공고 id 수다. 후보는 공고마다 늘 15개라 업체명 이행과 달리 묶음 크기가 출렁이지 않아 고정한다.
DEFAULT_BATCH_AUCTIONS = 5_000

# 한 줄이 표와 색인에서 차지하는 크기다. 이 명령으로 합성 7만 5천 줄을 옮겨 쟀다(ADR 0134 결정 2). 디스크 여유를 보는
# 어림에만 쓴다.
ESTIMATED_BYTES_PER_DRAW = 860

# 개찰일을 따지지 않고 모든 공고를 다룬다는 인자다. 비워 둔 것과 구분한다 — 날짜를 빠뜨린 제출이 열 배 넘는 양을 옮기면
# 안 된다.
ALL_AUCTIONS = "all"

_KST = ZoneInfo("Asia/Seoul")

_AUCTION_RANGE_SQL = (
    "select min(auction_attempt_id), max(auction_attempt_id) from core.auction_attempt"
)

# 묶음에서 옮길 공고와 그 후보다. 개찰일 조건은 공고의 가장 새 개정본에 건다. 옛 개정본의 개찰일로 고르면 개찰이 미뤄진
# 공고가 두 기간에 걸친다.
_PENDING_CTE = f"""
latest as materialized (
  select distinct on (revision.auction_attempt_id)
         revision.auction_attempt_id, revision.auction_revision_id, revision.observation_id,
         revision.normalized_record_id, revision.opened_at
    from core.auction_revision revision
   where revision.auction_attempt_id between %(first)s and %(last)s
   order by revision.auction_attempt_id, {latest_revision_order("revision")}
), pending as materialized (
  select latest.auction_revision_id, latest.auction_attempt_id, latest.observation_id,
         record.normalized_payload #> '{{reservePriceDraw,candidates}}' as candidates
    from latest
    join ingest.normalized_record record using (normalized_record_id)
   where (%(opened_from)s::timestamptz is null or latest.opened_at >= %(opened_from)s::timestamptz)
     and not exists (
       select 1 from core.reserve_price_draw draw
        where draw.auction_revision_id = latest.auction_revision_id
     )
)
"""

# 후보가 없는 공고는 정규화 기록에 추첨 블록이 없다. 줄을 만들지 않으며 실패도 아니다.
_COUNT_SQL = f"""
with {_PENDING_CTE}
select count(*) filter (where jsonb_array_length(candidates) > 0),
       count(*) filter (where coalesce(jsonb_array_length(candidates), 0) = 0)
  from pending
"""

# 옮길 묶음에 나온 뽑힘 표시다. 투영은 처음 보는 코드도 코드값으로 남기므로 옮기기도 같은 함수로 먼저 앉힌다. Y와 N만
# 아는 것으로 두면 셋째 값이 나온 묶음에서 옮기기만 멈춘다. 본문은 이 조회가 이미 읽어 두어 아래 복사가 다시 읽지 않는다.
_SELECTION_CODES_SQL = f"""
with {_PENDING_CTE}
select distinct candidate.value #>> '{{chosen,code}}'
  from pending
  cross join lateral jsonb_array_elements(pending.candidates) candidate
"""

# 투영(`postgres_reserve_price_writer.py`)과 같은 줄을 만든다. 원문을 다시 해석하지 않고 봉인된 정규화 본문만 읽는다.
# 본문 전체를 계약으로 다시 읽지 않는 이유는 속도다 — 후보 배열만 꺼내면 명단 수십 줄을 파이썬 객체로 만들지 않는다.
# 두 길이 같은 줄을 낸다는 것은 통합 시험이 지킨다. id 순서로 넣는 이유는 같은 개정본을 다시 투영하는 재처리와 겹칠 때
# 서로 엇갈려 기다리는 일을 줄이기 위해서다.
_COPY_SQL = f"""
with selection as materialized (
  select value.code, value.code_value_id
    from core.code_value value
    join core.code_scheme scheme using (code_scheme_id)
   where scheme.namespace = %(namespace)s
), {_PENDING_CTE}, inserted as (
  insert into core.reserve_price_draw (
    auction_revision_id, auction_attempt_id, candidate_sequences, candidate_ratios,
    candidate_amounts, currency, selection_code_value_ids, observation_id
  )
  select pending.auction_revision_id, pending.auction_attempt_id, draw.sequences, draw.ratios,
         draw.amounts, draw.currency, draw.selections, pending.observation_id
    from pending
    cross join lateral (
      select array_agg(candidate.value ->> 'sequence' order by candidate.ordinal) as sequences,
             array_agg((candidate.value #>> '{{ratio,value}}')::numeric order by candidate.ordinal) as ratios,
             array_agg((candidate.value #>> '{{amount,amount}}')::numeric order by candidate.ordinal) as amounts,
             min(candidate.value #>> '{{amount,currency}}') as currency,
             array_agg(selection.code_value_id order by candidate.ordinal) as selections
        from jsonb_array_elements(pending.candidates) with ordinality as candidate(value, ordinal)
        left join selection on selection.code = candidate.value #>> '{{chosen,code}}'
    ) draw
   where jsonb_array_length(pending.candidates) > 0
   order by pending.auction_revision_id
  on conflict (auction_revision_id) do nothing
  returning 1
)
select (select count(*) from inserted),
       count(*) filter (where coalesce(jsonb_array_length(candidates), 0) = 0)
  from pending
"""


@dataclass(frozen=True, slots=True)
class ReservePriceBackfillProgress:
    """묶음 하나를 끝낸 직후의 누계다. 오래 걸리는 일이라 끝까지 아무 말이 없으면 멈춘 것과 구별되지 않는다."""

    last_auction_id: int
    max_auction_id: int
    draws: int


@dataclass(frozen=True, slots=True)
class ReservePriceBackfillReport:
    """두 모드가 같은 칸으로 답한다. `draws`는 `copy`면 넣은 줄이고 `count`면 넣게 될 줄이다."""

    mode: ReservePriceBackfillMode
    opened_from: date | None
    draws: int
    auctions_without_candidates: int

    def to_document(self) -> dict[str, object]:
        return {
            "mode": self.mode,
            # 센 범위와 옮긴 범위가 같은지 결과만 보고 확인할 수 있어야 한다.
            "opened_from": opened_from_label(self.opened_from),
            "draws": self.draws,
            "auctions_without_candidates": self.auctions_without_candidates,
            "estimated_bytes": self.draws * ESTIMATED_BYTES_PER_DRAW,
        }


def opened_from_label(opened_from: date | None) -> str:
    """제출 인자와 같은 글이다. 로그와 결과를 보고 그대로 다시 적을 수 있다."""
    return ALL_AUCTIONS if opened_from is None else opened_from.isoformat()


def backfill_reserve_price_draws(
    connection: Any,
    *,
    mode: ReservePriceBackfillMode,
    opened_from: date | None = None,
    batch_auctions: int = DEFAULT_BATCH_AUCTIONS,
    on_progress: Callable[[ReservePriceBackfillProgress], None] | None = None,
) -> ReservePriceBackfillReport:
    """시작할 때 있던 공고를 id 순서로 훑어 후보를 세거나 옮긴다. 묶음마다 커밋한다.

    `opened_from`을 주면 개찰 예정일(한국 시간)이 그날 이후인 공고만 본다. 최근 것부터 옮긴 뒤 날짜 없이 다시 부르면 남은
    옛 공고를 채운다. 개찰 예정 시각을 모르는 공고는 날짜 없이 부를 때만 들어간다.

    시작한 뒤 생긴 공고는 보지 않는다. 그 줄은 투영이 같은 트랜잭션에서 직접 넣는다. 같은 개정본을 재처리하는 투영과
    겹치면 먼저 넣은 쪽의 커밋을 기다렸다가 그 줄을 그대로 둔다. 순서가 엇갈려 교착이 나면 이 묶음만 취소되고 명령은
    다시 할 수 있는 실패(exit 69)로 끝난다.
    """
    if batch_auctions < 1:
        raise ValueError("batch_auctions must be positive")
    # 남의 트랜잭션 위에서 시작하면 아래 묶음 블록이 savepoint가 되어 "묶음마다 커밋"이 거짓이 된다(ADR 0059).
    require_idle(
        connection,
        message="reserve price backfill requires an idle repository connection",
        error_type=ProjectionTransactionScopeError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute(_AUCTION_RANGE_SQL)
        first_id, max_id = cursor.fetchone()

    since = None if opened_from is None else datetime.combine(opened_from, time(), _KST)
    draws = 0
    without_candidates = 0
    position = first_id
    while position is not None and position <= max_id:
        last_id = min(position + batch_auctions - 1, max_id)
        batch = {"first": position, "last": last_id, "opened_from": since}
        # 묶음 하나가 한 단위다. 블록을 나가며 커밋하므로 뒤 묶음에서 죽어도 여기까지는 남는다.
        with connection.transaction(), connection.cursor() as cursor:
            batch_draws, batch_without = (
                _count(cursor, batch) if mode == "count" else _copy(cursor, batch)
            )
        draws += batch_draws
        without_candidates += batch_without
        position = last_id + 1
        if on_progress is not None:
            on_progress(
                ReservePriceBackfillProgress(
                    last_auction_id=last_id, max_auction_id=max_id, draws=draws
                )
            )
    return ReservePriceBackfillReport(
        mode=mode,
        opened_from=opened_from,
        draws=draws,
        auctions_without_candidates=without_candidates,
    )


def _count(cursor: Any, batch: dict[str, Any]) -> tuple[int, int]:
    # 세어 보기가 실수로 쓰는 일은 DB가 막는다.
    cursor.execute("set transaction read only")
    cursor.execute(_COUNT_SQL, batch)
    draws, without_candidates = cursor.fetchone()
    return int(draws), int(without_candidates)


def _copy(cursor: Any, batch: dict[str, Any]) -> tuple[int, int]:
    cursor.execute(_SELECTION_CODES_SQL, batch)
    for (code,) in cursor.fetchall():
        resolve_code_value(
            cursor,
            namespace=RESERVE_PRICE_SELECTION_FLAG.namespace,
            code=code,
            allow_insert=True,
        )
    cursor.execute(
        _COPY_SQL, {**batch, "namespace": RESERVE_PRICE_SELECTION_FLAG.namespace}
    )
    draws, without_candidates = cursor.fetchone()
    return int(draws), int(without_candidates)
