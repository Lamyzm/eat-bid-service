"""모듈 책임: 학습 맞춤 값 계산이 core·app·mart에서 읽는 것(지난 시장, 마감 전 대상 공고, 계산 대상 업체, 활성 모형)을 한 읽기 전용 스냅숏으로 모은다.

정의는 연구 채점대의 받기 질의(`stage1-harness/pull/pull_all`·`national-variants/pull_national`·`harness-v2/pull/pull_open`)와
`harness.data.build`를 그대로 옮긴다. 손으로 고쳐 "더 맞게" 만들지 않는다 — 다르면 운영 값이 연구 채점과 다른 계산이 된다(ADR 0076 결정 11).

- 지난 공고: 하한율(90·88)마다 최신 개정본(관측 번호 순, ADR 0065)을 고르고, 예정 ÷ 기초가 0.969~1.031인 것만 남긴다. 그중 투찰률
  0~200 투찰이 있는 개정본끼리 (관측, 개정본) 가장 큰 하나가 그 공고의 투찰·개찰 달·하한율이 되고, 특징은 투찰 유무와 무관하게
  (관측, 개정본) 가장 큰 개정본에서 읽는다. 투찰이 없는 공고도 공고로 남는다(지난 공고 특징으로 쓰인다).
- 연구는 개찰 시각 구간(달·열흘·하루)마다 받아 합쳤으므로 개찰 시각이 구간을 넘어 바뀐 공고는 구간마다 최신을 따로 골랐다. 여기서는
  창 전체에서 한 번 고른다. 두 정의는 개찰 시각이 구간을 넘어 바뀐 드문 공고에서만 갈리고, 운영의 "최신 개정본" 뜻에는 이쪽이 맞다.
- 대상 공고: 개정본 하나라도 마감이 기준 시각 뒤인 공고의 최신 개정본이 마감 전이고 기초금액이 있고 공고취소가 아니며 하한 90%인 것.
  예정가격은 개찰 뒤에만 알므로 거르지 않는다. 개찰 시각이 빈 공고는 빼지만(연구도 개찰 달을 아는 공고만 다룬다) 개찰 달은 묻지 않는다. 다음 달에
  개찰하는 공고도 지금 활성 모형으로 계산한다(ADR 0148 결정 2).
- 계산할 짝: 대상 공고마다 그 공고가 열리는 지역에 자리가 있는 업체만 고른다(`seat_target`, ADR 0156 결정 14). 아무 자리에도 열리지 않은 공고는 읽지
  않는다. 지난 공고는 자리와 상관없이 전국을 읽는다. 시장 집계와 업체의 기억이 모두 거기서 나온다.
"""

from __future__ import annotations

from array import array
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

import numpy as np

from eatbid.core.seat_area import NOTICE_AREA_ROLE, opens_in_seat
from eatbid.learned_pick.grid import FLOOR_RATE_PERCENT
from eatbid.learned_pick.market import AuctionInput, BidColumns
from eatbid.learned_pick.observable import CODE_COLUMNS
from eatbid.learned_pick.seat_target import SEAT_TARGETS_SELECT
from eatbid.learned_pick.target_notice import (
    TARGET_FLOOR_RATE,
    target_notice_predicate,
)
from eatbid.transaction_scope import require_idle

# 지난 공고의 하한율이다. 88% 공고도 읽는 이유는 같은 공고가 하한율을 바꿔 다시 나온 경우 더 나중 개정본이 88%면 그 공고는 90% 시장에서
# 빠져야 하기 때문이다(연구 `data.build`의 하한율 사이 중복 정리).
_PAST_FLOOR_RATES = ("90.000", "88.000")


class LearnedPickReadError(RuntimeError):
    """읽은 행이 계산의 전제(공고마다 한 줄, 아는 하한율)와 어긋난다. 추측으로 메우지 않고 멈춘다."""


