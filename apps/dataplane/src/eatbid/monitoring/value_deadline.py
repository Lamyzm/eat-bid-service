"""모듈 책임: 마감이 가까운데 K2 값이 아직 없는 공고를 찾는 기대 `value-pending-near-deadline`(ADR 0115 결정 9) 하나를 소유한다.

`value_coverage`는 등록 사업장 사이에 빠진 값을 찾는다. 업체별 공고 수를 서로 견주므로 어느 업체에도 값이 없는 새 공고는 보지 못한다.
이 기대는 공고에서 시작해 두 가지를 센다.

- 직전 정규 회차가 다뤘어야 하는데 활성 값 build에 값이 하나도 없는 공고
- 활성 값 build 뒤에 등록해 5분 회차를 기다리는데 오래 지난 업체

값이 없는 것이 정상인 경우는 세지 않는다: 학습 기억이 모자란 업체(build의 업체 기록에 결과가 있다), 활성 모형의 달이 아닌 달에
개찰하는 공고, 직전 정규 회차 뒤에 올라온 공고. build가 다뤘어야 하는데 빠뜨린 업체와 활성 값 build가 없는 일은 `value-coverage`가
알리므로 여기서 다시 세지 않는다.

공고가 여럿이어도 위반은 한 건이다. 값 작업이 멈추면 공고마다가 아니라 한 번 알려야 한다.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from eatbid.learned_pick.target_notice import target_notice_predicate

if TYPE_CHECKING:
    from .expectations import Expectation

VALUE_PENDING_NEAR_DEADLINE = "value-pending-near-deadline"

RUNBOOK = (
    "docs/operations/collection-runbook.md"
    "#418-마감이-가까운-공고에-값이-없다--value-pending-near-deadline-2026-12-30-1535-adr-0115"
)

REGULAR_SLOT_TIMES = (
    *(f"{hour} hours 54 minutes" for hour in range(7, 23)),
    "17 hours 10 minutes",
    "21 hours 10 minutes",
)
"""CronWorkflow `eatbid-learned-pick-values`의 회차 시각(KST)이다. infra 계약 시험이 예약과 같은지 본다."""

SLOT_GRACE = "30 minutes"
"""정규 회차가 값을 물릴 때까지 기다리는 시간이다. 54분 회차는 40분에 시작한 과거 기록 mart(약 19분)를 기다릴 수 있다."""

FIRM_GRACE = "90 minutes"
"""기다리는 업체를 세기까지의 시간이다. 5분 회차는 매달 3일 학습이 mutex를 쓰는 약 한 시간을 기다린다."""

DEADLINE_WITHIN = "12 hours"

# - 후보는 활성 열린 공고 스냅숏에서 마감 시각으로 고른다. `core.auction_revision`에는 마감 색인이 없어 직접 물으면 15분마다 표 전체를 훑는다.
# - 고른 공고의 최신 개정본이 값을 만들 공고인지는 값 계산과 같은 조건(`target_notice_predicate`)으로 묻는다.
# - 회차가 그 공고를 볼 수 있었는지는 발행이 끝난 시각으로 정한다. `activated_at`은 반영을 시작할 때 정한 시각이라 마지막 묶음을 커밋한
#   `projection_progressed_at`과 견줘 늦은 쪽을 쓴다(ADR 0140). 재처리(replay)처럼 오래 걸린 발행도 이 식 하나로 맞는다.
# - 기준 시각 `at`은 운영에서 비워 `now()`를 쓴다. 시험이 시각을 고정하려고 넣는 자리다.
_SQL = f"""
    with base as (
        select coalesce(%(at)s::timestamptz, now()) as at_time
    ),
    slot as (
        select max(slots.slot_at) as slot_at
          from base
         cross join lateral (
            select (date_trunc('day', base.at_time at time zone 'Asia/Seoul')
                    + day_offset + slot_time) at time zone 'Asia/Seoul' as slot_at
              from unnest(array[interval '-1 day', interval '0 day']) as day_offset,
                   unnest(%(slot_times)s::interval[]) as slot_time
         ) slots
         where slots.slot_at <= base.at_time - %(slot_grace)s::interval
    ),
    model as (
        select m.award_month_kst, b.activated_at
          from mart.build b
          join mart.learned_pick_model m using (build_id)
         where b.mart_name = 'learned_pick_model' and b.status = 'active'
    ),
    value_build as (
        select b.build_id, b.as_of
          from mart.build b
         where b.mart_name = 'learned_pick_value' and b.status = 'active'
    ),
    due_notice as (
        select latest.auction_attempt_id, latest.deadline_at
          from base
         cross join slot
          join model on model.activated_at < slot.slot_at
          join mart.build shown
            on shown.mart_name = 'open_auction_snapshot' and shown.status = 'active'
          join mart.open_auction_snapshot listed
            on listed.build_id = shown.build_id
           and listed.closes_at > base.at_time
           and listed.closes_at <= base.at_time + %(deadline_within)s::interval
         cross join lateral (
            select r.*
              from core.auction_revision r
             where r.auction_attempt_id = listed.auction_attempt_id
             order by r.observation_id desc, r.auction_revision_id desc
             limit 1
         ) latest
         where latest.deadline_at > base.at_time
           and {target_notice_predicate("latest")}
           and date_trunc('month', latest.opened_at at time zone 'Asia/Seoul')::date = model.award_month_kst
           and exists (
                 select 1
                   from ingest.publication_record member
                   join ingest.publication p using (publication_id)
                  where member.normalized_record_id = latest.normalized_record_id
                    and p.status = 'published'
                    and greatest(p.activated_at, p.projection_progressed_at) < slot.slot_at
               )
    ),
    target_firm as (
        -- 같은 업체가 두 계정의 대상이어도 값은 업체 단위다. 먼저 대상이 된 때부터 기다린 것이다.
        select t.supplier_party_id, min(t.target_since) as target_since, f.outcome
          from app.learned_pick_value_target t
         cross join value_build
          left join mart.learned_pick_value_firm f
            on f.build_id = value_build.build_id and f.supplier_party_id = t.supplier_party_id
         group by t.supplier_party_id, f.outcome
    ),
    missing_notice as (
        select due_notice.auction_attempt_id, due_notice.deadline_at
          from due_notice
         cross join value_build
         where exists (select 1 from target_firm where outcome = 'computed')
           and not exists (
                 select 1 from mart.learned_pick_value v
                  where v.build_id = value_build.build_id
                    and v.auction_attempt_id = due_notice.auction_attempt_id
               )
    ),
    waiting_firm as (
        select target_firm.supplier_party_id
          from target_firm
         cross join value_build
         cross join base
         where target_firm.outcome is null
           and target_firm.target_since >= value_build.as_of
           and target_firm.target_since < base.at_time - %(firm_grace)s::interval
           and exists (select 1 from due_notice)
    ),
    counted as (
        select (select count(*) from missing_notice) as notices_without_value,
               (select count(*) from waiting_firm) as waiting_firms
    )
    select counted.notices_without_value,
           counted.waiting_firms,
           coalesce((select min(deadline_at) from missing_notice),
                    (select min(deadline_at) from due_notice)) as earliest_deadline,
           (select string_agg(first.auction_attempt_id::text, ' ' order by first.deadline_at, first.auction_attempt_id)
              from (select * from missing_notice order by deadline_at, auction_attempt_id limit 5) first
           ) as first_auction_attempt_ids,
           (select string_agg(first.supplier_party_id::text, ' ' order by first.supplier_party_id)
              from (select * from waiting_firm order by supplier_party_id limit 5) first
           ) as first_waiting_supplier_party_ids,
           value_build.build_id as value_build_id,
           slot.slot_at as expected_slot
      from counted
     cross join value_build
     cross join slot
     where counted.notices_without_value > 0 or counted.waiting_firms > 0
