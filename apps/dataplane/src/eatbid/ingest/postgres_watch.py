"""모듈 책임: 감시 줄(ADR 0115 결정 3)의 DB 상태 — `new` 판정, 공고 단위 실패 수, 회차 기록, 멈춤·물러서기 스위치 — 를 읽고 쓴다."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Literal, LiteralString
from uuid import UUID

import psycopg

from eatbid.ingest.postgres_run_planning import require_aware

__all__ = [
    "MAX_PAUSE",
    "WATCH_GIVE_UP_CALLS",
    "WATCH_LINE",
    "PsycopgWatchRepository",
    "WatchControlState",
    "WatchTick",
    "WatchTickOutcome",
]

WATCH_LINE = "watch"

# 감시 줄이 공고 하나를 놓기 전까지 부르는 회차 수다. 그 뒤는 정시 수집·재대조 몫이다(ADR 0115 결정 3 ③).
WATCH_GIVE_UP_CALLS = 3

# 잠깐 멈춤의 상한이다. 표의 check(`watch_control_pause_bounded`)와 같은 값이다 — 잊어도 저절로 풀린다.
MAX_PAUSE = timedelta(hours=2)

WatchTickOutcome = Literal["no-new", "published", "held", "paused", "failed"]


@dataclass(frozen=True, slots=True)
class WatchTick:
    """감시 회차 하나가 끝난 모양이다. 목록을 부른 회차만 run id가 있다."""

    workflow_uid: UUID
    started_at: datetime
    ended_at: datetime
    outcome: WatchTickOutcome
    new_count: int
    source_calls: int
    discovery_run_id: UUID | None = None
    detail_run_id: UUID | None = None
    failure_category: str | None = None

    def __post_init__(self) -> None:
        require_aware(self.started_at, "started_at")
        require_aware(self.ended_at, "ended_at")
        if self.ended_at < self.started_at:
            raise ValueError("ended_at must not precede started_at")
        if self.new_count < 0 or self.source_calls < 0:
            raise ValueError("counts must be nonnegative")


@dataclass(frozen=True, slots=True)
class WatchControlState:
    """감시 줄 스위치의 지금 값이다. 줄이 아직 없으면 멈춤도 물러서기도 없는 것이다."""

    paused_until: datetime | None
    backoff_since: datetime | None
    acknowledged_at: datetime | None

    def paused_at(self, now: datetime) -> bool:
        return self.paused_until is not None and now < self.paused_until

    def backing_off(self) -> bool:
        """공용 보류가 한 번 열린 뒤 사람이 아직 확인하지 않았다 — 감시 줄은 10분 주기로 물러선다."""
        if self.backoff_since is None:
            return False
        return self.acknowledged_at is None or self.acknowledged_at < self.backoff_since


# ① 그 키의 개정본이 발행된 publication에 하나라도 있다. core 회차의 원천 키 unique와 #634의
# `publication_record_normalized_record_idx`로 키마다 색인 조회다.
# ② 그 키의 관측이 발행된 publication의 제외 원장에 있다. 제외 원장은 작아 관측 PK로 잇는다.
# ③ 감시 회차가 공고 단위로 세 번 실패했다.
_SETTLED_KEYS_SQL = """
with candidate(external_bid_id) as (
  select unnest(%(keys)s::text[])
)
select candidate.external_bid_id
  from candidate
 where exists (
         select 1
           from core.auction_attempt as attempt
           join core.auction_revision as revision
             on revision.auction_attempt_id = attempt.auction_attempt_id
           join ingest.publication_record as member
             on member.normalized_record_id = revision.normalized_record_id
           join ingest.publication as publication
             on publication.publication_id = member.publication_id
          where attempt.source_system = %(source_system)s
            and attempt.external_bid_id = candidate.external_bid_id
            and publication.status = 'published'
       )
    or exists (
         select 1
           from ingest.publication_exclusion as exclusion
           join ingest.publication as publication
             on publication.publication_id = exclusion.publication_id
           join ingest.raw_observation as observation
             on observation.observation_id = exclusion.observation_id
          where publication.status = 'published'
            and observation.source = %(source_system)s
            and observation.request_params ->> 'ELCTRN_BID_ID' = candidate.external_bid_id
       )
    or exists (
         select 1
           from ingest.attempt_watch_call as call
          where call.source_system = %(source_system)s
            and call.external_bid_id = candidate.external_bid_id
            and call.failed_count >= %(give_up)s
       )