def _codes_select(alias: str) -> str:
    # 역할마다 코드 오름차순으로 `;`를 이은 원문이다. 연구 `pull_all.codes`와 같은 글이다.
    return ",\n".join(
        f"""(select string_agg(v.code, ';' order by v.code)
           from core.auction_revision_code_value c
           join core.code_value v using (code_value_id)
          where c.auction_revision_id = {alias}.auction_revision_id and c.role = '{role}') as {role}"""
        for role in CODE_COLUMNS
    )


def _observable_select(alias: str) -> str:
    kst = f"{alias}.opened_at at time zone 'Asia/Seoul'"
    return f"""
       {alias}.auction_attempt_id, {alias}.auction_revision_id, {alias}.floor_rate, {alias}.base_amount,
       (extract(year from {kst})::int * 12 + extract(month from {kst})::int - 1) as month_index,
       to_char({alias}.announced_at at time zone 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI') as announced_kst,
       to_char({alias}.deadline_at at time zone 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI') as deadline_kst,
       to_char({alias}.opened_at at time zone 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI') as opened_kst,
       (select min(ao.organization_id) from core.auction_organization ao
         where ao.auction_revision_id = {alias}.auction_revision_id and ao.role = 'purchaser') as purchaser_organization_id,
       {_codes_select(alias)},
       ({alias}.source_category_label is not null) as has_category_label"""


# 하한율마다 최신 개정본 → 예정 ÷ 기초 거르기 → 투찰 개정본·특징 개정본을 공고마다 하나씩 고른다. 창의 끝을 두지 않는 이유는 연구가
# 받은 시각까지의 모든 개정본에서 (관측, 개정본) 최대를 골랐기 때문이다. 개찰 달 거르기는 고른 뒤에 한다.
_PAST_ROUNDS_SQL = f"""
with latest as (
  select distinct on (r.floor_rate, r.auction_attempt_id) r.*
    from core.auction_revision r
   where r.opened_at >= %(opened_from)s and r.planned_amount is not null and r.base_amount > 0
     and r.floor_rate in ({", ".join(_PAST_FLOOR_RATES)})
   order by r.floor_rate, r.auction_attempt_id, r.observation_id desc, r.auction_revision_id desc
),
ranged as (
  select * from latest where planned_amount / base_amount between 0.969 and 1.031
),
bid_pick as (
  select distinct on (l.auction_attempt_id) l.auction_attempt_id, l.auction_revision_id, l.floor_rate, l.opened_at
    from ranged l
   where exists (select 1 from core.bid_submission b
                  where b.auction_revision_id = l.auction_revision_id and b.bid_rate > 0 and b.bid_rate < 200)
   order by l.auction_attempt_id, l.observation_id desc, l.auction_revision_id desc
),
feature_pick as (
  select distinct on (l.auction_attempt_id) l.*
    from ranged l
   order by l.auction_attempt_id, l.observation_id desc, l.auction_revision_id desc
),
picked as (
  select f.*, b.auction_revision_id as bid_revision_id,
         coalesce(b.floor_rate, f.floor_rate) as round_floor_rate,
         coalesce(b.opened_at, f.opened_at) as round_opened_at
    from feature_pick f
    left join bid_pick b using (auction_attempt_id)
)
select {_observable_select("p")},
       p.bid_revision_id, p.round_floor_rate,
       (extract(year from p.round_opened_at at time zone 'Asia/Seoul')::int * 12
        + extract(month from p.round_opened_at at time zone 'Asia/Seoul')::int - 1) as round_month_index
  from picked p
 where p.round_floor_rate = {TARGET_FLOOR_RATE}
   and p.round_opened_at >= %(round_from)s and p.round_opened_at < %(round_before)s
 order by p.auction_attempt_id
"""

# 투찰 배수는 투찰률 ÷ 하한율 × 예정 ÷ 기초를 소수 여덟째 자리로 반올림한 값이다. numeric → float8은 PostgreSQL이 그 숫자의 글을
# strtod로 읽으므로 연구가 CSV 글을 float로 읽은 값과 비트까지 같다.
_BIDS_SQL = """
copy (
  select b.auction_revision_id, b.supplier_party_id,
         round((b.bid_rate / r.floor_rate) * (r.planned_amount / r.base_amount), 8)::float8 as floor_relative
    from core.bid_submission b
    join core.auction_revision r using (auction_revision_id)
   where b.auction_revision_id = any(%(revisions)s) and b.bid_rate > 0 and b.bid_rate < 200
) to stdout
"""

