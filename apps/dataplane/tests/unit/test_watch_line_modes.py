"""감시 줄(ADR 0115 결정 3)이 공용 보류·처음 본 시각에는 들고 재호출 기준에는 들지 않음을 단언한다."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest

from eatbid.ingest.postgres_first_seen import FIRST_SEEN_MODES
from eatbid.ingest.postgres_watch import WatchControlState, WatchTick
from eatbid.pipeline.refetch_baseline import baseline_run_modes
from eatbid.pipeline.source_hold import SCHEDULED_SOURCE_MODES

_지금 = datetime(2026, 12, 11, 3, 0, tzinfo=UTC)


def test_감시_줄은_공용_보류_아래에서_eaT를_부르지_않는다() -> None:
    assert "watch" in SCHEDULED_SOURCE_MODES


def test_감시_줄이_처음_본_공고도_처음_본_시각으로_적는다() -> None:
    assert "watch" in FIRST_SEEN_MODES


@pytest.mark.parametrize("mode", ["poll-open", "daily-reconcile", "poll-results", "backfill"])
def test_재호출_기준에는_감시_줄_release가_들지_않는다(mode: str) -> None:
    # 감시 줄이 기준을 덮으면 투찰 수·마감만 바뀐 공고를 정시 수집이 놓친다(ADR 0115 결정 8).
    assert "watch" not in baseline_run_modes(mode)  # type: ignore[arg-type]


def test_멈춤은_그_시각_전까지만_멈춘다() -> None:
    state = WatchControlState(paused_until=_지금 + timedelta(minutes=30), backoff_since=None, acknowledged_at=None)

    assert state.paused_at(_지금) is True
    assert state.paused_at(_지금 + timedelta(minutes=30)) is False


def test_보류가_열린_뒤_사람이_확인하기_전까지만_물러선다() -> None:
    열림 = WatchControlState(paused_until=None, backoff_since=_지금, acknowledged_at=None)
    옛_확인 = WatchControlState(paused_until=None, backoff_since=_지금, acknowledged_at=_지금 - timedelta(hours=1))
    확인됨 = WatchControlState(paused_until=None, backoff_since=_지금, acknowledged_at=_지금 + timedelta(minutes=5))

    assert 열림.backing_off() is True
    assert 옛_확인.backing_off() is True
    assert 확인됨.backing_off() is False
    assert WatchControlState(paused_until=None, backoff_since=None, acknowledged_at=None).backing_off() is False


def test_회차_기록은_시간대가_있고_끝이_시작보다_앞서지_않는다() -> None:
    with pytest.raises(ValueError, match="timezone"):
        WatchTick(
            workflow_uid=UUID(int=1),
            started_at=datetime(2026, 12, 11, 3, 0),  # noqa: DTZ001 - 시간대 없는 값을 거부하는지 본다
            ended_at=_지금,
            outcome="no-new",
            new_count=0,
            source_calls=2,
        )
    with pytest.raises(ValueError, match="precede"):
        WatchTick(
            workflow_uid=UUID(int=1),
            started_at=_지금,
            ended_at=_지금 - timedelta(seconds=1),
            outcome="no-new",
            new_count=0,
            source_calls=2,
        )
