"""모듈 책임: 업체 재생 성적의 대기 줄 판정(이번 회차에 계산할 업체, 옮길 줄, 뺄 줄, 실패 뒤 다시 할지)을 순수 규칙으로 소유한다.

서버의 상태 판정(`administer-value-check.ts`)과 같은 규칙이다: 활성 성적의 끝 달이 지난 달이고 K2 모형이 없던 달에 모형이 새로 생기지
않았으면 끝이고, 그 밖(한 번도 안 집음, 달이 넘어감, 보관 모형이 뒤에 들어옴, 계산하다 죽은 build)은 대기다. 재생 규칙 판이 다르거나 값 목록이
빠진 성적을 다시 계산하는 것은 여기서만 정한다. 다시 계산하는 동안에도 앞 성적이 그대로 보이므로 화면의 상태로는 끝이다.
계산하다 죽은 build를 대기로 보는 까닭은 이 예약이 mart mutex를 잡고 돌기 때문이다 — 회차가 시작할 때 `building`인 성적 build는 앞
회차가 끝내지 못하고 죽은 것뿐이다.

실패한 계산을 다시 할지는 원인이 정한다(ADR 0123 2026-12-24 보완, #1308). DB 연결 끊김 같은 일시 오류는 코드를 고치지 않아도 풀리므로
`MAX_TRANSIENT_ATTEMPTS`번까지 계산하고, 계산 오류는 같은 입력이면 또 실패하므로 같은 달에 되풀이하지 않는다.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime

from eatbid.failures.categories import TRANSIENT_NETWORK
from eatbid.value_check.replay import REPLAY_RULE_VERSION

# 일시 오류로 실패한 계산을 처음까지 합쳐 몇 번 하나. 예약이 5분마다라 세 번이면 짧은 끊김은 넘기고, 넘게 이어지는 장애가 회차마다 mart
# mutex를 몇 분씩 붙잡지는 않는다.
MAX_TRANSIENT_ATTEMPTS = 3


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
    failure_category: str | None = None
    # 이 실행까지 끊기지 않고 이어진, 같은 재생 달의 일시 오류 실행들의 시작 시각이다. 성공이나 계산 오류가 끼면 새로 센다.
    transient_failures: tuple[datetime, ...] = ()


@dataclass(frozen=True, slots=True)
class CheckState:
    """대기 줄을 고르는 재료다. 한 읽기 transaction에서 읽었다."""

    targets: tuple[CheckTarget, ...]
    active_build_id: int | None
    active_rows: tuple[ScoreTargetRow, ...]
    last_runs: dict[int, LastRun]
    # 업체마다 활성 성적에서 K2 모형이 없던 달 가운데 지금은 모형이 있는 달이다. 비어 있지 않으면 그 업체를 다시 매긴다.
    newly_modeled: dict[int, frozenset[date]] = field(default_factory=dict)
    # 활성 성적에 값 목록이 없는 K2 공고 줄이 있는 업체다. 판만 보고는 모두 찾지 못한다. 앞 버전으로 롤백한 동안 다른 업체를 계산한 회차가 이 업체의
    # 줄을 목록 없이 옮기면, 계산한 build의 판은 지금 판인데 목록만 빠진다.
    without_tickets: frozenset[int] = frozenset()
    # 활성 build 뒤에 실패한 성적 build 가운데 가장 늦은 것이다. 새 build의 키에 실어 실패한 build와 같은 키가 다시 나오지 않게 한다.
    last_failed_build_id: int | None = None
    # 활성 build 뒤에 실패한, 새로 계산할 업체 없이 빼기만 하던 build들의 실패 분류다. 성적이 새로 활성화되면 비워진다.
    drop_failures: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class PendingWork:
    """이번 회차가 할 일이다. 새로 계산할 업체는 많아야 하나이고, 성적에서 뺄 업체는 여럿일 수 있다."""

    compute: CheckTarget | None
    keep: tuple[ScoreTargetRow, ...]
    dropped: tuple[int, ...]
    # 빼기만 하는 회차를 더 되풀이하지 않는다. 다음에 어떤 업체든 계산하는 회차가 뺄 줄도 함께 뺀다.
    drop_blocked: bool = False

    @property
    def is_empty(self) -> bool:
        return self.compute is None and (not self.dropped or self.drop_blocked)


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
    계산했으면(#1061) 계산한다 — 판이 다른 성적을 같은 판인 양 남기지 않는다(AGENTS 7). 판이 같아도 K2 줄에 값 목록이 빠져 있으면
    다시 계산한다(#1571).

    운영자가 더 긴 기간을 고르면(첫 달이 활성 성적의 첫 달보다 앞서면) 그 기간으로 다시 계산한다(#1041). 짧은 기간을 고른 것은 다시
    계산하지 않는다 — 긴 성적이 짧은 기간을 이미 담고 있다.

    같은 끝 달로 계산하다 실패했으면 원인을 본다. 일시 오류면 정한 횟수까지 다시 계산하고, 그 밖에는 다시 집지 않는다 — 고쳐지지 않은
    실패가 회차마다 mutex를 붙잡지 않게 하려는 것이다. 다음 달로 넘어가거나 그 실패 뒤에 운영자가 다시 넣으면(늦은 시각이 실패 시작보다
    뒤) 다시 집는다(ADR 0114 결정 5, ADR 0123 결정 3).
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
        and target.supplier_party_id not in state.without_tickets
    ):
        return False
    last = state.last_runs.get(target.supplier_party_id)
    if (
        last is None
        or last.status != "failed"
        or not _covers(last.from_month, last.to_month, last_month, first_month)
        or last.started_at < target.last_since
    ):
        return True
    if last.failure_category != TRANSIENT_NETWORK:
        return False
    attempts = sum(1 for at in last.transient_failures if at >= target.last_since)
    return attempts < MAX_TRANSIENT_ATTEMPTS


def _drop_blocked(failures: tuple[str, ...]) -> bool:
    """빼기만 하는 회차를 그만둘까. 계산과 같은 규칙이다 — 일시 오류만 정한 횟수까지 다시 한다."""
    return len(failures) >= MAX_TRANSIENT_ATTEMPTS or any(
        category != TRANSIENT_NETWORK for category in failures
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
    return PendingWork(
        compute=compute,
        keep=keep,
        dropped=dropped,
        drop_blocked=_drop_blocked(state.drop_failures),
    )