# 받은 투찰 줄 수를 같은 스냅숏의 서버 count와 견준다. 연구는 kubectl exec 출력이 조용히 잘려 구간마다 count와 대조했다. 클러스터 안
# 연결은 그렇게 잘리지 않으므로 구간으로 나누지는 않고, 대조만 같은 꼴로 남긴다(#255).
_BIDS_COUNT_SQL = """
select count(*)
  from core.bid_submission b
 where b.auction_revision_id = any(%(revisions)s) and b.bid_rate > 0 and b.bid_rate < 200
"""

_TARGETS_SQL = f"""
with seat_target as materialized ({SEAT_TARGETS_SELECT}),
cand as (
  select distinct r.auction_attempt_id from core.auction_revision r where r.deadline_at > %(as_of)s
),
latest as (
  select distinct on (r.auction_attempt_id) r.*
    from core.auction_revision r join cand c using (auction_attempt_id)
   order by r.auction_attempt_id, r.observation_id desc, r.auction_revision_id desc
)
select {_observable_select("l")}, seated.firms
  from latest l
 cross join lateral (
   select array_agg(distinct s.supplier_party_id) as firms
     from core.auction_revision_code_value c
     join core.code_value area using (code_value_id)
     join seat_target s on {opens_in_seat("area.code", "s.area_code")}
    where c.auction_revision_id = l.auction_revision_id and c.role = '{NOTICE_AREA_ROLE}'
 ) seated
 where l.deadline_at > %(as_of)s and {target_notice_predicate("l")}
   and seated.firms is not null
 order by l.auction_attempt_id
"""

# 앞 build가 값을 계산한 개정본들의 입력이다. 대상 공고와 같은 열을 같은 식으로 읽어야 "입력이 같다"가 뜻을 갖는다.
_REVISION_INPUTS_SQL = f"""
select {_observable_select("r")}
  from core.auction_revision r
 where r.auction_revision_id = any(%(revisions)s)
"""

# 값 계산 대상 업체는 이용권이 살아 있고 자리가 있는 계정에 등록된 업체 전부다(#827, ADR 0156 결정 14). 같은 업체가 두 계정에 등록돼 있어도 값은
# 업체 단위라 한 번만 계산한다. 이용권과 등록의 규칙은 `packages/db/src/schema/app/learned-pick-value-targets.ts`의 view가 소유한다.
_TARGET_FIRMS_SQL = f"""
select distinct supplier_party_id
  from ({SEAT_TARGETS_SELECT}) seat_target
 order by supplier_party_id
"""


@dataclass(frozen=True, slots=True)
class ActiveModel:
    build_id: int
    award_month_index: int
    weights: bytes
    weights_format: str
    model_sha256: str


_ACTIVE_MODEL_SQL = """
select m.build_id,
       (extract(year from m.award_month_kst)::int * 12 + extract(month from m.award_month_kst)::int - 1),
       m.weights, m.weights_format, m.model_sha256
  from mart.learned_pick_model m
  join mart.build b on b.build_id = m.build_id
 where b.mart_name = 'learned_pick_model' and b.status = 'active'
"""


@dataclass(frozen=True, slots=True)
class TargetNotice:
    """값을 만들 공고 하나와, 그 공고가 열리는 지역에 자리가 있는 업체들이다. 다른 업체의 값은 만들지 않는다."""

    auction: AuctionInput
    firms: frozenset[int]


@dataclass(frozen=True, slots=True)
class PastSnapshot:
    rounds: tuple[AuctionInput, ...]
    bids: BidColumns


def kst_month_start(month_index: int) -> str:
    """절대 달 번호의 KST 1일 0시를 PostgreSQL timestamptz 글로 낸다."""
    return f"{month_index // 12:04d}-{month_index % 12 + 1:02d}-01 00:00+09"


