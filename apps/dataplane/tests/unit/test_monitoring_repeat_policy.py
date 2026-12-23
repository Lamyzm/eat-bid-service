from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from eatbid.monitoring.expectations import EXPECTATIONS
from eatbid.monitoring.repeat_policy import SOURCE_HOLD, due_repeats
from eatbid.monitoring.report_schedule import SEOUL
from eatbid.monitoring.state import OpenViolation


def _kst(hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 12, 26, hour, minute, tzinfo=SEOUL)  # 토요일


def _열린_위반(
    key: str, *, now: datetime, severity: str = "critical", 앞_알림: int | None = 90
) -> OpenViolation:
    """`앞_알림`분 전에 마지막으로 알린 위반이다. None이면 아직 한 번도 알리지 못했다."""
    return OpenViolation(
        key=key,
        first_seen_at="2026-12-25T00:00:00Z",
        severity=severity,
        last_notified_at=None
        if 앞_알림 is None
        else (now - timedelta(minutes=앞_알림))
        .astimezone(UTC)
        .strftime("%Y-%m-%dT%H:%M:%SZ"),
    )


def _다시_알릴_key(
    *items: OpenViolation,
    now: datetime,
    opened: tuple[str, ...] = (),
    resolved: tuple[str, ...] = (),
) -> list[str]:
    due = due_repeats(items, opened_keys=opened, resolved_keys=resolved, now=now)
    return [item.key for item in due]


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        (_kst(22, 59), ["source-hold"]),
        (_kst(23, 0), []),
        (_kst(3, 18), []),
        (_kst(6, 59), []),
        (_kst(7, 0), ["source-hold"]),
        (_kst(13, 18), ["source-hold"]),
    ],
    ids=["밤_직전", "밤_시작", "새벽", "아침_직전", "아침", "낮"],
)
def test_소스_보류는_밤_11시부터_아침_7시_앞까지_다시_알리지_않는다(
    now: datetime, expected: list[str]
) -> None:
    assert _다시_알릴_key(_열린_위반("source-hold", now=now), now=now) == expected


def test_밤_예외가_보는_보류_이름은_선언된_기대의_이름이다() -> None:
    """기대 이름만 바꾸면 밤 예외가 조용히 꺼져 밤새 60분마다 알린다."""
    assert SOURCE_HOLD in {expectation.key for expectation in EXPECTATIONS}


def test_정시_수집_회차_실패는_보류가_함께_열린_밤에만_쉰다() -> None:
    now = _kst(2, 3)
    실패 = _열린_위반("cron-workflow:eatbid-poll-open", now=now)

    assert _다시_알릴_key(실패, _열린_위반("source-hold", now=now), now=now) == []
    # 보류 없이 실패하는 회차는 스스로 풀리지 않는다.
    assert _다시_알릴_key(실패, now=now) == ["cron-workflow:eatbid-poll-open"]


def test_보류가_막_풀린_검사에서는_남은_회차_실패를_밤에_다시_알리지_않는다() -> None:
    """실패 위반은 다음 회차가 성공해야 닫힌다. 보류가 풀리고 그 회차가 돌기 전에 검사가 들 수 있다."""
    실패_key = "cron-workflow:eatbid-poll-open"
    for now, expected in ((_kst(2, 3), []), (_kst(13, 3), [실패_key])):
        실패 = _열린_위반(실패_key, now=now)
        assert _다시_알릴_key(실패, now=now, resolved=("source-hold",)) == expected


@pytest.mark.parametrize("key", ["capture-freshness", "node-ready:prod", "backup:r2"])
def test_스스로_풀리지_않는_긴급은_밤에도_다시_알린다(key: str) -> None:
    now = _kst(2, 3)
    assert _다시_알릴_key(
        _열린_위반(key, now=now), _열린_위반("source-hold", now=now), now=now
    ) == [key]


def test_방금_처음_알린_것과_긴급이_아닌_것과_간격_안의_것은_다시_알리지_않는다() -> (
    None
):
    now = _kst(13)
    items = (
        _열린_위반("방금", now=now, 앞_알림=None),
        _열린_위반("보통", now=now, severity="normal"),
        _열린_위반("한_시간_앞", now=now, 앞_알림=59),
        _열린_위반("한_시간", now=now, 앞_알림=60),
        _열린_위반("못_알린_것", now=now, 앞_알림=None),
    )
    assert _다시_알릴_key(*items, now=now, opened=("방금",)) == [
        "한_시간",
        "못_알린_것",
    ]
