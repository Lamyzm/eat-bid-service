"""모듈 책임: 감시 회차의 단계(`WatchStages`)를 정시 수집과 같은 application 명령과 감시 저장소 호출로 잇고, eaT 호출 수를 센다.

왜 composition에서 나눴나: 감시 회차는 명령 다섯(discover·capture·normalize·validate·project)을 한 프로세스에서 잇는 유일한 호출자다.
그 인자 모양과 연결 경계 검사는 감시 줄과 함께 바뀌고, application 조립은 그와 따로 바뀐다.
"""

from __future__ import annotations

import argparse
from collections.abc import Callable
from datetime import datetime
from typing import Any, Protocol, TypeVar

import httpx

from eatbid.failures.categories import (
    CONFIGURATION,
    INTERRUPTED,
    OPERATOR_CLOSE_CATEGORIES,
)
from eatbid.ingest.models import CapturedObservation
from eatbid.ingest.postgres_watch import (
    ABANDONED_AFTER,
    PsycopgWatchRepository,
    WatchControlState,
    WatchTick,
)
from eatbid.pipeline.collection_window import WATCH_MODE
from eatbid.pipeline.discover import DiscoveryResult
from eatbid.pipeline.exclusion_scope import record_scoped_reason_code
from eatbid.pipeline.watch_tick import WatchTickPlan
from eatbid.transaction_scope import (
    UncommittedStepError,
    require_idle,
    rollback_leftover,
)

__all__ = ["WATCH_PAGE_SIZE", "ApplicationWatchStages", "CountingTransport"]

_Result = TypeVar("_Result")

EAT_SOURCE = "eat"

# 정시 수집 discover 템플릿의 `EATBID_DISCOVER_PAGE_SIZE`와 같다. 원천 계약 상한이라 성수기 목록도 8쪽 안에 든다.
WATCH_PAGE_SIZE = 1000


class CountingTransport(httpx.BaseTransport):
    """eaT로 나간 HTTP 요청 수를 센다. warmup·목록·상세·재시도가 모두 이 자리를 지난다 — 회차 줄의 `source_calls`가 이 값이다.

    client 안에서 세지 않는 이유: 재시도와 실패한 요청도 원천 입장에서는 호출이다. 전송 바로 위가 그 모두를 빠짐없이 본다.
    """

    def __init__(self, inner: httpx.BaseTransport) -> None:
        self._inner = inner
        self.sent = 0

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        self.sent += 1
        return self._inner.handle_request(request)

    def close(self) -> None:
        self._inner.close()


class CommandRunner(Protocol):
    def run_command(self, method_name: str, args: argparse.Namespace) -> Any: ...


class HoldReader(Protocol):
    def open_hold(self, source: str, *, now: datetime) -> Any: ...


class ReleaseSealer(Protocol):
    def reconcile_and_seal(
        self, source_release_id: Any, run_id: Any, *, sealed_at: datetime
    ) -> Any: ...


