"""모듈 책임: 감시 회차 하나(ADR 0115 결정 3)의 순서 — 정리 → 멈춤·보류·물러서기 판정 → discover → capture → normalize →
실패 수 → validate → project → 회차 기록 — 와 실패 판정을 소유한다. 단계의 실제 일은 정시 수집과 같은 application 명령이 한다.

왜 단계를 Argo가 아니라 한 프로세스가 잇나: 감시 회차는 2분마다 돌아 하루 720번이다. 단계마다 파드를 띄우면 파드 생성 비용이
회차 길이를 넘는다. 대신 각 단계는 정시 수집 DAG가 부르는 것과 같은 명령이고(`WatchStages`의 구현이 `run_command`로 부른다),
단계 경계마다 연결이 비었는지 그 경계가 본다 — 읽기가 남긴 거래가 뒤 쓰기를 삼킨 2026-09-17 사고를 다시 내지 않게.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Protocol
from uuid import UUID

from eatbid.failures.categories import failure_category_for_error
from eatbid.ingest.postgres_watch import WatchControlState, WatchTick, WatchTickOutcome
from eatbid.pipeline.chunk import ChunkOutcome, run_chunk
from eatbid.pipeline.discover import DiscoveryResult

__all__ = [
    "BACKOFF_INTERVAL",
    "WatchStages",
    "WatchTickPlan",
    "run_watch_tick",
]

# 공용 보류가 한 번 열린 뒤 사람이 확인하기 전까지 감시 줄이 eaT를 부르는 간격이다(ADR 0115 결정 3). 막힌 IP를 2분마다
# 두드리면 차단이 굳는다.
BACKOFF_INTERVAL = timedelta(minutes=10)


@dataclass(frozen=True, slots=True, kw_only=True)
class WatchTickPlan:
    """감시 회차 하나의 정체성이다. run·release·발행 id는 정시 수집 discover 템플릿과 같은 규칙으로 Workflow uid에서 나온다 —
    같은 파드가 다시 떠도 새 정체성을 만들지 않고 같은 정체성으로 부딪혀 멈춘다."""

    workflow_uid: UUID
    started_at: datetime
    build_sha: str
    parser_version: str
    workflow_name: str | None = None

    def __post_init__(self) -> None:
        if self.started_at.utcoffset() is None:
            raise ValueError("watch tick started_at must be timezone-aware")

    @property
    def discovery_run_id(self) -> UUID:
        return self.workflow_uid

    @property
    def source_release_id(self) -> UUID:
        return uuid.uuid5(self.workflow_uid, "eatbid:source-release")

    @property
    def detail_run_id(self) -> UUID:
        return uuid.uuid5(self.workflow_uid, "eatbid:detail-run")

    @property
    def publication_id(self) -> UUID:
        return uuid.uuid5(self.workflow_uid, "eatbid:publication")


class WatchStages(Protocol):
    """감시 회차가 부르는 일이다. 구현은 정시 수집과 같은 application 명령을 부른다."""

    def close_abandoned(self, now: datetime) -> None: ...
    def control(self) -> WatchControlState: ...
    def open_hold_since(self, now: datetime) -> datetime | None: ...
    def open_backoff(self, since: datetime, now: datetime) -> None: ...
    def last_called_at(self) -> datetime | None: ...
    def discover(self, plan: WatchTickPlan) -> DiscoveryResult: ...
    def capture(self, plan: WatchTickPlan, external_bid_id: str) -> int: ...
    def normalize(
        self, plan: WatchTickPlan, observation_id: int, now: datetime
    ) -> None: ...
    def count_record_failures(self, plan: WatchTickPlan, now: datetime) -> None: ...
    def seal_empty(self, plan: WatchTickPlan, now: datetime) -> None: ...
    def validate(self, plan: WatchTickPlan, now: datetime) -> None: ...
    def project(self, plan: WatchTickPlan, now: datetime) -> None: ...
    def close_failed(
        self, plan: WatchTickPlan, category: str, now: datetime
    ) -> None: ...
    def record_tick(self, tick: WatchTick) -> None: ...
    def source_calls(self) -> int: ...


class _StageFailed(Exception):
    """chunk 단계가 건별 실패를 가둔 뒤 남긴 범주다. 범주를 이미 알고 있어 예외 분류를 다시 거치지 않는다."""

    def __init__(self, category: str) -> None:
        super().__init__(category)
        self.category = category


def run_watch_tick(
    plan: WatchTickPlan,
    stages: WatchStages,
    *,
    clock: Callable[[], datetime],
    report_failure: Callable[[str, str, Exception], None],
) -> WatchTick:
    """회차 하나를 돌고 그 끝 모양을 기록해 돌려준다. 단계 실패는 올리지 않고 `failed` 줄로 끝낸다 — exit code는 CLI가 범주로 정한다.

    회차 기록이나 정리 자체가 실패하면(DB가 막힘) 예외로 올라간다. 그 회차는 줄이 없고, 빈자리는 `watch-tick-gap`이 잡는다.
    """
    # 앞 회차가 죽어 남긴 열린 run을 먼저 닫는다. 보류·멈춤 회차에서도 돈다 — eaT를 부르지 않는 일이다.
    stages.close_abandoned(plan.started_at)
    control = stages.control()
    if control.paused_at(plan.started_at):
        return _idle(plan, stages, clock, "paused")
    hold_since = stages.open_hold_since(plan.started_at)
    if hold_since is not None:
        # 공용 보류가 열려 있으면 eaT를 부르지 않는다(ADR 0055). 풀린 뒤에도 사람이 확인할 때까지 물러서게 시각을 남긴다.
        stages.open_backoff(hold_since, plan.started_at)
        return _idle(plan, stages, clock, "held")
    if control.backing_off():
        last = stages.last_called_at()
        if last is not None and plan.started_at - last < BACKOFF_INTERVAL:
            return _idle(plan, stages, clock, "held")

    discovery: DiscoveryResult | None = None
    try:
        discovery = stages.discover(plan)
        new_ids = discovery.detail_external_bid_ids
        if not new_ids:
            # 새 공고가 없으면 목록 release만 봉인하고 끝난다. 발행·현재 상태 갱신·이음은 없다.
            stages.seal_empty(plan, clock())
            outcome: WatchTickOutcome = "no-new"
        else:
            captured = run_chunk(
                new_ids, lambda key: stages.capture(plan, key), report_failure
            )
            _require_chunk(captured)
            observation_ids = tuple(
                item.result for item in captured.succeeded if item.result is not None
            )
            normalized = run_chunk(
                tuple(str(observation_id) for observation_id in observation_ids),
                lambda key: stages.normalize(plan, int(key), clock()),
                report_failure,
            )
            _require_chunk(normalized)
            # 발행 검증보다 먼저 센다. 404 둘이 발행을 막은 회차의 공고도 세어야 영원히 `new`로 남지 않는다.
            stages.count_record_failures(plan, clock())
            stages.validate(plan, clock())
            stages.project(plan, clock())
            outcome = "published"
    except Exception as error:  # noqa: BLE001 - 회차 실패를 범주와 함께 줄로 남기는 경계다.
        category = (
            error.category
            if isinstance(error, _StageFailed)
            else failure_category_for_error(error)
        )
        if not isinstance(error, _StageFailed):
            report_failure("watch-tick", category, error)
        _close_failed(plan, stages, category, clock(), report_failure)
        return _finish(
            plan,
            stages,
            clock,
            outcome="failed",
            discovery=discovery,
            failure_category=category,
        )
    return _finish(
        plan, stages, clock, outcome=outcome, discovery=discovery, failure_category=None
    )


def _require_chunk(
    outcome: ChunkOutcome[object] | ChunkOutcome[int] | ChunkOutcome[None],
) -> None:
    """건별 실패가 하나라도 있으면 회차 실패다. 격리는 실패가 아니다 — 발행 검증의 허용 수가 정한다."""
    if outcome.failed:
        failed = outcome.failed[0].failure_category
        raise _StageFailed(failed if failed is not None else "CONFIGURATION")


def _close_failed(
    plan: WatchTickPlan,
    stages: WatchStages,
    category: str,
    now: datetime,
    report_failure: Callable[[str, str, Exception], None],
) -> None:
    """실패한 회차의 run과 release를 지금 닫는다. 못 닫아도 회차 기록은 남긴다 — 다음 회차의 20분 정리가 다시 닫는다."""
    try:
        stages.close_failed(plan, category, now)
    except Exception as error:  # noqa: BLE001 - 닫기 실패가 실패 기록을 막으면 안 된다.
        report_failure("watch-close", failure_category_for_error(error), error)


def _idle(
    plan: WatchTickPlan,
    stages: WatchStages,
    clock: Callable[[], datetime],
    outcome: WatchTickOutcome,
) -> WatchTick:
    tick = WatchTick(
        workflow_uid=plan.workflow_uid,
        started_at=plan.started_at,
        ended_at=max(clock(), plan.started_at),
        outcome=outcome,
        new_count=0,
        source_calls=0,
    )
    stages.record_tick(tick)
    return tick


def _finish(
    plan: WatchTickPlan,
    stages: WatchStages,
    clock: Callable[[], datetime],
    *,
    outcome: WatchTickOutcome,
    discovery: DiscoveryResult | None,
    failure_category: str | None,
) -> WatchTick:
    detail_ids: Sequence[str] = (
        discovery.detail_external_bid_ids if discovery is not None else ()
    )
    tick = WatchTick(
        workflow_uid=plan.workflow_uid,
        started_at=plan.started_at,
        ended_at=max(clock(), plan.started_at),
        outcome=outcome,
        new_count=len(detail_ids),
        source_calls=stages.source_calls(),
        # discover가 run을 시작하기 전에 실패하면 run 행이 없을 수 있다. 회차 줄의 FK가 그 run을 요구하므로 run이 생긴 회차만 잇는다.
        discovery_run_id=plan.discovery_run_id if discovery is not None else None,
        detail_run_id=plan.detail_run_id
        if discovery is not None and detail_ids
        else None,
        failure_category=failure_category,
    )
    stages.record_tick(tick)
    return tick
