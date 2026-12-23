"""모듈 책임: 열린 공고 줄이 화면에 처음 보인 시각(`first_visible_at`)을 앞서 화면에 나온 build에서 이어 받는 규칙을 소유한다.

화면의 `N분 전 들어옴`은 수집이 처음 본 시각이 아니라 이 줄이 처음 실린 build가 활성이 된 시각이다 — 화면은 활성 build만
읽으므로 그 전에는 줄이 보이지 않는다. 수집 쪽 시각(`ingest.attempt_first_seen`)은 API 역할이 읽지 못해 mart가 싣는다.

활성화 시각을 채우기 때에 알 수 있는 까닭은 활성 전환이 `activated_at`에 계획의 `computed_at`을 그대로 적기 때문이다
(`postgres_repository.activate_build`). 활성이 된 뒤에는 trigger가 행을 바꾸지 못하므로 값은 채우기 거래 안에서 정한다.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

# 앞 활성 build에 있던 공고는 그 값을 그대로 잇는다(null이면 null — 모르는 시각을 지금으로 메우지 않는다). 거기 없는 공고는 물린
# build를 보고, 거기에도 없을 때만 이번 활성화 시각을 받는다. 앞 활성 build가 없으면 아무 줄도 받지 않는다. 첫 build의 줄을 지금
# 시각으로 찍으면 이미 열려 있던 공고 전부가 방금 들어온 것으로 보인다(AGENTS 3). 값이 null로 남을 줄은 다시 쓰지 않는다.
#
# 물린 build까지 보는 까닭: 재대조가 07:00 목록으로 지은 스냅숏을 뒤늦게 올리면 그 사이 뜬 공고가 활성 build에서 잠시 빠진다. 바로 앞
# build만 보면 돌아온 공고가 방금 들어온 것으로 보인다(#1301). 물린 build는 모두 한 번 활성이었으므로 가장 먼저 활성이 된 build의
# 값이 처음 보인 시각이다. 실패한 build는 화면에 나온 적이 없어 보지 않고, 보존 기간(`postgres_repository.RETENTION`)이 지나 행이 지워진 build는 볼 수 없다.
# 활성 build에 있던 공고에서는 이 조회를 하지 않으므로(`carried.auction_attempt_id is null`) 새 공고 수만큼만 색인을 찾는다.
_CARRY_FIRST_VISIBLE_SQL = """
with previous as (
  select build_id
    from mart.build
   where mart_name = 'open_auction_snapshot'
     and status = 'active'
     and build_id <> %(build_id)s
),
carried as (
  select prior.auction_attempt_id, min(prior.first_visible_at) as first_visible_at
    from mart.open_auction_snapshot as prior
    join previous on previous.build_id = prior.build_id
   group by prior.auction_attempt_id
),
stamped as (
  select snapshot.open_auction_snapshot_id,
         case
           when carried.auction_attempt_id is not null then carried.first_visible_at
           when retired.build_id is not null then retired.first_visible_at
           else %(visible_at)s::timestamptz
         end as first_visible_at
    from mart.open_auction_snapshot as snapshot
   cross join previous
    left join carried on carried.auction_attempt_id = snapshot.auction_attempt_id
    left join lateral (
      select prior.build_id, prior.first_visible_at
        from mart.open_auction_snapshot as prior
        join mart.build as build on build.build_id = prior.build_id
       where carried.auction_attempt_id is null
         and prior.auction_attempt_id = snapshot.auction_attempt_id
         and build.mart_name = 'open_auction_snapshot'
         and build.status = 'superseded'
       order by build.activated_at, build.build_id
       limit 1
    ) as retired on true
   where snapshot.build_id = %(build_id)s
)
update mart.open_auction_snapshot as target
   set first_visible_at = stamped.first_visible_at
  from stamped
 where target.open_auction_snapshot_id = stamped.open_auction_snapshot_id
   and stamped.first_visible_at is not null
"""


def carry_first_visible_at(cursor: Any, *, build_id: int, visible_at: datetime) -> None:
    """이 build의 스냅샷 줄에 처음 보인 시각을 채운다. 행 수를 바꾸지 않고, 재개한 build에 다시 돌려도 같은 값이다."""
    cursor.execute(
        _CARRY_FIRST_VISIBLE_SQL, {"build_id": build_id, "visible_at": visible_at}
    )