def _auction(
    row: Sequence[Any], *, month_index: int, floor: int, revision_id: int
) -> AuctionInput:
    (
        attempt_id,
        _revision,
        _floor,
        base_amount,
        _month,
        announced,
        deadline,
        opened,
        purchaser,
        *rest,
    ) = row
    codes = dict(zip(CODE_COLUMNS, rest[: len(CODE_COLUMNS)], strict=True))
    has_label = rest[len(CODE_COLUMNS)]
    return AuctionInput(
        attempt_id=int(attempt_id),
        revision_id=revision_id,
        month_index=month_index,
        floor_rate_percent=floor,
        base_amount=None if base_amount is None else Decimal(base_amount),
        purchaser_organization_id=-1 if purchaser is None else int(purchaser),
        announced_kst=announced,
        deadline_kst=deadline,
        opened_kst=opened,
        codes=codes,
        has_category_label=bool(has_label),
    )


def _floor_percent(value: Any) -> int:
    exact = Decimal(value)
    if exact != exact.to_integral_value():
        raise LearnedPickReadError(f"하한율이 정수 퍼센트가 아니다: {value}")
    return int(exact)


_OBSERVABLE_WIDTH = 9 + len(CODE_COLUMNS) + 1


def _read_past(cursor: Any, award_month_index: int, window_months: int) -> PastSnapshot:
    """개찰 달 M 앞 `window_months`달의 하한 90% 지난 공고와 그 투찰을 읽는다."""
    first = award_month_index - window_months
    cursor.execute(
        _PAST_ROUNDS_SQL,
        {
            # 한 달 앞까지 개정본을 본다. 개찰 시각이 창 앞으로 옮겨진 공고가 창 안의 옛 개정본으로 남지 않게 하려는 것이다.
            "opened_from": kst_month_start(first - 1),
            "round_from": kst_month_start(first),
            "round_before": kst_month_start(award_month_index),
        },
    )
    rounds: list[AuctionInput] = []
    bid_revisions: list[int] = []
    revision_attempt: dict[int, int] = {}
    for row in cursor.fetchall():
        observable = row[:_OBSERVABLE_WIDTH]
        bid_revision, round_floor, round_month = row[_OBSERVABLE_WIDTH:]
        revision_id = int(observable[1]) if bid_revision is None else int(bid_revision)
        auction = _auction(
            observable,
            month_index=int(round_month),
            floor=_floor_percent(round_floor),
            revision_id=revision_id,
        )
        rounds.append(auction)
        if bid_revision is not None:
            bid_revisions.append(int(bid_revision))
            revision_attempt[int(bid_revision)] = auction.attempt_id
    attempts = array("q")
    parties = array("q")
    values = array("d")
    if bid_revisions:
        with cursor.copy(_BIDS_SQL, {"revisions": bid_revisions}) as copy:
            copy.set_types(["int8", "int8", "float8"])
            for revision, party, value in copy.rows():
                attempts.append(revision_attempt[int(revision)])
                parties.append(-1 if party is None else int(party))
                values.append(value)
        cursor.execute(_BIDS_COUNT_SQL, {"revisions": bid_revisions})
        counted = cursor.fetchone()
        if counted is None or int(counted[0]) != len(values):
            raise LearnedPickReadError(
                f"투찰 줄을 {len(values)}개 받았는데 서버 count는 {None if counted is None else counted[0]}개다"
            )
    bids = BidColumns(
        attempt_id=np.frombuffer(attempts, dtype=np.int64).copy(),
        supplier_party_id=np.frombuffer(parties, dtype=np.int64).copy(),
        floor_relative=np.frombuffer(values, dtype=np.float64).copy(),
    )
    return PastSnapshot(rounds=tuple(rounds), bids=bids)


def _read_targets(cursor: Any, as_of: datetime) -> tuple[TargetNotice, ...]:
    cursor.execute(_TARGETS_SQL, {"as_of": as_of})
    return tuple(
        TargetNotice(
            auction=_revision_input(row), firms=frozenset(int(firm) for firm in row[-1])
        )
        for row in cursor.fetchall()
    )