"""


def value_deadline_expectation() -> Expectation:
    """선언 목록에 넣을 기대다. 처음 2주는 그림자라 normal로 두고 보고에만 다시 싣는다(ADR 0115 결정 9). 긴급으로 올리는 일은 그 뒤에 정한다.

    `Expectation`을 늦게 읽는 까닭은 `value_coverage`와 같다. 선언 목록이 이 함수를 부르므로 꼭대기에서 서로 import하지 않는다.
    """
    from .expectations import Expectation

    return Expectation(
        key=VALUE_PENDING_NEAR_DEADLINE,
        title="마감이 12시간 안인 공고는 직전 정규 회차와 5분 회차가 값을 만들었다",
        what="마감이 12시간 안인 공고에 학습 맞춤 값이 아직 없습니다",
        impact=(
            "그 공고를 여는 고객은 학습 맞춤 값 대신 계산식 값을 받습니다. 기다리는 업체가 있으면 "
            "그 업체는 넣을 공고 전부에서 계산식 값을 받습니다"
        ),
        runbook=RUNBOOK,
        sql=_SQL,
        parameters={
            "at": None,
            "slot_times": list(REGULAR_SLOT_TIMES),
            "slot_grace": SLOT_GRACE,
            "firm_grace": FIRM_GRACE,
            "deadline_within": DEADLINE_WITHIN,
        },
    )
