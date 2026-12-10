"""모듈 책임: 로그 경보 규칙 셋의 임계·key·검사 실패 처리를 OpenObserve 없이 고정한다."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from typing import Any

from eatbid.monitoring.logs import (
    ERROR_EVENTS_SQL,
    LOG_WINDOW,
    SERVER_5XX_SQL,
    SERVER_LINES_SQL,
    evaluate_logs,
)

_지금 = datetime(2026, 12, 10, 5, 18, tzinfo=UTC)


def _검색(
    *,
    오류_응답: Sequence[Mapping[str, Any]] = (),
    오류_사건: Sequence[Mapping[str, Any]] = (),
    서버_줄: int = 300,
    막힌_질의: str | None = None,
    받은_창: list[tuple[datetime, datetime]] | None = None,
):
    def search(sql: str, start: datetime, end: datetime) -> Sequence[Mapping[str, Any]]:
        if 받은_창 is not None:
            받은_창.append((start, end))
        if sql == 막힌_질의:
            raise ConnectionError("openobserve unreachable")
        if sql == SERVER_5XX_SQL:
            return list(오류_응답)
        if sql == ERROR_EVENTS_SQL:
            return list(오류_사건)
        if sql == SERVER_LINES_SQL:
            return [{"n": 서버_줄}]
        raise AssertionError(sql)

    return search


def test_평소처럼_상태_확인_줄만_있으면_아무것도_열지_않는다() -> None:
    assert evaluate_logs(_검색(), now=_지금) == []


def test_상태_확인_밖_5xx가_다섯_건이면_경로와_함께_연다() -> None:
    위반 = evaluate_logs(
        _검색(
            오류_응답=[
                {"route": "/api/v1/me/businesses/:businessId/area-analysis", "n": 4},
                {"route": "/api/v1/session", "n": 1},
            ]
        ),
        now=_지금,
    )

    assert [v.key for v in 위반] == ["log-server-5xx"]
    assert "5xx=5" in 위반[0].detail
    assert "area-analysis=4" in 위반[0].detail


def test_5xx가_임계보다_적으면_화면에만_두고_부르지_않는다() -> None:
    """한두 건의 일시 오류는 재시도로 풀린다(방법론 알림 3단: 화면에만)."""
    assert evaluate_logs(_검색(오류_응답=[{"route": "/api/v1/session", "n": 4}]), now=_지금) == []


def test_error_수준_사건은_한_건이라도_사건마다_따로_연다() -> None:
    """2026-12-05 Google 로그인 제공자 ETIMEDOUT 4건이 14일 동안 유일한 error였다."""
    위반 = evaluate_logs(
        _검색(
            오류_사건=[
                {"container": "server", "event": "auth_provider", "n": 4},
                {"container": "server", "event": "unhandled", "n": 1},
            ]
        ),
        now=_지금,
    )

    assert sorted(v.key for v in 위반) == [
        "log-error:server:auth_provider",
        "log-error:server:unhandled",
    ]
    로그인 = next(v for v in 위반 if v.key.endswith("auth_provider"))
    assert 로그인.explanation is not None and "로그인" in 로그인.explanation.impact


def test_server_로그가_한_줄도_없으면_로그_경로가_끊긴_것으로_연다() -> None:
    위반 = evaluate_logs(_검색(서버_줄=0), now=_지금)

    assert [v.key for v in 위반] == ["log-silence:server"]


def test_한_질의가_막혀도_나머지는_판정하고_막힌_것은_검사_실패로_연다() -> None:
    위반 = evaluate_logs(
        _검색(막힌_질의=ERROR_EVENTS_SQL, 서버_줄=0),
        now=_지금,
    )

    assert sorted(v.key for v in 위반) == ["log-error:check-failed", "log-silence:server"]


def test_감시_간격보다_1분_넓은_창을_읽어_경계의_줄을_놓치지_않는다() -> None:
    창: list[tuple[datetime, datetime]] = []

    evaluate_logs(_검색(받은_창=창), now=_지금)

    assert 창 and all(끝 == _지금 and 끝 - 시작 == LOG_WINDOW for 시작, 끝 in 창)
    assert LOG_WINDOW.total_seconds() == 16 * 60
