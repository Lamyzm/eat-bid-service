"""모듈 책임: 회차 1행 요약 mart를 한 build에 전량으로 다시 만드는 계산 규칙을 소유한다.

행 단위 증분을 만들지 않는 이유는 ADR 0034에 있다. 전량 빌드가 결정적이고, 검증이 행 수와 표본
합계 하나로 끝나며, 실측이 그 비용을 감당한다.

파생 규칙의 사람이 읽는 정의는 `derivations.py`에 있다. 여기 SQL이 그 정의와 갈라지지 않는지는
통합 test가 같은 입력의 두 결과를 맞대어 확인한다.
"""

from __future__ import annotations

from typing import Any

from eatbid.mart.item_bridge import fill_item_bridge
from eatbid.mart.item_reading import SUMMARY_READING, fill_item_readings
from eatbid.mart.latest_revision import latest_revision_order
from eatbid.mart.models import MartBuildPlan
from eatbid.mart.plausibility import (
    COMPARABLE_PLANNED_TO_BASE_MAX,
    COMPARABLE_PLANNED_TO_BASE_MIN,
    IMPLAUSIBLE_OPENING_GAP_DAYS,
    OPENING_GAP_QUARANTINE_REASON,
    PLAUSIBLE_BID_RATE_LIMIT,
)
from eatbid.mart.region_axis import REGION_TRANSLATION_CTE
from eatbid.mart.result_arrival import RESULT_ARRIVAL_CTE

