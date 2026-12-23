"""모듈 책임: 풀리지 않은 긴급 위반을 이번 회차에 다시 알릴지 정한다 — 간격(60분)과 밤 예외(ADR 0054 결정 1).

왜 밤 예외가 있는가: 정시 수집이 24시간 돌면서(ADR 0133) 소스 보류가 밤에도 걸린다. 보류는 정한 시각에 스스로 풀리고
그동안 사람이 할 일이 없는데, 60분마다 다시 알리면 밤새 깨운다. 새로 걸린 보류는 밤에도 걸릴 때마다 한 번 알리고, 아침 7시
뒤 첫 회차가 다시 알린다. 노드·백업·수집 멈춤처럼 스스로 풀리지 않는 위반에는 예외가 없다.
"""

from __future__ import annotations

from collections.abc import Collection, Sequence
from datetime import datetime, timedelta

from .cluster_explanations import LIVE_CRON
from .notify import parse_instant
from .report_schedule import SEOUL
from .state import OpenViolation

CRITICAL = "critical"
REPEAT_AFTER = timedelta(hours=1)

SOURCE_HOLD = "source-hold"
LIVE_CRON_VIOLATION = f"cron-workflow:{LIVE_CRON}"

NIGHT_START_HOUR = 23
NIGHT_END_HOUR = 7


def is_night(now: datetime) -> bool:
    """서울 시각 23시부터 다음 날 7시 앞까지다."""
    hour = now.astimezone(SEOUL).hour
    return hour >= NIGHT_START_HOUR or hour < NIGHT_END_HOUR


def _waits_for_morning(item: OpenViolation, *, held: bool) -> bool:
    """밤에는 다시 알리지 않는 위반인가. `held`는 보류가 열려 있거나 이번 검사에서 막 풀렸다는 뜻이다.

    보류 중에는 정시 수집 회차가 소스를 부르지 않고 실패로 끝나(ADR 0055 결정 3) 회차 실패 위반이 함께 열린다. 같은 사고라
    보류와 같이 쉰다. 막 풀린 검사까지 쉬는 까닭은 실패 위반이 다음 회차가 성공해야 닫히기 때문이다 — 다음 검사(15분 뒤)에는
    10분 주기의 회차가 한 번 돌았다. 보류 없이 실패하는 회차는 밤에도 그대로 다시 알린다.
    """
    if item.expectation_key == SOURCE_HOLD:
        return True
    return item.key == LIVE_CRON_VIOLATION and held


def due_repeats(
    still_open: Sequence[OpenViolation],
    *,
    opened_keys: Collection[str],
    resolved_keys: Collection[str] = (),
    now: datetime,
    after: timedelta = REPEAT_AFTER,
) -> tuple[OpenViolation, ...]:
    """이번 회차에 다시 알릴 위반이다. 방금 처음 알린 것과 긴급이 아닌 것은 들지 않는다."""
    held = SOURCE_HOLD in {
        key.split(":", 1)[0] for key in (*(item.key for item in still_open), *resolved_keys)
    }
    night = is_night(now)
    return tuple(
        item
        for item in still_open
        if item.severity == CRITICAL
        and item.key not in opened_keys
        and not (night and _waits_for_morning(item, held=held))
        and (
            item.last_notified_at is None
            or now - parse_instant(item.last_notified_at) >= after
        )
    )
