"""모듈 책임: 업체 재생 성적이 app·mart·core에서 읽는 것(대기 줄 판정 재료, 개찰 달별 보관 모형, 재생 공고의 예정가격 비율·기초금액)을 읽기 전용으로 모은다.

대기 줄 판정은 이 모듈의 `pending_work` 하나가 정한다. 서버의 상태 판정(`administer-value-check.ts`)과 같은 규칙이다:
활성 성적의 끝 달이 지난 달이고 K2 모형이 없던 달에 모형이 새로 생기지 않았으면 끝, 같은 끝 달로 마지막 계산 build가 실패했으면 다시
집지 않음, 그 밖(한 번도 안 집음, 달이 넘어감, 보관 모형이 뒤에 들어옴, 계산하다 죽은 build)은 대기다.
계산하다 죽은 build를 대기로 보는 까닭은 이 예약이 mart mutex를 잡고 돌기 때문이다 — 회차가 시작할 때 `building`인 성적 build는 앞
회차가 끝내지 못하고 죽은 것뿐이다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from eatbid.transaction_scope import require_idle
from eatbid.value_check.replay import REPLAY_RULE_VERSION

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

# 업체마다 그 업체를 새로 계산하려던 가장 늦은 build의 상태·끝 달·시작 시각이다. 옮겨 온 줄(계산한 build가 자기가 아닌 줄)은 계산이 아니다.
_LAST_RUN_SQL = """
select distinct on (t.supplier_party_id) t.supplier_party_id, b.status, t.to_month_kst, b.started_at, t.from_month_kst
  from mart.value_model_score_target t
  join mart.build b on b.build_id = t.build_id
 where t.computed_in_build_id = t.build_id
 order by t.supplier_party_id, t.build_id desc
"""

# 활성 성적에서 K2가 `no-model`로 남은 업체·달이다. 그 달 모형이 뒤에 보관되면(`value-check-model-archive`) 그 업체를 다시 매긴다.
_NO_MODEL_MONTHS_SQL = """
select supplier_party_id, award_month_kst
  from mart.value_model_score
 where build_id = %s and model_id = 'k2' and outcome = 'no-model'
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


@dataclass(frozen=True, slots=True)
class CheckTarget:
    """성적을 매길 업체 하나다. 두 시각은 그 업체를 대상으로 만든 사건(확인 대상 넣기, 값 받기 시작) 중 가장 이른·늦은 시각이다."""

    supplier_party_id: int
    first_since: datetime
    last_since: datetime
    # 재생할 끝난 달 수(12·24·36)다.
    months: int = 12


@dataclass(frozen=True, slots=True)
class ScoreTargetRow:
    supplier_party_id: int
    computed_in_build_id: int
    to_month: date
    from_month: date | None = None
    # 이 업체 성적을 계산한 재생 규칙 판이다.
    rule_version: str = REPLAY_RULE_VERSION


@dataclass(frozen=True, slots=True)
class LastRun:
    status: str
    to_month: date
    started_at: datetime
    from_month: date | None = None


@dataclass(frozen=True, slots=True)
class CheckState:
    """대기 줄을 고르는 재료다. 한 읽기 transaction에서 읽었다."""

    targets: tuple[CheckTarget, ...]
    active_build_id: int | None
    active_rows: tuple[ScoreTargetRow, ...]
    last_runs: dict[int, LastRun]
    # 업체마다 활성 성적에서 K2 모형이 없던 달 가운데 지금은 모형이 있는 달이다. 비어 있지 않으면 그 업체를 다시 매긴다.
    newly_modeled: dict[int, frozenset[date]] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class PendingWork:
    """이번 회차가 할 일이다. 새로 계산할 업체는 많아야 하나이고, 성적에서 뺄 업체는 여럿일 수 있다."""

    compute: CheckTarget | None
    keep: tuple[ScoreTargetRow, ...]
    dropped: tuple[int, ...]

    @property
    def is_empty(self) -> bool:
        return self.compute is None and not self.dropped


def first_month_of(last_month: date, months: int) -> date:
    """끝 달을 포함해 `months`달을 거슬러 간 첫 달(1일)이다."""
    index = last_month.year * 12 + last_month.month - 1 - (months - 1)
    return date(index // 12, index % 12 + 1, 1)


def _covers(
    from_month: date | None, to_month: date, last_month: date, first_month: date
) -> bool:
    return to_month >= last_month and (from_month is None or from_month <= first_month)


def _due(target: CheckTarget, state: CheckState, last_month: date) -> bool:
    """이 업체를 이번 회차에 계산해야 하나. 성적이 없거나 끝 달이 지난 달보다 앞서면(달이 넘어감), 또는 지금과 다른 재생 규칙 판으로
    계산했으면(#1061) 계산한다 — 판이 다른 성적을 같은 판인 양 남기지 않는다(AGENTS 7).

    운영자가 더 긴 기간을 고르면(첫 달이 활성 성적의 첫 달보다 앞서면) 그 기간으로 다시 계산한다(#1041). 짧은 기간을 고른 것은 다시
    계산하지 않는다 — 긴 성적이 짧은 기간을 이미 담고 있다.

    같은 끝 달로 계산하다 실패했으면 다시 집지 않는다 — 실패가 회차마다 mutex를 붙잡지 않게 하려는 것이다. 다음 달로 넘어가거나 그 실패 뒤에
    운영자가 다시 넣으면(늦은 시각이 실패 시작보다 뒤) 다시 집는다(ADR 0114 결정 5, ADR 0123 결정 3).
    """
    current = next(
        (
            row
            for row in state.active_rows
            if row.supplier_party_id == target.supplier_party_id
        ),
        None,
    )
    first_month = first_month_of(last_month, target.months)
    if (
        current is not None
        and _covers(current.from_month, current.to_month, last_month, first_month)
        and current.rule_version == REPLAY_RULE_VERSION
        and not state.newly_modeled.get(target.supplier_party_id)
    ):
        return False
    last = state.last_runs.get(target.supplier_party_id)
    return not (
        last is not None
        and last.status == "failed"
        and _covers(last.from_month, last.to_month, last_month, first_month)
        and last.started_at >= target.last_since
    )


def pending_work(state: CheckState, last_month: date) -> PendingWork:
    """가장 먼저 들어온 계산할 업체 하나를 고르고, 활성 성적에서 옮길 줄과 뺄 줄을 가른다."""
    active_ids = {target.supplier_party_id for target in state.targets}
    compute = next((t for t in state.targets if _due(t, state, last_month)), None)
    computing = None if compute is None else compute.supplier_party_id
    keep = tuple(
        row
        for row in state.active_rows
        if row.supplier_party_id in active_ids and row.supplier_party_id != computing
    )
    dropped = tuple(
        row.supplier_party_id
        for row in state.active_rows
        if row.supplier_party_id not in active_ids
    )
    return PendingWork(compute=compute, keep=keep, dropped=dropped)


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
        cursor.execute(_LAST_RUN_SQL)
        last = {
            int(r[0]): LastRun(
                status=str(r[1]), to_month=r[2], started_at=r[3], from_month=r[4]
            )
            for r in cursor.fetchall()
        }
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