# 한 attempt의 "최신 revision"은 `auction_revision_id` 최대값이다. 관측 시각으로 고르지 않는 이유는
# 같은 raw의 replay가 시각을 되돌릴 수 있기 때문이고, revision id는 identity라 append 순서로 단조롭다.
#
# revision이 0개인 attempt는 행을 만들지 않는다. 관계로만 알려진 공고를 회차로 발표하면 안 된다.
# 공고 시각이나 기초금액을 관측하지 못한 revision도 제외한다 — 화면의 회차 표는 그 둘을 요구하고,
# 없는 값을 추측으로 메우지 않는다(AGENTS 3).
#
# 예정가격은 "관측됐다"의 기준이 `is not null`이 아니라 `> 0`이다. eaT는 추첨 전 공고의
# `ELCTRN_BID_PLNPRC`를 빈 값이 아니라 `0`으로 보내고, 정규화는 관측을 보존하므로 core에는 `0.00`이
# 앉는다(EAT-74 운영 실측). 그 0은 금액이 아니라 "아직 추첨하지 않음"이며, 그 위에 그날 하한을
# 계산하면 `0.0000`이라는 거짓 하한이 생긴다. 그래서 회차 행의 `planned_amount`는 관측 그대로 싣되
# 예정가격에서 파생하는 값 — 그날 하한 금액·비율, 투찰률 축 낙찰률, 하한 미만 수 — 은 전부 null로
# 둔다. 하한 미만 수까지 비우는 이유는 명단의 사정률이 예정가격 분모의 소스 계산값이라 예정가격이
# 없는 회차에서는 그 부등식 자체가 성립하지 않기 때문이다(derivations.py).
#
# 기초금액 축의 두 값(그날 하한·낙찰)은 예정가격과 기초금액이 같은 것을 센 금액일 때만 만든다. 기초금액 430원·예정가격
# 3,855만 원인 회차 하나가 투찰률 열을 넘쳐 build 전체를 실패시켰다(EAT-365, plausibility.py). 그날 하한 금액과 하한 미만 수는
# 예정가격 축이라 그대로 만든다. 원천이 사정률 자리에 다른 값을 적은 낙찰도 기초금액 축 값만 비운다.
ORG_ROUND_SUMMARY_FILL_SQL = f"""
insert into mart.org_round_summary (
  build_id, auction_attempt_id, auction_revision_id, organization_id,
  item_label, announced_at, opened_at, floor_rate,
  award_method_code_value_id, base_amount, planned_amount, currency,
  awarded_assessment_rate, runner_up_assessment_rate,
  day_floor_amount, day_floor_bid_rate, awarded_bid_rate,
  list_count, below_day_floor_count, withdrawn_count, withdrawal_cohort_age_days,
  region_sido_code_value_id, region_sigungu_code_value_id,
  winner_supplier_party_id, supersedes_attempt_id, lineage_status, opened_month_kst,
  quarantine_reason, result_visible_at
)
with {REGION_TRANSLATION_CTE.strip()},
-- 이 build가 채워지는 동안 아직 활성인 앞 build와 그 build가 core를 읽은 시각이다. 없으면 한 줄의 null이라 아래 cross join이 행을
-- 지우지 않는다. 활성 build는 하나라 두 max가 같은 줄에서 나온다.
previous as (
  select max(build_id) as build_id,
         max(coalesce(fill_started_at, started_at)) as read_at
    from mart.build
   where mart_name = 'org_round_summary' and status = 'active'
),
{RESULT_ARRIVAL_CTE.strip()},
latest as (
  select distinct on (revision.auction_attempt_id)
         revision.auction_revision_id,
         revision.auction_attempt_id,
         revision.announced_at,
         revision.opened_at,
         revision.floor_rate,
         revision.base_amount,
         revision.planned_amount,
         revision.currency,
         revision.source_category_label,
         revision.lineage_observed
    from core.auction_revision as revision
   order by revision.auction_attempt_id, {latest_revision_order("revision")}
),
roster as (
  select latest.auction_revision_id,
         count(*) as list_count,
         count(*) filter (
           where latest.floor_rate is not null and submission.bid_rate < latest.floor_rate
         ) as below_day_floor_count,
         count(*) filter (where withdrawal.code = 'Y') as withdrawn_count
    from latest
    join core.bid_submission as submission
      on submission.auction_revision_id = latest.auction_revision_id
    left join core.code_value as withdrawal
      on withdrawal.code_value_id = submission.withdrawal_code_value_id
   group by latest.auction_revision_id
)
select
  %(build_id)s::bigint,
  latest.auction_attempt_id,
  latest.auction_revision_id,
  purchaser.organization_id,
  -- 관측 라벨은 그대로 싣는다. 원자 코드는 열이 아니라 다리표 `org_round_summary_item`이며 `_fill_items`가
  -- 같은 라벨을 `read_item_label`로 읽어 채운다(EAT-256).
  nullif(btrim(coalesce(latest.source_category_label, '')), ''),
  latest.announced_at,
  latest.opened_at,
  latest.floor_rate,
  award_method.code_value_id,
  latest.base_amount,
  latest.planned_amount,
  latest.currency,
  award.awarded_rate,
  award.runner_up_rate,
  case
    when latest.floor_rate is not null and latest.planned_amount > 0
    then floor(latest.floor_rate / 100 * latest.planned_amount * 100) / 100
  end,
  case
    when latest.floor_rate is not null and latest.planned_amount > 0
         and latest.base_amount > 0
         and latest.planned_amount >= latest.base_amount * %(comparable_min)s
         and latest.planned_amount <= latest.base_amount * %(comparable_max)s
    then round(latest.floor_rate * latest.planned_amount / latest.base_amount, 4)
  end,
  case
    when abs(award.awarded_rate) < {PLAUSIBLE_BID_RATE_LIMIT} and latest.planned_amount > 0
         and latest.base_amount > 0
         and latest.planned_amount >= latest.base_amount * %(comparable_min)s
         and latest.planned_amount <= latest.base_amount * %(comparable_max)s
    then round(award.awarded_rate * latest.planned_amount / latest.base_amount, 4)
  end,
  roster.list_count,
  case
    when latest.floor_rate is not null and latest.planned_amount > 0
    then roster.below_day_floor_count
  end,
  roster.withdrawn_count,
  case
    when latest.opened_at is not null
    then (
      (%(as_of)s::timestamptz at time zone 'Asia/Seoul')::date
      - (latest.opened_at at time zone 'Asia/Seoul')::date
    )
  end,
  -- 선언한 체계로 번역되지 않는 지역 코드는 null이다. 코드가 있는 척하면 화면이 다른 체계의 구역을
  -- 이 build의 구역으로 읽는다(ADR 0035 결정 7, `open_auction_snapshot`과 같은 판정).
  province_axis.region_code_value_id,
  district_axis.region_code_value_id,
  award.supplier_party_id,
  parent.to_auction_attempt_id,
  -- `lineage` 블록이 있는 계약으로 정규화된 회차만 사슬을 관측한 것이다. 그 블록이 없는 계약의
  -- 회차는 "사슬 없음"이 아니라 "모름"이며, 둘을 한 값으로 숨기지 않는다.
  case when latest.lineage_observed then 'observed' else 'unknown' end,
  case
    when latest.opened_at is not null
    then date_trunc('month', latest.opened_at at time zone 'Asia/Seoul')::date
  end,
  -- 개찰이 공고보다 상한(일)을 넘어 뒤인 회차는 관측된 사실로 발표하지 않는다. 행은 남겨 무엇이 왜 격리됐는지
  -- 보이게 하고, 화면 조회가 이 열로 거른다(AGENTS 3, EAT-199). 계보(lineage_status)와는 다른 사실이다.
  case
    when latest.opened_at is not null
         and latest.opened_at > latest.announced_at + make_interval(days => %(gap_days)s)
    then %(quarantine_reason)s
  end,
  -- 결과(명단)가 화면에 처음 보인 시각이다. 앞 활성 build에서 이미 명단이 있던 회차는 그 값을 잇는다(null이면 null — 이 열이
  -- 생기기 전부터 있던 결과를 지금으로 찍지 않는다). 그 밖에 정기 수집이 명단을 실은 회차는 그 발행이 끝난 시각을 받는다. 화면은
  -- 그 발행부터 결과를 보여 왔고, 앞 build 뒤에 처음 수집한 공고도 같다(ADR 0139). 재처리나 백필이 실은 명단은 이 build가 처음 보여
  -- 준다. 앞 build에 있던 회차면 활성화 시각을 받는다(활성 전환이 `activated_at`에 `computed_at`을 적으므로 그 값을 쓴다). 앞
  -- build에 없던 회차면 지난 회차를 새로 들인 것이라 모름(null)이다 — 지금으로 찍으면 지난 결과 수천 건이 오늘 들어온 것으로 보인다.
  -- 앞 활성 build가 없는 첫 build도 모두 null이다(AGENTS 3).
  case
    when roster.list_count is null then null
    when prior.list_count is not null then prior.result_visible_at
    when arrival.published_at is not null then arrival.published_at
    when prior.auction_attempt_id is not null then %(visible_at)s::timestamptz
  end
from latest
cross join previous
left join mart.org_round_summary as prior
  on prior.build_id = previous.build_id
 and prior.auction_attempt_id = latest.auction_attempt_id
left join arrival on arrival.auction_attempt_id = latest.auction_attempt_id
join core.auction_organization as purchaser
  on purchaser.auction_revision_id = latest.auction_revision_id
 and purchaser.role = 'purchaser'
left join roster on roster.auction_revision_id = latest.auction_revision_id
left join core.award_decision as award
  on award.auction_revision_id = latest.auction_revision_id
left join core.auction_revision_code_value as award_method
  on award_method.auction_revision_id = latest.auction_revision_id
 and award_method.role = 'award_method'
left join core.auction_revision_code_value as sido
  on sido.auction_revision_id = latest.auction_revision_id
 and sido.role = 'location_sido'
left join core.auction_revision_code_value as sigungu
  on sigungu.auction_revision_id = latest.auction_revision_id
 and sigungu.role = 'location_sigungu'
left join region_translation as province_axis
  on province_axis.source_code_value_id = sido.code_value_id
left join region_translation as district_axis
  on district_axis.source_code_value_id = sigungu.code_value_id
left join lateral (
  select link.to_auction_attempt_id
    from core.auction_attempt_link as link
   where link.auction_revision_id = latest.auction_revision_id
     and link.relation = 'parent'
   order by link.auction_attempt_link_id
   limit 1
) as parent on true
where latest.announced_at is not null
  and latest.base_amount is not null
"""


