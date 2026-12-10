"""모듈 책임: 확인 대상 재생이 app·mart·core에서 읽는 것(대기 줄 판정 재료, 개찰 달별 보관 모형, 재생 공고의 예정가격 비율·기초금액)을 읽기 전용으로 모은다.

대기 줄 판정은 이 모듈의 `pending_work` 하나가 정한다. 서버의 상태 판정(`administer-value-check.ts`)과 같은 규칙이다:
활성 성적에 줄이 있으면 끝, 마지막 계산 build가 실패했으면 다시 집지 않음, 그 밖(한 번도 안 집음, 계산하다 죽은 build)은 대기다.
계산하다 죽은 build를 대기로 보는 까닭은 이 예약이 mart mutex를 잡고 돌기 때문이다 — 회차가 시작할 때 `building`인 성적 build는 앞
회차가 끝내지 못하고 죽은 것뿐이다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

from eatbid.transaction_scope import require_idle

_ACTIVE_TARGETS_SQL = """
select value_check_target_id, supplier_party_id, added_at
  from app.value_check_target
 where removed_at is null
 order by added_at, value_check_target_id
"""

_ACTIVE_SCORE_BUILD_SQL = """
select b.build_id
  from mart.build b
 where b.mart_name = 'value_model_score' and b.status = 'active'
"""

_SCORE_TARGETS_SQL = """
select value_check_target_id, supplier_party_id, computed_in_build_id
  from mart.value_model_score_target
 where build_id = %s
 order by value_check_target_id
"""

# 확인 대상마다 그 대상을 새로 계산하려던 가장 늦은 build의 상태다. 옮겨 온 줄(계산한 build가 자기가 아닌 줄)은 계산이 아니다.
_LAST_RUN_SQL = """
select distinct on (t.value_check_target_id) t.value_check_target_id, b.status
  from mart.value_model_score_target t
  join mart.build b on b.build_id = t.build_id
 where t.computed_in_build_id = t.build_id
 order by t.value_check_target_id, t.build_id desc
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
    value_check_target_id: int
    supplier_party_id: int
    added_at: datetime


@dataclass(frozen=True, slots=True)
class ScoreTargetRow:
    value_check_target_id: int
    supplier_party_id: int
    computed_in_build_id: int


@dataclass(frozen=True, slots=True)
class CheckState:
    """대기 줄을 고르는 재료다. 한 읽기 transaction에서 읽었다."""

    targets: tuple[CheckTarget, ...]
    active_build_id: int | None
    active_rows: tuple[ScoreTargetRow, ...]
    last_run_status: dict[int, str]


@dataclass(frozen=True, slots=True)
class PendingWork:
    """이번 회차가 할 일이다. 새로 계산할 대상은 많아야 하나이고, 성적에서 뺄 대상은 여럿일 수 있다."""

    compute: CheckTarget | None
    keep: tuple[ScoreTargetRow, ...]
    dropped: tuple[int, ...]

    @property
    def is_empty(self) -> bool:
        return self.compute is None and not self.dropped


def pending_work(state: CheckState) -> PendingWork:
    """가장 먼저 넣은 대기 줄 하나를 고르고, 활성 성적에서 옮길 줄과 뺄 줄을 가른다."""
    active_ids = {target.value_check_target_id for target in state.targets}
    in_score = {row.value_check_target_id for row in state.active_rows}
    compute = next(
        (
            target
            for target in state.targets
            if target.value_check_target_id not in in_score
            and state.last_run_status.get(target.value_check_target_id) != "failed"
        ),
        None,
    )
    keep = tuple(
        row for row in state.active_rows if row.value_check_target_id in active_ids
    )
    dropped = tuple(
        row.value_check_target_id
        for row in state.active_rows
        if row.value_check_target_id not in active_ids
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
            CheckTarget(int(row[0]), int(row[1]), row[2]) for row in cursor.fetchall()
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
                ScoreTargetRow(int(r[0]), int(r[1]), int(r[2]))
                for r in cursor.fetchall()
            )
        cursor.execute(_LAST_RUN_SQL)
        last = {int(r[0]): str(r[1]) for r in cursor.fetchall()}
    return CheckState(
        targets=targets, active_build_id=active, active_rows=rows, last_run_status=last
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
