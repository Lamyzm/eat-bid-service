"""모듈 책임: 업체 재생 성적이 app·mart·core에서 읽는 것(대기 줄 판정 재료, 개찰 달별 보관 모형, 재생 공고의 예정가격 비율·기초금액)을 읽기 전용으로 모은다.

읽은 것으로 할 일을 정하는 규칙은 `pending.py`가 소유한다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Any

from eatbid.failures.categories import TRANSIENT_NETWORK
from eatbid.transaction_scope import require_idle
from eatbid.value_check.pending import (
    CheckState,
    CheckTarget,
    LastRun,
    ScoreTargetRow,
)

# 성적을 매길 업체다. 운영자가 넣은 확인 대상과 값을 받는 등록 업체(`app.learned_pick_value_target`)의 합이다(ADR 0123 결정 2).
# 같은 업체가 둘 다에 있어도 한 줄이다. `first_since`는 줄 세우기(먼저 들어온 업체부터), `last_since`는 실패 뒤 다시 집기의 기준이다.
# 재생 달 수는 두 갈래 가운데 긴 쪽이다 — 값 받는 업체는 선정(최근 6달)에 1년이면 되고, 운영자는 영업 상담에서 2·3년을 고를 수 있다(#1041).
_ACTIVE_TARGETS_SQL = """
select supplier_party_id, min(since), max(since), max(period_months)
  from (select supplier_party_id, added_at as since, period_months
          from app.value_check_target
         where removed_at is null
        union all
        select supplier_party_id, target_since, 12
          from app.learned_pick_value_target) target
 group by supplier_party_id
 order by 2, 1
"""

_ACTIVE_SCORE_BUILD_SQL = """
select b.build_id
  from mart.build b
 where b.mart_name = 'value_model_score' and b.status = 'active'
"""

# 계산한 build의 판 머리(`vcr3-…`의 `vcr3`)를 함께 읽는다. 재생 규칙이 바뀌면 그 판으로 계산한 업체를 다시 매긴다.
_SCORE_TARGETS_SQL = """
select t.supplier_party_id, t.computed_in_build_id, t.to_month_kst, t.from_month_kst, split_part(b.calc_version, '-', 1)
  from mart.value_model_score_target t
  join mart.build b on b.build_id = t.computed_in_build_id
 where t.build_id = %s
 order by t.supplier_party_id
"""

# 업체마다 그 업체를 새로 계산하려던 가장 늦은 build의 상태·끝 달·시작 시각·실패 분류다. 옮겨 온 줄(계산한 build가 자기가 아닌 줄)은
# 계산이 아니다. 마지막 열은 그 build까지 끊기지 않고 이어진, 같은 재생 달의 일시 오류 실행들의 시작 시각이다.
# 결과를 못 남기고 죽은 `building`은 성공도 계산 오류도 아니므로 이어짐을 끊지 않는다.
_LAST_RUN_SQL = """
with run as (
  select t.supplier_party_id, t.build_id, b.status, t.to_month_kst, b.started_at, t.from_month_kst, b.failure_category,
         (b.status = 'failed' and b.failure_category = %(transient)s) as is_transient
    from mart.value_model_score_target t
    join mart.build b on b.build_id = t.build_id
   where t.computed_in_build_id = t.build_id
)
select distinct on (run.supplier_party_id) run.supplier_party_id, run.status, run.to_month_kst, run.started_at,
       run.from_month_kst, run.failure_category,
       array(select streak.started_at
               from run streak
              where streak.supplier_party_id = run.supplier_party_id
                and streak.is_transient
                and streak.to_month_kst = run.to_month_kst
                and streak.from_month_kst = run.from_month_kst
                and streak.build_id > coalesce((select max(other.build_id) from run other
                                                 where other.supplier_party_id = run.supplier_party_id
                                                   and not other.is_transient and other.status <> 'building'), 0)
              order by streak.build_id)
  from run
 order by run.supplier_party_id, run.build_id desc