class ApplicationWatchStages:
    """`WatchStages` 구현이다. 수집 단계는 `run_command`로 부르고, 감시 저장소 호출도 같은 연결 경계 검사로 감싼다."""

    def __init__(
        self,
        *,
        application: CommandRunner,
        connection: Any,
        watch: PsycopgWatchRepository,
        holds: HoldReader | None,
        release: ReleaseSealer,
        sent_requests: Callable[[], int],
        page_size: int = WATCH_PAGE_SIZE,
    ) -> None:
        self._application = application
        self._connection = connection
        self._watch = watch
        self._holds = holds
        self._release = release
        self._sent_requests = sent_requests
        self._sent_at_start = sent_requests()
        self._page_size = page_size

    def close_abandoned(self, now: datetime) -> None:
        self._guarded(
            "watch-close-abandoned",
            lambda: self._watch.close_open_runs(
                category=INTERRUPTED, now=now, started_before=now - ABANDONED_AFTER
            ),
        )

    def control(self) -> WatchControlState:
        return self._guarded("watch-control", self._watch.read_control)

    def open_hold_since(self, now: datetime) -> datetime | None:
        # 보류 표를 모르는 조립(시험)은 보류가 없는 것으로 돈다 — 정시 수집 discover와 같은 규칙이다.
        if self._holds is None:
            return None
        hold = self._guarded(
            "watch-hold",
            lambda: self._holds.open_hold(EAT_SOURCE, now=now) if self._holds else None,
        )
        return None if hold is None else hold.held_at

    def open_backoff(self, since: datetime, now: datetime) -> None:
        self._guarded(
            "watch-backoff", lambda: self._watch.open_backoff(since=since, now=now)
        )

    def last_called_at(self) -> datetime | None:
        return self._guarded("watch-last-called", self._watch.last_called_at)

    def discover(self, plan: WatchTickPlan) -> DiscoveryResult:
        result = self._application.run_command(
            "discover",
            argparse.Namespace(
                mode=WATCH_MODE,
                run_id=plan.discovery_run_id,
                source_release_id=plan.source_release_id,
                detail_run_id=plan.detail_run_id,
                release_name=f"{WATCH_MODE} {plan.started_at.isoformat()} {plan.workflow_uid}",
                workflow_name=plan.workflow_name,
                as_of=plan.started_at,
                build_sha=plan.build_sha,
                parser_version=plan.parser_version,
                started_at=plan.started_at,
                completed_at=plan.started_at,
                start_date="",
                end_date="",
                progress_status_code="",
                region_code="",
                page_size=self._page_size,
            ),
        )
        if not isinstance(result, DiscoveryResult):
            raise TypeError("discover returned an invalid result")
        return result

    def capture(self, plan: WatchTickPlan, external_bid_id: str) -> int:
        observation = self._application.run_command(
            "capture",
            argparse.Namespace(
                source_release_id=plan.source_release_id,
                run_id=plan.detail_run_id,
                external_bid_id=external_bid_id,
                started_at=plan.started_at,
                build_sha=plan.build_sha,
                parser_version=plan.parser_version,
            ),
        )
        if not isinstance(observation, CapturedObservation):
            raise TypeError("capture returned an invalid result")
        return observation.observation_id

    def normalize(
        self, plan: WatchTickPlan, observation_id: int, now: datetime
    ) -> None:
        self._application.run_command(
            "normalize",
            argparse.Namespace(
                source_release_id=plan.source_release_id,
                run_id=plan.detail_run_id,
                observation_id=observation_id,
                build_sha=plan.build_sha,
                parser_version=plan.parser_version,
                normalized_at=now,
            ),
        )

    def count_record_failures(self, plan: WatchTickPlan, now: datetime) -> None:
        self._guarded(
            "watch-count-failures",
            lambda: self._watch.count_record_failures(
                source_system=EAT_SOURCE,
                run_id=plan.detail_run_id,
                now=now,
                reason_code=record_scoped_reason_code,
            ),
        )

    def seal_empty(self, plan: WatchTickPlan, now: datetime) -> None:
        # 새 공고가 없으면 목록 release를 봉인하고 기대 0건 상세 run을 닫는다. 발행할 것이 없어 발행 검증을 거치지 않는다.
        def seal() -> None:
            self._release.reconcile_and_seal(
                plan.source_release_id, plan.detail_run_id, sealed_at=now
            )
            self._watch.close_empty_detail_run(run_id=plan.detail_run_id, ended_at=now)

        self._guarded("watch-seal-empty", seal)

    def validate(self, plan: WatchTickPlan, now: datetime) -> None:
        self._application.run_command(
            "validate",
            argparse.Namespace(
                source_release_id=plan.source_release_id,
                run_id=plan.detail_run_id,
                publication_id=plan.publication_id,
                build_sha=plan.build_sha,
                parser_version=plan.parser_version,
                validated_at=now,
            ),
        )

    def project(self, plan: WatchTickPlan, now: datetime) -> None:
        self._application.run_command(
            "project",
            argparse.Namespace(
                source_release_id=plan.source_release_id,
                run_id=plan.detail_run_id,
                publication_id=plan.publication_id,
                build_sha=plan.build_sha,
                parser_version=plan.parser_version,
                activated_at=now,
            ),
        )

    def close_failed(self, plan: WatchTickPlan, category: str, now: datetime) -> None:
        # 운영자 닫기 어휘 밖의 범주(예상 못 한 예외)는 설정 결함으로 닫는다 — exit code와 같은 판정이다.
        closing = category if category in OPERATOR_CLOSE_CATEGORIES else CONFIGURATION
        self._guarded(
            "watch-close-failed",
            lambda: self._watch.close_open_runs(
                category=closing,
                now=now,
                run_ids=(plan.discovery_run_id, plan.detail_run_id),
            ),
        )

    def record_tick(self, tick: WatchTick) -> None:
        self._guarded("watch-record-tick", lambda: self._watch.record_tick(tick))

    def source_calls(self) -> int:
        return self._sent_requests() - self._sent_at_start

    def _guarded(self, name: str, call: Callable[[], _Result]) -> _Result:
        """감시 저장소 호출도 수집 명령과 같은 경계를 지난다 — 앞뒤로 연결이 비어 있어야 한다(ADR 0059 결정 2).

        한 프로세스가 여러 단계를 잇는 감시 회차에서는 읽기가 남긴 거래가 뒤 쓰기를 삼키기 쉽다(2026-09-17 사고).
        """
        require_idle(
            self._connection,
            message=f"database transaction was already open before {name} started",
            error_type=UncommittedStepError,
        )
        result = call()
        if rollback_leftover(self._connection) is not None:
            raise UncommittedStepError(f"database work was left uncommitted by {name}")
        return result