# 이 build의 요약 행 가운데 라벨이 있는 것만 읽는다. 라벨 없는 행은 원자도 없고 그것은 "품목 미상"이다.
_ITEM_LABEL_ROWS_SQL = """
select auction_attempt_id, item_label
  from mart.org_round_summary
 where build_id = %(build_id)s and item_label is not null
 order by auction_attempt_id
"""

_INSERT_SUMMARY_ITEM_SQL = """
insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id)
select %(build_id)s, %(key)s, value.code_value_id
  from core.code_value as value
  join core.code_scheme as scheme on scheme.code_scheme_id = value.code_scheme_id
 where scheme.namespace = %(namespace)s and value.code = %(code)s
on conflict do nothing
"""


def fill_org_round_summary(
    connection: Any, *, plan: MartBuildPlan, build_id: int
) -> int:
    """이 build에 회차 요약을 전량 적재하고 적재한 행 수를 돌려준다.

    품목 다리표는 요약 행 수를 바꾸지 않으므로 `verify_build`의 표본 검증과 어긋나지 않는다.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            ORG_ROUND_SUMMARY_FILL_SQL,
            {
                "build_id": build_id,
                "as_of": plan.as_of,
                "gap_days": IMPLAUSIBLE_OPENING_GAP_DAYS,
                "quarantine_reason": OPENING_GAP_QUARANTINE_REASON,
                "comparable_min": COMPARABLE_PLANNED_TO_BASE_MIN,
                "comparable_max": COMPARABLE_PLANNED_TO_BASE_MAX,
                "region_scheme": plan.region_scheme,
                "visible_at": plan.computed_at,
            },
        )
        row_count = cursor.rowcount
        _fill_items(cursor, build_id=build_id)
        return row_count


def _fill_items(cursor: Any, *, build_id: int) -> None:
    """라벨 한 문자열을 원자 코드 여러 행으로 옮겨 다리표를 채우고, 라벨이 비었거나 옛 낱말인 회차는 낱말 표로 읽는다.

    두 규칙 모두 스냅샷 빌더와 같은 함수다(EAT-256, ADR 0138).
    """
    cursor.execute(_ITEM_LABEL_ROWS_SQL, {"build_id": build_id})
    rows = [(int(attempt_id), label) for attempt_id, label in cursor.fetchall()]
    relabel = fill_item_bridge(
        cursor, build_id=build_id, rows=rows, insert_sql=_INSERT_SUMMARY_ITEM_SQL
    )
    fill_item_readings(cursor, build_id=build_id, target=SUMMARY_READING, relabel=relabel)
