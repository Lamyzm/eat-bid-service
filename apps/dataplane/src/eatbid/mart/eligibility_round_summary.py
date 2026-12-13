"""모듈 책임: 참가제한지역 mart build 하나의 고정 기간(12달·6달) 경계와 그 기간 요약(`mart.eligibility_area_period_summary`) 셈 규칙을 소유한다.

회차 줄 셈(`eligibility_round.py`)과 나눈 이유는 바뀌는 까닭이 달라서다. 줄은 "어느 공고가 어느 지역의 무엇인가"이고 요약은
"그 줄을 기간마다 어떻게 미리 세는가"다. 요약은 같은 build의 줄만 읽으므로 server가 줄에서 그 자리에서 센 값과 같아야 한다 —
전국·내 지역 첫 화면은 요약을, 조건이 붙은 지역 상세는 줄을 읽는데 둘이 갈라지면 화면마다 숫자가 다르다(ADR 0121 결정 1).
"""

from __future__ import annotations

from typing import Any

# 미리 세는 고정 기간이다. `packages/db`의 `eligibilityAreaSummaryPeriods`·기간 CHECK와 같은 글이어야 한다.
#
# 기간은 개찰 시각(KST) 날짜로 build `as_of`의 날짜까지(포함) 거슬러 N달이다. 달력 달을 통째로 자르지 않는 이유는
# 하루 네 번 build가 그날까지의 결과를 싣기 때문이다 — 달 단위로 자르면 12-14 build가 12월 결과를 전혀 말하지 않는다.
# 달 빼기는 PostgreSQL `date - interval`이 말일을 맞춘다(3-31에서 한 달 전은 2-28·29). 같은 `as_of`면 같은 경계다.
#
# 줄 표는 가장 긴 기간만 싣는다. 화면의 기간 고르기가 12달·6달뿐이라 더 오랜 줄은 아무도 읽지 않는다(넓히면 새 calc_version).
SUMMARY_PERIODS: tuple[tuple[str, int], ...] = (("12m", 12), ("6m", 6))
ROW_PERIOD_MONTHS = max(months for _, months in SUMMARY_PERIODS)

_PERIODS_CTE = (
    "periods as (\n  select period, from_kst, through_kst from (values "
    + ", ".join(
        f"('{name}', ((%(as_of)s::timestamptz at time zone 'Asia/Seoul')::date "
        f"- interval '{months} months')::date + 1, "
        f"(%(as_of)s::timestamptz at time zone 'Asia/Seoul')::date)"
        for name, months in SUMMARY_PERIODS
    )
    + ") as period_bounds (period, from_kst, through_kst)\n)"
)


def _exact_median(column: str, condition: str) -> str:
    """정수·고정 소수점 열의 가운데값을 numeric 그대로 구한다.

    `percentile_cont`는 double로 계산해 소수 넷째 자리 값 둘의 평균이 이진 근사가 된다. 아래·위 가운데 둘을
    `percentile_disc`로 뽑아 numeric으로 더해 나누면 짝수 표본도 정확하다 — 부호를 뒤집어 센 `percentile_disc`가 위 가운데의
    음수를 준다(홀수면 두 가운데가 같은 줄이다). 저장 열의 자릿수를 넘는 끝자리만 그 열의 반올림을 받는다.
    """
    # 정수 열은 numeric으로 올린 뒤 나눈다. 그러지 않으면 참여 수 3·4의 가운데가 정수 나눗셈으로 3이 된다.
    return (
        f"(percentile_disc(0.5) within group (order by {column}) filter (where {condition})"
        f" - percentile_disc(0.5) within group (order by -{column}) filter (where {condition})"
        ")::numeric / 2"
    )


_AWARDED = "round_row.result = 'awarded'"

# 지역마다 모든 기간 줄을 둔다. 그 기간에 회차가 없으면 0과 없음(null)인 줄이고, 줄이 없다는 것은 "이 build에 그 지역이
# 없다"는 뜻 하나로만 남는다. 낙찰 회차가 없으면 가운데값은 0이 아니라 없음이다(표의 CHECK).
#
# 가운데값 셋은 낙찰 회차만 센다(ADR 0106 결정 2 — 유찰 회차의 참여 수가 "보통 참여"를 끌어내린다). 그 표본 수가
# `awarded_round_count`다. 기초금액 축으로 옮길 수 없는 낙찰 회차는 값 가운데에서만 빠진다.
#
# 하한미달 비율의 분모(`bid_count`)는 하한미달을 셀 수 있었던 회차의 투찰만 더한다 — 분자 없는 투찰이 비율을 낮추지 않게.
ELIGIBILITY_AREA_PERIOD_SUMMARY_FILL_SQL = f"""
insert into mart.eligibility_area_period_summary (
  build_id, eligibility_area_code_value_id, period, period_from_kst, period_through_kst,
  round_count, organization_count, awarded_round_count,
  participant_count_median, awarded_bid_rate_median, above_floor_pp_median,
  bid_count, below_floor_bid_count
)
with {_PERIODS_CTE},
area as (
  select distinct eligibility_area_code_value_id
    from mart.eligibility_round
   where build_id = %(build_id)s
)
select
  %(build_id)s::bigint,
  area.eligibility_area_code_value_id,
  periods.period,
  periods.from_kst,
  periods.through_kst,
  count(round_row.auction_attempt_id),
  count(distinct round_row.organization_id),
  count(*) filter (where {_AWARDED}),
  {_exact_median("round_row.participant_count", _AWARDED + " and round_row.participant_count is not null")},
  {_exact_median("round_row.awarded_bid_rate", _AWARDED + " and round_row.awarded_bid_rate is not null")},
  {_exact_median("round_row.above_floor_pp", _AWARDED + " and round_row.above_floor_pp is not null")},
  coalesce(sum(round_row.bid_count) filter (where round_row.below_floor_bid_count is not null), 0),
  coalesce(sum(round_row.below_floor_bid_count), 0)
from area
cross join periods
left join mart.eligibility_round as round_row
  on round_row.build_id = %(build_id)s
 and round_row.eligibility_area_code_value_id = area.eligibility_area_code_value_id
 and (round_row.opened_at at time zone 'Asia/Seoul')::date
     between periods.from_kst and periods.through_kst
group by area.eligibility_area_code_value_id, periods.period, periods.from_kst, periods.through_kst
"""


def fill_period_summary(cursor: Any, *, build_id: int, as_of: Any) -> None:
    """이 build의 회차 줄을 지역 × 고정 기간으로 세어 적재한다. 회차 줄을 다 넣은 같은 트랜잭션에서 부른다."""
    cursor.execute(
        ELIGIBILITY_AREA_PERIOD_SUMMARY_FILL_SQL, {"build_id": build_id, "as_of": as_of}
    )