"""

# 활성 build 뒤에 실패한 성적 build다. 스스로 계산한 대상 줄이 없는 build는 빼기만 하던 회차다 — 계산할 대상 줄은 build를 여는
# transaction이 함께 넣으므로 실패해도 남는다. 옮겨 온 줄은 채움 뒤에 실패한 빼기 회차에도 있으므로 세지 않는다.
_FAILED_SINCE_ACTIVE_SQL = """
select b.build_id, b.failure_category,
       not exists (select 1 from mart.value_model_score_target t where t.build_id = b.build_id and t.computed_in_build_id = b.build_id)
  from mart.build b
 where b.mart_name = 'value_model_score' and b.status = 'failed' and b.build_id > %s
 order by b.build_id
"""

# 활성 성적에서 K2가 `no-model`로 남은 업체·달이다. 그 달 모형이 뒤에 보관되면(`value-check-model-archive`) 그 업체를 다시 매긴다.
_NO_MODEL_MONTHS_SQL = """
select supplier_party_id, award_month_kst
  from mart.value_model_score
 where build_id = %s and model_id = 'k2' and outcome = 'no-model'
"""

# 활성 성적에 값 목록이 없는 K2 공고 줄이 있는 업체다. 활성 성적이 없어도 부른다 — 배포에서 이 이미지는 마이그레이션보다 먼저 서고, 그때는 열이
# 없어 여기서 멈춘다. 원장에 아무것도 남기지 않으므로 다음 회차가 이어서 계산한다. 채움에서야 실패하면 그 업체의 계산 오류로 남아 같은 달에 다시
# 계산하지 않는다(`pending._due`).
_WITHOUT_TICKETS_SQL = """
select distinct supplier_party_id
  from mart.value_model_score_round
 where build_id = %s and model_id = 'k2' and ticket_multiples is null
"""

# 재생이 읽을 수 있는 K2 모형이 있는 개찰 달이다(`_MODELS_SQL`과 같은 build 상태).
_MODEL_MONTHS_SQL = """
select distinct m.award_month_kst
  from mart.learned_pick_model m
  join mart.build b on b.build_id = m.build_id
 where b.mart_name = 'learned_pick_model' and b.status in ('active', 'verified', 'superseded')
"""

# 개찰 달마다 K2 모형 한 벌이다. 활성 모형(지금 달), 보관 import로 검증까지만 한 모형(지난 달), 물린 모형이 모두 후보다. 같은 달에
# 둘 이상이면 가장 늦은 build다 — 다시 올린 모형이 앞 것을 대신한다.
_MODELS_SQL = """
select distinct on (m.award_month_kst) m.build_id,
       (extract(year from m.award_month_kst)::int * 12 + extract(month from m.award_month_kst)::int - 1),
       m.weights, m.weights_format, m.model_sha256
  from mart.learned_pick_model m
  join mart.build b on b.build_id = m.build_id
 where b.mart_name = 'learned_pick_model' and b.status in ('active', 'verified', 'superseded')
   and m.award_month_kst >= %(first)s and m.award_month_kst <= %(last)s
 order by m.award_month_kst, m.build_id desc
"""

# 재생 공고의 실제 예정가격 비율과 금액 계산의 기초금액이다. 투찰 배수를 만든 개정본(투찰 개정본)에서 읽는다 — 배수가 그 개정본의
# 예정 ÷ 기초로 만들어졌으므로 같은 개정본이어야 같은 축이다.
_REVISION_PRICES_SQL = """
select auction_revision_id, planned_amount, base_amount
  from core.auction_revision
 where auction_revision_id = any(%(revisions)s)