"""

# 감시 상세 run에서 격리된 관측이다. 원천 키는 계획된 요청 인자에서 읽는다 — 404 본문에는 키가 없다.
_QUARANTINED_IN_RUN_SQL = """
select unit.request_params ->> 'ELCTRN_BID_ID', attempt.observation_id, attempt.quarantine_reason
  from ingest.normalization_attempt as attempt
  join ingest.raw_observation as observation on observation.observation_id = attempt.observation_id
  join ingest.request_unit as unit
    on unit.request_unit_id = observation.request_unit_id and unit.run_id = observation.run_id
 where attempt.run_id = %(run_id)s
   and attempt.status = 'quarantined'
   and observation.endpoint = 'bid-detail'
 order by attempt.observation_id
"""

# 같은 run을 두 번 세지 않는다(감시 회차 끝 처리와 다음 회차 정리가 같은 run을 볼 수 있다).
_COUNT_CALL_SQL = """
insert into ingest.attempt_watch_call (
  source_system, external_bid_id, failed_count, last_run_id, last_observation_id, last_reason_code, updated_at
) values (%(source_system)s, %(key)s, 1, %(run_id)s, %(observation_id)s, %(reason_code)s, %(now)s)
on conflict (source_system, external_bid_id) do update
   set failed_count = ingest.attempt_watch_call.failed_count + 1,
       last_run_id = excluded.last_run_id,
       last_observation_id = excluded.last_observation_id,
       last_reason_code = excluded.last_reason_code,
       updated_at = excluded.updated_at
 where ingest.attempt_watch_call.last_run_id <> excluded.last_run_id
