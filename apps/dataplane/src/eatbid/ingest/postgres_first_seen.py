"""모듈 책임: 목록을 다 읽은 회차가 처음 본 공고를 `ingest.attempt_first_seen`에 한 번만 적는다.

왜 따로인가: 관측 저장소는 요청·응답 사실을, 이 저장소는 "언제 처음 봤나"라는 측정 사실을 적는다(ADR 0115 결정 2).
둘의 수명도 다르다 — 이 표는 지연 view와 기대 평가기가 읽고, 수집 판정(봉인·재호출)은 읽지 않는다.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
from typing import Any, get_args
from uuid import UUID

import psycopg

from eatbid.ingest.models import FirstSeenSighting
from eatbid.ingest.postgres_run_planning import require_aware
from eatbid.pipeline.collection_window import ScheduledMode

# 처음 본 시각을 적는 모드다. 실시간 줄(정시 수집·개찰 결과·재대조, 앞으로 감시 줄)만 적는다. 백필은 지난 창을 몇 해
# 뒤에 읽으므로 그것이 "처음 봄"이 되면 지연이 몇 해로 잡힌다. 감시 줄이 `ScheduledMode`에 들면 저절로 여기 든다.
FIRST_SEEN_MODES: frozenset[str] = frozenset(get_args(ScheduledMode))


# 직전 회차는 "같은 실시간 모드로 목록을 다 읽고 닫힌 회차" 가운데 이 회차보다 먼저 시작한 마지막 것이다. 상세 run은
# 같은 mode를 갖지만 목록 요청 단위가 없어 빠진다. 창 끝은 그 회차 목록 요청의 `P_BID_END_DT`(서울 날짜)다.
#
# `prior_in_window`가 참이면 그 회차의 목록이 이 공고를 줄 수 있었는데 주지 않았다 — 그 사이 게시됐다는 뜻이다.
# 거짓이면 그때는 입찰 시작 전이라 원천이 줄 수 없었다(`outside-window`). 입찰 시작을 모르면 판정하지 않는다.
_INSERT_SQL = """
with prior_run as (
  select run.run_id
    from ingest.run as run
   where run.mode = any(%(modes)s)
     and run.status in ('validated', 'published')
     and run.started_at < %(started_at)s
     and run.run_id <> %(run_id)s
     and exists (
       select 1 from ingest.request_unit as unit
        where unit.run_id = run.run_id and unit.endpoint = 'bid-list'
     )
   order by run.started_at desc
   limit 1
),
prior as (
  select prior_run.run_id,
         max(to_date(unit.request_params ->> 'P_BID_END_DT', 'YYYYMMDD')) as window_end
    from prior_run
    join ingest.request_unit as unit
      on unit.run_id = prior_run.run_id and unit.endpoint = 'bid-list'
   group by prior_run.run_id
),
sighting as (
  select *
    from unnest(
      %(external_bid_ids)s::text[],
      %(observation_ids)s::bigint[],
      %(fetched_at)s::timestamptz[],
      %(bid_opened_at)s::timestamptz[]
    ) as s(external_bid_id, observation_id, fetched_at, bid_opened_at)
)
insert into ingest.attempt_first_seen (
  source_system, external_bid_id, first_run_id, first_observation_id,
  first_listed_at, bid_opened_at, prior_run_id, prior_in_window
)
select %(source_system)s,
       sighting.external_bid_id,
       %(run_id)s,
       sighting.observation_id,
       sighting.fetched_at,
       sighting.bid_opened_at,
       prior.run_id,
       case
         when prior.run_id is null or sighting.bid_opened_at is null then null
         else (sighting.bid_opened_at at time zone 'Asia/Seoul')::date <= prior.window_end
       end
  from sighting
  left join prior on true
on conflict (source_system, external_bid_id) do nothing
"""


class PsycopgFirstSeenRecorder:
    def __init__(self, connection: psycopg.Connection[Any]) -> None:
        self._connection = connection

    def record(
        self,
        *,
        source_system: str,
        run_id: UUID,
        mode: str,
        started_at: datetime,
        sightings: Sequence[FirstSeenSighting],
    ) -> int:
        """처음 본 공고만 적고 적은 수를 돌려준다. 이미 본 공고는 건드리지 않는다(첫 관측은 바뀌지 않는다).

        한 거래다. 목록 8천 행도 한 문장이라 짧다. 실시간 모드가 아니면 아무것도 하지 않는다.
        """
        require_aware(started_at, "started_at")
        if mode not in FIRST_SEEN_MODES or not sightings:
            return 0
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                _INSERT_SQL,
                {
                    "modes": sorted(FIRST_SEEN_MODES),
                    "started_at": started_at,
                    "run_id": run_id,
                    "source_system": source_system,
                    "external_bid_ids": [item.external_bid_id for item in sightings],
                    "observation_ids": [item.observation_id for item in sightings],
                    "fetched_at": [item.fetched_at for item in sightings],
                    "bid_opened_at": [item.bid_opened_at for item in sightings],
                },
            )
            return cursor.rowcount
