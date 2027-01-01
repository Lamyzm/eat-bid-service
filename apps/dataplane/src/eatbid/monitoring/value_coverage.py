"""모듈 책임: 이용권 계정이 등록한 사업장마다 값이 실제로 나갔는지를 등록 표에서 직접 세어 판정하는 기대 둘(ADR 0119 결정 2)을 소유한다.

왜 값 대상 view를 믿지 않는가: 2026-12-10~11에 view(`app.learned_pick_value_target`)가 계정마다 한 곳만 골라 등록 사업장 둘이
사흘 동안 값을 받지 못했는데, view를 읽는 감시(`learned-pick-value-lag`, 0115의 `value-pending-near-deadline`)는 view와 함께
침묵했다(장애 P34·P36, `docs/operations/pipeline-reliability.md`). 그래서 이 모듈은 "값 받을 자격"을 ADR 0118의 문장
그대로 `app.registered_business`에서 다시 세고, 그 수를 view와 값 build 양쪽에 맞대어 본다.

- `value-target-drift`: 등록 표에서 센 사업장 집합과 view의 사업장 집합이 다르면 연다. view 정의가 ADR 0118에서 벗어난 순간이다.
- `value-coverage`: 직전 값 build가 그 사업장 업체에 대해, build가 다룬 공고 가운데 그 계정이 든 자리의 지역에 열린 것마다 값 줄을 냈는지,
  아니면 명시된 결과를 남겼는지 본다. 자리가 없는 계정은 값을 만들지 않으므로(ADR 0156 결정 14) 보지 않는다. 자리 없이 이용권만 있는 계정은
  운영자 화면이 드러낸다(#1600).

왜 기대를 함수로 돌려주는가: `Expectation`은 `expectations.py`가 소유하고 그 파일의 선언 목록이 이 모듈을 부른다. 꼭대기에서 서로
import하면 어느 쪽을 먼저 읽느냐에 따라 반쯤 만든 모듈을 만난다. 함수 안에서 늦게 읽으면 선언 목록을 만드는 시점에 `Expectation`은
이미 정의돼 있다.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from eatbid.learned_pick.seat_target import NOTICE_AREA_ROLE, opens_in_seat
from eatbid.source.eat.code_schemes import BUSINESS_NUMBER

if TYPE_CHECKING:
    from .expectations import Expectation

VALUE_COVERAGE = "value-coverage"
VALUE_TARGET_DRIFT = "value-target-drift"

RUNBOOK = "docs/operations/diagnosis-map.md#등록-사업장이-값을-받았나"

COVERAGE_GRACE = "30 minutes"
"""값 build·모형이 물린 뒤 이만큼 지나야 빈자리를 위반으로 본다(ADR 0119 결정 2의 "30분 넘게 이어지면")."""

# ADR 0118 결정 1·5의 "값 받을 자격"을 등록 표에서 다시 적는다. view와 같은 문장이어야 하고, 다르게 적힌 순간 drift가 열린다 —
# 그것이 이 감시의 목적이다. 사업자번호 체계 이름은 체계 표(`source/eat/code_schemes.py`)가 소유해 인자로 넣는다. 단위 시험이 두 문장의 핵심 조건(사업자번호 이름공간, 업체 하나로 이어짐, 해지·이용권 판정)을 맞대어 본다.
# 이용권은 view처럼 질의 시각(`now()`)으로 판정한다. 같은 질의 안의 `now()`는 거래 시작 시각 하나라 view와 한 순간을 본다.
# 한 번호가 업체 둘을 가리키면 어느 쪽인지 원본이 말해 주지 않으므로 잇지 않는다 — 서버의 `evidence-conflict`이고, 이 감시의
# 대상이 아니라 그 자체가 명시된 결과다.
REGISTERED_BUSINESS_CTES = """
    live_pass as (
        select distinct on (pass.workspace_id) pass.workspace_id, pass.starts_at as pass_started_at
          from app.account_pass pass
         where pass.canceled_at is null
           and pass.starts_at <= now()
           and pass.ends_at > now()
         order by pass.workspace_id, pass.starts_at desc
    ),
    registered as (
        select registration.workspace_id,
               registration.registered_business_id,
               party.supplier_party_id,
               greatest(live_pass.pass_started_at, registration.registered_at, party.supplier_created_at)
                 as target_since
          from app.registered_business registration
          join live_pass using (workspace_id)
         cross join lateral (
               select count(distinct supplier.supplier_party_id) as supplier_party_count,
                      min(supplier.supplier_party_id) as supplier_party_id,
                      max(supplier.created_at) as supplier_created_at
                 from core.code_scheme scheme
                 join core.code_value value
                   on value.code_scheme_id = scheme.code_scheme_id
                  and value.code in (
                        registration.business_number::text,
                        substr(registration.business_number::text, 1, 3) || '-'
                          || substr(registration.business_number::text, 4, 2) || '-'
                          || substr(registration.business_number::text, 6, 5)
                      )
                 join core.supplier_party supplier
                   on supplier.business_number_code_value_id = value.code_value_id
                where scheme.namespace = %(business_number_scheme)s
             ) party
         where registration.revoked_at is null
           and party.supplier_party_count = 1
    )