"""

_RECORD_TICK_SQL = """
insert into ingest.watch_tick (
  workflow_uid, line, started_at, ended_at, outcome, discovery_run_id, detail_run_id,
  new_count, source_calls, failure_category
) values (
  %(workflow_uid)s, %(line)s, %(started_at)s, %(ended_at)s, %(outcome)s, %(discovery_run_id)s,
  %(detail_run_id)s, %(new_count)s, %(source_calls)s, %(failure_category)s
)
on conflict (workflow_uid) do nothing
"""


class PsycopgWatchRepository:
    def __init__(self, connection: psycopg.Connection[Any]) -> None:
        self._connection = connection

    def select_new(self, *, source_system: str, external_bid_ids: Sequence[str]) -> tuple[str, ...]:
        """목록 키 가운데 감시 줄이 상세를 부를 `new`만 목록 순서대로 돌려준다(ADR 0115 결정 3).

        발행을 기준으로 삼는다 — release 봉인은 발행 판정보다 먼저라, 봉인 기준이면 발행이 거부된 회차의 새 공고가
        다시는 `new`가 되지 않는다.
        """
        keys = list(dict.fromkeys(external_bid_ids))
        if not keys:
            return ()
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                _SETTLED_KEYS_SQL,
                {"keys": keys, "source_system": source_system, "give_up": WATCH_GIVE_UP_CALLS},
            )
            settled = {str(row[0]) for row in cursor.fetchall()}
        return tuple(key for key in keys if key not in settled)

    def count_record_failures(
        self,
        *,
        source_system: str,
        run_id: UUID,
        now: datetime,
        reason_code: Callable[[str], str | None],
    ) -> int:
        """감시 상세 run에서 공고 단위 원인(레코드 범위 격리, 404 포함)이 붙은 키의 실패 수를 하나씩 올린다.

        발행 검증이 실패한 run도 센다 — 그러지 않으면 404 둘이 발행을 막은 공고가 영원히 `new`로 남는다. 시스템 범주로
        실패한 run은 부르는 쪽이 세지 않는다. 격리 시도가 있다는 것이 곧 raw가 저장됐다는 뜻이다(시도는 관측을 가리킨다).
        사유 분류는 `exclusion_scope`의 표 하나가 소유하므로 함수로 받는다.
        """
        require_aware(now, "now")
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(_QUARANTINED_IN_RUN_SQL, {"run_id": run_id})
            rows = cursor.fetchall()
            counted = 0
            seen: set[str] = set()
            for key, observation_id, reason in rows:
                code = reason_code(str(reason or ""))
                if not key or code is None or key in seen:
                    continue
                seen.add(str(key))
                cursor.execute(
                    _COUNT_CALL_SQL,
                    {
                        "source_system": source_system,
                        "key": str(key),
                        "run_id": run_id,
                        "observation_id": int(observation_id),
                        "reason_code": code,
                        "now": now,
                    },
                )
                counted += cursor.rowcount
        return counted

    def record_tick(self, tick: WatchTick) -> bool:
        """회차 한 줄을 남긴다. 같은 Workflow uid는 한 번만 — 끝 처리가 다시 돌아도 줄이 늘지 않는다."""
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                _RECORD_TICK_SQL,
                {
                    "workflow_uid": tick.workflow_uid,
                    "line": WATCH_LINE,
                    "started_at": tick.started_at,
                    "ended_at": tick.ended_at,
                    "outcome": tick.outcome,
                    "discovery_run_id": tick.discovery_run_id,
                    "detail_run_id": tick.detail_run_id,
                    "new_count": tick.new_count,
                    "source_calls": tick.source_calls,
                    "failure_category": tick.failure_category,
                },
            )
            return cursor.rowcount == 1

    def read_control(self) -> WatchControlState:
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                "select paused_until, backoff_since, acknowledged_at from ingest.watch_control where line = %s",
                (WATCH_LINE,),
            )
            row = cursor.fetchone()
        if row is None:
            return WatchControlState(paused_until=None, backoff_since=None, acknowledged_at=None)
        return WatchControlState(paused_until=row[0], backoff_since=row[1], acknowledged_at=row[2])

    def pause(self, *, now: datetime, duration: timedelta, paused_by: str, reason: str) -> datetime:
        """감시 줄을 잠깐 멈춘다. 2시간을 넘는 기간은 받지 않는다 — 잊어도 저절로 풀려야 한다."""
        require_aware(now, "now")
        if duration <= timedelta(0) or duration > MAX_PAUSE:
            raise ValueError("pause duration must be positive and at most 2 hours")
        if not paused_by.strip() or not reason.strip():
            raise ValueError("who paused and why are required")
        until = now + duration
        self._upsert(
            """
            insert into ingest.watch_control (line, paused_at, paused_until, paused_by, pause_reason, updated_at)
            values (%(line)s, %(now)s, %(until)s, %(by)s, %(reason)s, %(now)s)
            on conflict (line) do update
               set paused_at = excluded.paused_at, paused_until = excluded.paused_until,
                   paused_by = excluded.paused_by, pause_reason = excluded.pause_reason,
                   updated_at = excluded.updated_at
            """,
            {"line": WATCH_LINE, "now": now, "until": until, "by": paused_by, "reason": reason},
        )
        return until

    def resume(self, *, now: datetime) -> None:
        """멈춤을 지금 푼다. 2시간을 기다리지 않고 되돌리는 길이다."""
        require_aware(now, "now")
        self._upsert(
            """
            insert into ingest.watch_control (line, updated_at) values (%(line)s, %(now)s)
            on conflict (line) do update
               set paused_at = null, paused_until = null, paused_by = null, pause_reason = null,
                   updated_at = excluded.updated_at
            """,
            {"line": WATCH_LINE, "now": now},
        )

    def open_backoff(self, *, now: datetime) -> None:
        """공용 보류가 열렸다. 사람이 확인하기 전까지 감시 줄은 물러선다(ADR 0115 결정 3)."""
        require_aware(now, "now")
        self._upsert(
            """
            insert into ingest.watch_control (line, backoff_since, updated_at) values (%(line)s, %(now)s, %(now)s)
            on conflict (line) do update
               set backoff_since = excluded.backoff_since, updated_at = excluded.updated_at
            """,
            {"line": WATCH_LINE, "now": now},
        )

    def acknowledge(self, *, now: datetime, acknowledged_by: str) -> None:
        """사람이 보류 원인을 확인했다 — 감시 줄을 2분 주기로 돌려보낸다. `watch-pause --ack`만 부른다."""
        require_aware(now, "now")
        if not acknowledged_by.strip():
            raise ValueError("who acknowledged is required")
        self._upsert(
            """
            insert into ingest.watch_control (line, acknowledged_at, acknowledged_by, updated_at)
            values (%(line)s, %(now)s, %(by)s, %(now)s)
            on conflict (line) do update
               set acknowledged_at = excluded.acknowledged_at, acknowledged_by = excluded.acknowledged_by,
                   updated_at = excluded.updated_at
            """,
            {"line": WATCH_LINE, "now": now, "by": acknowledged_by},
        )

    def _upsert(self, sql: LiteralString, parameters: dict[str, object]) -> None:
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(sql, parameters)
