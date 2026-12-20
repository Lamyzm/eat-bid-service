"""모듈 책임: Argo CD AppProject의 deny sync window가 지금 어떤 Application의 동기화를 막고 있는지 판정한다.

왜 필요한가: 백업 동안에는 deny 창이 동기화를 미룬다(ADR 0087). 그동안 새 릴리스를 기다리는 Application은
`OutOfSync`다. 이것은 설계대로 기다리는 중이지 저장소와 클러스터가 벌어진 사고가 아니다. 감시가 이 상태를 위반으로
읽으면 릴리스마다 critical이 울린다.

왜 보수적인가: 읽을 수 없는 창은 "막지 않는다"로 읽는다. 해석 못 한 cron, 앱 이름이 아닌 선택자, `allow` 창이
그렇다. 그러면 알림이 지금처럼 울린다. 창을 잘못 해석해 진짜 drift를 숨기는 쪽이 더 비싸다. 지원하는 cron은
숫자·`*`·목록·범위·`*/n`이다. 우리 창(`infra/argocd/eatbid.appproject.yaml`)은 이 안에서 쓴다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta
from fnmatch import fnmatchcase
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

__all__ = ["applications_held_by_deny_window", "window_is_active"]

_FIELD_RANGES = ((0, 59), (0, 23), (1, 31), (1, 12), (0, 7))
_DURATION_PART = re.compile(r"(\d+)([hms])")


class _Unreadable(ValueError):
    """이 창을 해석하지 못했다. 호출자는 창이 막지 않는다고 본다."""


def _field_values(field: str, low: int, high: int) -> frozenset[int]:
    values: set[int] = set()
    for part in field.split(","):
        step = 1
        if "/" in part:
            part, step_text = part.split("/", 1)
            if not step_text.isdigit() or int(step_text) == 0:
                raise _Unreadable(field)
            step = int(step_text)
        if part == "*":
            start, end = low, high
        elif "-" in part:
            start_text, end_text = part.split("-", 1)
            if not (start_text.isdigit() and end_text.isdigit()):
                raise _Unreadable(field)
            start, end = int(start_text), int(end_text)
        elif part.isdigit():
            start = end = int(part)
        else:
            raise _Unreadable(field)
        if not (low <= start <= end <= high):
            raise _Unreadable(field)
        values.update(range(start, end + 1, step))
    return frozenset(values)


def _cron_matches(schedule: str, moment: datetime) -> bool:
    fields = schedule.split()
    if len(fields) != 5:
        raise _Unreadable(schedule)
    minute, hour, day, month, weekday = (
        _field_values(field, low, high)
        for field, (low, high) in zip(fields, _FIELD_RANGES, strict=True)
    )
    # cron의 요일은 0과 7이 모두 일요일이다. Python은 월요일이 0이다.
    cron_weekday = (moment.weekday() + 1) % 7
    weekday_hit = cron_weekday in weekday or (cron_weekday == 0 and 7 in weekday)
    day_hit = moment.day in day
    # 표준 cron: 날짜와 요일이 둘 다 제한되면 어느 쪽이 맞아도 된다.
    if fields[2] != "*" and fields[4] != "*":
        calendar_hit = day_hit or weekday_hit
    else:
        calendar_hit = day_hit and weekday_hit
    return (
        moment.minute in minute
        and moment.hour in hour
        and moment.month in month
        and calendar_hit
    )


def _duration(text: object) -> timedelta:
    if not isinstance(text, str) or not text:
        raise _Unreadable(str(text))
    parts = _DURATION_PART.findall(text)
    if "".join(number + unit for number, unit in parts) != text:
        raise _Unreadable(text)
    seconds = {"h": 3600, "m": 60, "s": 1}
    return timedelta(seconds=sum(int(number) * seconds[unit] for number, unit in parts))


def window_is_active(window: Mapping[str, Any], now: datetime) -> bool:
    """창이 `now`에 열려 있는가. 시작 시각이 지난 `duration` 안의 어느 분이면 열려 있다.

    해석하지 못한 창은 `_Unreadable`을 던진다. 이 모듈의 공개 판정은 그것을 "막지 않는다"로 바꾼다.
    """
    try:
        zone = ZoneInfo(str(window.get("timeZone") or "UTC"))
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise _Unreadable(str(window.get("timeZone"))) from error
    schedule = str(window.get("schedule") or "")
    length = _duration(window.get("duration"))
    local = now.astimezone(zone).replace(second=0, microsecond=0)
    minutes = int(length.total_seconds() // 60)
    return any(
        _cron_matches(schedule, local - timedelta(minutes=offset))
        for offset in range(minutes)
    )


def _selects(window: Mapping[str, Any], application: str) -> bool:
    # 앱 이름 선택자만 읽는다. namespace·cluster 선택자는 Application 목록만으로 판정할 수 없다.
    if window.get("namespaces") or window.get("clusters"):
        raise _Unreadable("namespaces/clusters")
    patterns = window.get("applications") or ()
    return any(fnmatchcase(application, str(pattern)) for pattern in patterns)


def applications_held_by_deny_window(
    projects: Sequence[Mapping[str, Any]],
    applications: Sequence[Mapping[str, Any]],
    *,
    now: datetime,
) -> frozenset[str]:
    """지금 열린 deny 창이 막고 있는 Application 이름들.

    `allow` 창이 하나라도 있는 프로젝트는 판정하지 않는다. allow 창 밖도 막히는데 그 계산은 여기서 하지 않는다.
    """
    windows_by_project: dict[str, list[Mapping[str, Any]]] = {}
    for project in projects:
        metadata = project.get("metadata")
        spec = project.get("spec")
        if not isinstance(metadata, Mapping) or not isinstance(spec, Mapping):
            continue
        windows = spec.get("syncWindows") or ()
        if any(
            isinstance(window, Mapping) and window.get("kind") == "allow"
            for window in windows
        ):
            continue
        windows_by_project[str(metadata.get("name"))] = [
            window
            for window in windows
            if isinstance(window, Mapping) and window.get("kind") == "deny"
        ]

    held: set[str] = set()
    for application in applications:
        metadata = application.get("metadata")
        spec = application.get("spec")
        if not isinstance(metadata, Mapping) or not isinstance(spec, Mapping):
            continue
        name = str(metadata.get("name"))
        for window in windows_by_project.get(str(spec.get("project")), ()):
            try:
                if _selects(window, name) and window_is_active(window, now):
                    held.add(name)
                    break
            except _Unreadable:
                continue
    return frozenset(held)