"""

# 집합으로 견준다. 수만 견주면 한 곳이 빠지고 다른 곳이 들어온 경우가 같아 보인다. 사업장 번호를 그대로 실어 받는 사람이 어느
# 사업장인지 바로 찾게 한다.
VALUE_TARGET_DRIFT_SQL = f"""
    with {REGISTERED_BUSINESS_CTES},
    target as (
        select workspace_id, registered_business_id, supplier_party_id
          from app.learned_pick_value_target
    ),
    direct as (
        select workspace_id, registered_business_id, supplier_party_id from registered
    ),
    only_registered as (
        select * from direct except select * from target
    ),
    only_target as (
        select * from target except select * from direct
    )
    select (select count(*) from direct) as registered_businesses,
           (select count(*) from target) as target_businesses,
           (select string_agg(
                     'ws' || workspace_id || '/rb' || registered_business_id || '/sp' || supplier_party_id,
                     ' ' order by workspace_id, registered_business_id)
              from only_registered) as missing_from_target,
           (select string_agg(
                     'ws' || workspace_id || '/rb' || registered_business_id || '/sp' || supplier_party_id,
                     ' ' order by workspace_id, registered_business_id)
              from only_target) as extra_in_target
     where exists (select 1 from only_registered) or exists (select 1 from only_target)
"""

# 사업장마다 한 줄이다. 무엇을 기대로 보는가:
# - 활성 모형이 없으면(`no-model`) 서버가 모든 사업장에 계산식 값을 내고 그 까닭을 응답에 싣는다. 명시된 결과라 보지 않는다.
#   모형이 물린 지 유예(`grace`)가 안 됐어도 보지 않는다.
# - 활성 값 build가 아예 없으면 모든 사업장이 `no-active-value-build`다.
# - build의 입력 시각(`as_of`) 뒤에 대상이 된 사업장은 다음 build의 몫이라 보지 않는다(ADR 0118 Consequences: 그 사이는 B0).
#   build가 물린 지 유예가 안 된 동안도 보지 않는다.
# - build의 업체 기록(`mart.learned_pick_value_firm`)에 업체가 없으면 `not-in-build` — 12-10~11 사건의 꼴이다.
# - `below-memory-minimum`은 명시된 결과다. 서버는 앞서 만든 목록이 옮겨져 있으면 그 값을, 없으면 전국 규칙이나 계산식 값을 낸다.
# - `computed`인데 값 줄이 그 사업장 몫의 공고 수보다 적으면 `missing-values`. 몫은 build가 다룬 공고(어느 업체에든 줄이 있는 공고) 가운데 그
#   계정이 build 전부터 든 자리의 지역에 열린 것이다. 값 계산과 같은 지역 조건(`seat_target.opens_in_seat`)으로 묻는다. 지역마다 몫이 달라
#   업체별 줄 수끼리 견줄 수 없다. 어느 업체에도 줄이 없는 공고는 `value-pending-near-deadline`이 본다.
# - 공고의 마감 여부는 보지 않는다. build가 다룬 공고 집합에 이미 "그때 마감 전 하한 90%"가 담겨 있고, 지금 마감이 지났어도 그 build가
#   그 사업장을 빠뜨렸다는 사실은 그대로다. 다음 build가 나면 집합이 새로 정해진다.
# `chain-failed`는 서버 응답의 상태라 DB에 남지 않는다. 값 build가 실패해 활성 build가 밀린 일은 `learned-pick-value-lag`의 몫이다.
# 기준 시각 `at`은 유예 판정에만 쓴다. 운영에서는 비워 `now()`다. 시험이 build 시각보다 뒤를 고정하려고 넣는 자리다.
VALUE_COVERAGE_SQL = f"""
    with base as (
        select coalesce(%(at)s::timestamptz, now()) as at_time
    ),
    {REGISTERED_BUSINESS_CTES},
    model as (
        select b.activated_at
          from mart.build b
         where b.mart_name = 'learned_pick_model' and b.status = 'active'
         order by b.build_id desc
         limit 1
    ),
    value_build as (
        select b.build_id, b.as_of, b.activated_at
          from mart.build b
         where b.mart_name = 'learned_pick_value' and b.status = 'active'
         order by b.build_id desc
         limit 1
    ),
    seated as (
        -- 같은 지역에 품목이 다른 자리가 여럿이면 줄이 여럿이다. 가장 먼저 든 때를 그 지역의 값을 받기 시작한 때로 본다.
        select r.workspace_id, r.registered_business_id, r.supplier_party_id, area.code as area_code,
               min(greatest(r.target_since, seat.added_at)) as seated_since
          from registered r
          join app.account_seat seat on seat.workspace_id = r.workspace_id and seat.removed_at is null
          join core.code_value area on area.code_value_id = seat.region_code_value_id
         group by r.workspace_id, r.registered_business_id, r.supplier_party_id, area.code
    ),
    seated_business as (
        select workspace_id, registered_business_id, supplier_party_id, min(seated_since) as target_since
          from seated
         group by workspace_id, registered_business_id, supplier_party_id
    ),
    build_value as materialized (
        select v.supplier_party_id, v.auction_attempt_id, v.auction_revision_id
          from mart.learned_pick_value v
          join value_build using (build_id)
    ),
    build_notice_area as materialized (
        select notice.auction_attempt_id, area.code as area_code
          from (select distinct auction_attempt_id, auction_revision_id from build_value) notice
          join core.auction_revision_code_value link
            on link.auction_revision_id = notice.auction_revision_id and link.role = '{NOTICE_AREA_ROLE}'
          join core.code_value area using (code_value_id)
    ),
    due_value as (
        select distinct s.registered_business_id, s.supplier_party_id, notice.auction_attempt_id
          from seated s
          join value_build vb on s.seated_since < vb.as_of
          join build_notice_area notice on {opens_in_seat("notice.area_code", "s.area_code")}
    ),
    due_count as (
        select d.registered_business_id, count(*) as due_auctions, count(v.auction_attempt_id) as value_rows
          from due_value d
          left join build_value v
            on v.supplier_party_id = d.supplier_party_id and v.auction_attempt_id = d.auction_attempt_id
         group by d.registered_business_id
    ),
    judged as (
        select r.workspace_id,
               r.registered_business_id,
               r.supplier_party_id,
               r.target_since,
               vb.build_id as value_build_id,
               vb.as_of as value_as_of,
               vb.activated_at as value_built_at,
               f.outcome,
               coalesce(due.value_rows, 0) as value_rows,
               coalesce(due.due_auctions, 0) as due_auctions
          from seated_business r
          cross join base
          join model on model.activated_at < base.at_time - %(grace)s::interval
          left join value_build vb on true
          left join mart.learned_pick_value_firm f
            on f.build_id = vb.build_id and f.supplier_party_id = r.supplier_party_id
          left join due_count due on due.registered_business_id = r.registered_business_id
    )
    select j.workspace_id,
           j.registered_business_id,
           j.supplier_party_id,
           case when j.value_build_id is null then 'no-active-value-build'
                when j.outcome is null then 'not-in-build'
                else 'missing-values'
           end as gap,
           j.due_auctions - j.value_rows as missing_auctions,
           j.due_auctions,
           j.value_build_id,
           j.value_built_at,
           j.target_since
      from judged j
     cross join base
     where j.value_build_id is null
        or (j.target_since < j.value_as_of
            and j.value_built_at < base.at_time - %(grace)s::interval
            and (j.outcome is null
                 or (j.outcome = 'computed' and j.value_rows < j.due_auctions)))
     order by j.workspace_id, j.registered_business_id
