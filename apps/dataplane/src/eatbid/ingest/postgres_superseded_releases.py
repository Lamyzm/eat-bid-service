"""모듈 책임: 끊긴 정시 수집 회차를, 같은 모드의 더 늦은 회차가 봉인된 뒤에 골라 닫는 규칙을 소유한다(ADR 0135).

운영자가 닫는 길(`fail-release`)과 나눈 이유는 판정하는 근거가 다르기 때문이다. 운영자는 이어 갈 수 있는 회차를 포기하기로 정하고
닫는다. 여기서는 더 늦은 회차가 봉인돼 이어 갈 이유가 없어진 회차만 닫는다. 닫는 거래 자체는 `fail_release_locked`를 함께 쓴다.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

import psycopg

from eatbid.failures.categories import INTERRUPTED, OPERATOR_CLOSE_CATEGORIES
from eatbid.ingest.postgres_release_sealing import fail_release_locked

# 정시 회차만 닫는다. 백필은 같은 창을 다시 부르는 다음 회차가 없어, 사람이 `argo retry`로 이어 가거나 `fail-release`로 포기한다.
# 감시 수집(`watch`)은 다음 회차가 시작할 때 스스로 닫는다(ADR 0115 결정 3).
SELF_CLOSING_MODES: tuple[str, ...] = ("poll-open", "daily-reconcile", "poll-results")

# 멈춘 지 30분이 지나야 끊긴 것으로 본다. 같은 모드의 예약은 겹쳐 돌지 않으므로(Forbid) 살아 있는 앞 회차는 사람이 따로 냈거나
# `argo retry`로 이어 가는 실행뿐이다. 그런 실행도 자물쇠를 30분 넘게 기다리면 닫힐 수 있다(ADR 0135 Consequences).
# `backfill-progress` 기대가 멎은 run을 알리는 90분보다 짧아야 스스로 닫힐 회차로 사람을 부르지 않는다.
IDLE_BEFORE_CLOSE = timedelta(minutes=30)

# `skip locked`인 이유: 누가 그 release를 잠갔다면 이어 가는 중이거나 이미 닫는 중이다. 기다리지 않고 다음 회차에 다시 본다.
_SUPERSEDED_RELEASES_SQL = """
with sealed as (
  select release.source, release.as_of, run.mode
    from ingest.source_release as release
    join ingest.source_release_run as link on link.source_release_id = release.source_release_id
    join ingest.run as run on run.run_id = link.run_id
   where release.source_release_id = %(sealed_release_id)s
     and release.status = 'sealed'
     and run.mode = any(%(modes)s)
   limit 1
)
select candidate.source_release_id,
       (
         select run.failure_category
           from ingest.source_release_run as link
           join ingest.run as run on run.run_id = link.run_id
          where link.source_release_id = candidate.source_release_id
            and run.status = 'failed'
          order by run.started_at desc, run.run_id
          limit 1
       ) as recorded_category
  from ingest.source_release as candidate
  join sealed on sealed.source = candidate.source and candidate.as_of < sealed.as_of
 where candidate.status = 'planned'
   and exists (
         select 1
           from ingest.source_release_run as link
           join ingest.run as run on run.run_id = link.run_id
          where link.source_release_id = candidate.source_release_id
            and run.mode = sealed.mode
       )
 order by candidate.as_of, candidate.source_release_id
   for no key update of candidate skip locked
"""

# 앞 질의가 후보를 잠근 뒤에 따로 읽는다. 평시에는 후보가 없어 큰 두 표(관측, 정규화 시도)를 읽을 일이 없다. `raw_observation`에는
# run으로 찾는 색인이 없으므로 release 구성원을 거쳐 읽는다.
_ACTIVE_RELEASES_SQL = """
select candidate.source_release_id
  from unnest(%(candidates)s::uuid[]) as candidate(source_release_id)
 where exists (
         select 1
           from ingest.source_release_run as link
           join ingest.run as run on run.run_id = link.run_id
          where link.source_release_id = candidate.source_release_id
            and run.started_at >= %(idle_since)s
       )
    or exists (
         select 1
           from ingest.source_release_observation as member
           join ingest.raw_observation as observation on observation.observation_id = member.observation_id
          where member.source_release_id = candidate.source_release_id
            and observation.fetched_at >= %(idle_since)s
       )
    or exists (
         select 1
           from ingest.source_release_run as link
           join ingest.normalization_attempt as attempt on attempt.run_id = link.run_id
          where link.source_release_id = candidate.source_release_id
            and attempt.attempted_at >= %(idle_since)s
       )
"""


def close_superseded_releases(
    connection: psycopg.Connection[Any], *, sealed_release_id: UUID, now: datetime
) -> tuple[UUID, ...]:
    """방금 봉인한 회차보다 앞선 같은 모드의 끊긴 회차를 닫고, 닫은 release를 돌려준다.

    run이 이미 실패로 끝났으면 그 범주(예: `SOURCE_THROTTLED`)를 release에 옮기고, run이 열린 채 남은 회차는 `INTERRUPTED`로 적는다.

    더 늦은 회차가 봉인됐으면 앞 회차를 이어 갈 이유가 없다. 재호출의 기준은 봉인된 회차뿐이라(ADR 0037 결정 2) 새 회차는 끊긴 회차보다
    오래된 기준과 견주고, 끊긴 회차가 보려던 새 공고와 신호 변경을 다시 고른다. 창 끝에서 빠지는 경우는 ADR 0135가 적는다.
    """
    if now.utcoffset() is None:
        raise ValueError("now must be timezone-aware")
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction isolation level read committed")
        cursor.execute(
            _SUPERSEDED_RELEASES_SQL,
            {
                "sealed_release_id": sealed_release_id,
                "modes": list(SELF_CLOSING_MODES),
            },
        )
        candidates = cursor.fetchall()
        if not candidates:
            return ()
        cursor.execute(
            _ACTIVE_RELEASES_SQL,
            {
                "candidates": [row[0] for row in candidates],
                "idle_since": now - IDLE_BEFORE_CLOSE,
            },
        )
        active = {row[0] for row in cursor.fetchall()}
        superseded = tuple(row for row in candidates if row[0] not in active)
        for source_release_id, recorded in superseded:
            fail_release_locked(
                cursor,
                source_release_id,
                failure_category=recorded
                if recorded in OPERATOR_CLOSE_CATEGORIES
                else INTERRUPTED,
                failed_at=now,
            )
    return tuple(row[0] for row in superseded)