"""


class ValueCheckReadError(RuntimeError):
    """읽은 행이 재생의 전제(활성 build 하나, 아는 개정본)와 어긋난다. 추측으로 메우지 않고 멈춘다."""


def read_check_state(connection: Any) -> CheckState:
    require_idle(
        connection,
        message="value check state read requires an idle connection",
        error_type=ValueCheckReadError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        cursor.execute(_ACTIVE_TARGETS_SQL)
        targets = tuple(
            CheckTarget(int(row[0]), row[1], row[2], int(row[3]))
            for row in cursor.fetchall()
        )
        cursor.execute(_ACTIVE_SCORE_BUILD_SQL)
        builds = [int(row[0]) for row in cursor.fetchall()]
        if len(builds) > 1:
            raise ValueCheckReadError(
                "활성 성적 build가 둘 이상이다 — mart.build 활성 유일성이 깨졌다"
            )
        active = builds[0] if builds else None
        rows: tuple[ScoreTargetRow, ...] = ()
        if active is not None:
            cursor.execute(_SCORE_TARGETS_SQL, (active,))
            rows = tuple(
                ScoreTargetRow(int(r[0]), int(r[1]), r[2], r[3], str(r[4]))
                for r in cursor.fetchall()
            )
        cursor.execute(_FAILED_SINCE_ACTIVE_SQL, (active or 0,))
        failed = cursor.fetchall()
        cursor.execute(_LAST_RUN_SQL, {"transient": TRANSIENT_NETWORK})
        last = {
            int(r[0]): LastRun(
                status=str(r[1]),
                to_month=r[2],
                started_at=r[3],
                from_month=r[4],
                failure_category=r[5],
                transient_failures=tuple(r[6]),
            )
            for r in cursor.fetchall()
        }
        cursor.execute(_WITHOUT_TICKETS_SQL, (active or 0,))
        without_tickets = frozenset(int(r[0]) for r in cursor.fetchall())
        newly: dict[int, frozenset[date]] = {}
        if active is not None:
            cursor.execute(_MODEL_MONTHS_SQL)
            modeled = {r[0] for r in cursor.fetchall()}
            cursor.execute(_NO_MODEL_MONTHS_SQL, (active,))
            gaps: dict[int, set[date]] = {}
            for party, month in cursor.fetchall():
                if month in modeled:
                    gaps.setdefault(int(party), set()).add(month)
            newly = {party: frozenset(months) for party, months in gaps.items()}
    return CheckState(
        targets=targets,
        active_build_id=active,
        active_rows=rows,
        last_runs=last,
        newly_modeled=newly,
        without_tickets=without_tickets,
        last_failed_build_id=int(failed[-1][0]) if failed else None,
        drop_failures=tuple(str(r[1]) for r in failed if r[2]),
    )


@dataclass(frozen=True, slots=True)
class ArchivedModel:
    build_id: int
    award_month_index: int
    weights: bytes
    weights_format: str
    model_sha256: str


def _month_first_day(month_index: int) -> str:
    return f"{month_index // 12:04d}-{month_index % 12 + 1:02d}-01"


def read_models(
    connection: Any, first_month: int, last_month: int
) -> dict[int, ArchivedModel]:
    """개찰 달 번호 → 그 달 모형이다. 없는 달은 빠진다(그 달 K2는 `no-model`)."""
    require_idle(
        connection,
        message="value check model read requires an idle connection",
        error_type=ValueCheckReadError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        cursor.execute(
            _MODELS_SQL,
            {
                "first": _month_first_day(first_month),
                "last": _month_first_day(last_month),
            },
        )
        found = cursor.fetchall()
    return {
        int(row[1]): ArchivedModel(
            build_id=int(row[0]),
            award_month_index=int(row[1]),
            weights=bytes(row[2]),
            weights_format=str(row[3]),
            model_sha256=str(row[4]).strip(),
        )
        for row in found
    }


@dataclass(frozen=True, slots=True)
class RevisionPrice:
    planned_ratio: Decimal
    base_amount: Decimal


def read_revision_prices(
    connection: Any, revision_ids: Sequence[int]
) -> dict[int, RevisionPrice]:
    """개정본마다 예정 ÷ 기초와 기초금액이다. 하나라도 없으면 멈춘다 — 재생 낙찰을 그 공고만 빼고 셀 수 없다."""
    if not revision_ids:
        return {}
    require_idle(
        connection,
        message="value check price read requires an idle connection",
        error_type=ValueCheckReadError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        cursor.execute(_REVISION_PRICES_SQL, {"revisions": list(revision_ids)})
        found = cursor.fetchall()
    prices: dict[int, RevisionPrice] = {}
    for revision, planned, base in found:
        if planned is None or base is None or Decimal(base) <= 0:
            raise ValueCheckReadError(
                f"개정본 {revision}의 예정가격 또는 기초금액이 없다"
            )
        prices[int(revision)] = RevisionPrice(
            planned_ratio=Decimal(planned) / Decimal(base),
            base_amount=Decimal(base),
        )
    missing = set(revision_ids) - set(prices)
    if missing:
        raise ValueCheckReadError(
            f"개정본 {sorted(missing)[:5]}을 core에서 찾지 못했다"
        )
    return prices