"""


def value_coverage_expectations() -> tuple[Expectation, ...]:
    """선언 목록에 넣을 기대 둘이다. 둘 다 처음 2주는 그림자다(ADR 0115 결정 9, 0119 결정 6) — severity normal로 보고에만 싣는다.

    그림자가 끝나면 `value-coverage`는 07~23시 KST 긴급·밤은 아침 보고, `value-target-drift`는 긴급으로 올린다(ADR 0119 결정 2).
    밤 가르기는 회차가 severity를 시각으로 바꾸는 자리가 있어야 하므로 그때 runner 쪽에서 함께 정한다.
    """
    from .expectations import Expectation

    return (
        Expectation(
            key=VALUE_TARGET_DRIFT,
            title="값 대상 view의 사업장이 이용권 계정의 등록 사업장과 같다",
            what="값을 계산할 사업장 목록이 이용권 계정에 등록된 사업장과 어긋났습니다",
            impact=(
                "목록에서 빠진 사업장은 다음 값 계산부터 학습 맞춤 값을 받지 못하고 계산식 값으로 물러섭니다. "
                "넣어야 할 공고에서 값이 다르게 보입니다"
            ),
            runbook=RUNBOOK,
            sql=VALUE_TARGET_DRIFT_SQL,
            parameters={"business_number_scheme": BUSINESS_NUMBER.namespace},
        ),
        Expectation(
            key=VALUE_COVERAGE,
            title="이용권과 자리가 있는 계정의 등록 사업장마다 직전 값 계산이 자리 지역 공고의 값을 냈다",
            what="이용권과 자리가 있는 계정에 등록된 사업장이 직전 값 계산에서 자리 지역 공고의 학습 맞춤 값을 받지 못했습니다",
            impact=(
                "그 사업장은 확장과 넣을 공고 화면에서 학습 맞춤 값을 받지 못합니다. "
                "고객은 등록했는데도 값이 나오지 않는 까닭을 모릅니다"
            ),
            runbook=RUNBOOK,
            sql=VALUE_COVERAGE_SQL,
            parameters={
                "at": None,
                "grace": COVERAGE_GRACE,
                "business_number_scheme": BUSINESS_NUMBER.namespace,
            },
            key_columns=("registered_business_id",),
        ),
    )