def read_target_notices(
    connection: Any, *, as_of: datetime
) -> tuple[TargetNotice, ...]:
    """지난 시장 없이 대상 공고만 읽는다. 값 회차가 새로 만들 줄이 있는지 묻는 데 쓴다.

    계산은 이 결과를 쓰지 않는다. 지난 시장과 같은 스냅숏에서 읽어야 해서 `read_value_inputs`가 다시 읽는다.
    """
    require_idle(
        connection,
        message="learned pick target notice read requires an idle connection",
        error_type=LearnedPickReadScopeError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        return _read_targets(cursor, as_of)


def _revision_input(row: Sequence[Any]) -> AuctionInput:
    return _auction(
        row,
        month_index=int(row[4]),
        floor=_floor_percent(row[2]),
        revision_id=int(row[1]),
    )


def read_revision_inputs(
    cursor: Any, revision_ids: Sequence[int]
) -> dict[int, AuctionInput]:
    """개정본 번호마다의 관측 열이다. 대상 공고로 읽었을 때와 같은 꼴이라 그대로 견줄 수 있다."""
    cursor.execute(_REVISION_INPUTS_SQL, {"revisions": list(revision_ids)})
    return {int(row[1]): _revision_input(row) for row in cursor.fetchall()}


@dataclass(frozen=True, slots=True)
class ValueInputs:
    """값 build 하나가 읽은 것 전부다. 한 읽기 전용 스냅숏에서 읽었으므로 서로 같은 시점의 사실이다."""

    past: PastSnapshot
    targets: tuple[TargetNotice, ...]


@dataclass(frozen=True, slots=True)
class ValueTargets:
    """값을 만들지 말지 정하는 작은 사실들이다. 무거운 core 읽기 전에 따로 읽는다."""

    model: ActiveModel | None
    # 계산 대상 업체다(이용권과 자리가 있는 계정에 등록된 업체, 오름차순).
    target_firms: tuple[int, ...]


class LearnedPickReadScopeError(RuntimeError):
    """읽기 전용 스냅숏을 열려는데 연결에 이미 트랜잭션이 있다(ADR 0059)."""


def read_value_targets(connection: Any) -> ValueTargets:
    require_idle(
        connection,
        message="learned pick target read requires an idle connection",
        error_type=LearnedPickReadScopeError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        cursor.execute(_ACTIVE_MODEL_SQL)
        models = cursor.fetchall()
        cursor.execute(_TARGET_FIRMS_SQL)
        firms = tuple(int(row[0]) for row in cursor.fetchall())
    if len(models) > 1:
        raise LearnedPickReadError(
            "활성 모형 build가 둘 이상이다 — mart.build 활성 유일성이 깨졌다"
        )
    model = None
    if models:
        build_id, month_index, weights, weights_format, sha = models[0]
        model = ActiveModel(
            build_id=int(build_id),
            award_month_index=int(month_index),
            weights=bytes(weights),
            weights_format=str(weights_format),
            model_sha256=str(sha).strip(),
        )
    return ValueTargets(model=model, target_firms=firms)


def read_value_inputs(
    connection: Any, *, as_of: datetime, award_month_index: int, window_months: int
) -> ValueInputs:
    """지난 시장과 대상 공고를 한 반복 가능 읽기 스냅숏에서 읽는다. 쓰지 않는다.

    두 읽기가 다른 시점을 보면 대상 공고의 시장 집계(예상 참여 수 등)가 그 공고와 다른 시점의 사실로 계산된다.
    """
    require_idle(
        connection,
        message="learned pick core read requires an idle connection",
        error_type=LearnedPickReadScopeError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction isolation level repeatable read, read only")
        past = _read_past(cursor, award_month_index, window_months)
        targets = _read_targets(cursor, as_of)
    if len({auction.attempt_id for auction in past.rounds}) != len(past.rounds):
        raise LearnedPickReadError("지난 공고 하나가 두 줄로 읽혔다")
    if any(auction.floor_rate_percent != FLOOR_RATE_PERCENT for auction in past.rounds):
        raise LearnedPickReadError("하한 90%가 아닌 지난 공고가 섞였다")
    return ValueInputs(past=past, targets=targets)
