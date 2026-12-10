"""모듈 책임: OpenObserve에 들어온 eatbid 로그에서 경보 규칙 셋(server 5xx 급증·error 수준 사건·로그 끊김)을 판정한다.

왜 OpenObserve 자체 경보가 아니라 감시 회차인가: 경보 경로는 하나여야 한다(ADR 0046 결정 6). OpenObserve 경보를 따로 켜면
같은 사고가 텔레그램에 두 갈래로 오고, 그쪽은 원장(monitoring.violation)에 남지 않아 열림·해소·재알림 규칙(ADR 0054)을
받지 못한다. 그래서 로그는 백업·클러스터·GitHub처럼 감시 회차의 원천 하나로 들어온다.

왜 이 셋인가(2026-12-10 운영 OpenObserve 7·14일 실측, #541):
- server 요청은 `event=request_completed`에 `status`를 남긴다. 7일 동안 5xx 71건 중 65건은 `/health/ready` 503이었다 —
  배포·종료 중 파드가 준비 아님을 말한 것이지 사용자가 본 실패가 아니다. 그래서 `/health`를 빼고 센다. 남은 6건은
  모두 한 경로(지역 분석)의 503이었다.
- `level=error`는 14일에 4건, 한 번의 몰림이었다(Google 로그인 제공자 ETIMEDOUT). 드물고 그 자체가 사용자 실패라
  한 건이라도 연다. 사건 이름(`event`)마다 key를 나눠 다른 원인이 한 줄에 묻히지 않게 한다.
- 로그가 끊기면 위 둘은 조용히 "정상"이 된다. server는 상태 확인만으로도 15분에 수백 줄(최소 칸 320줄)을 남기므로
  0줄이면 로그 경로(fluent-bit→OpenObserve)나 server가 죽은 것이다.
dataplane 로그에는 수준 칸이 없고(구조화 `event`만), 처리 못 한 예외는 회차 실패로 끝나 #538의 실패 회차 경보가 받는다.
그래서 dataplane error 규칙은 두지 않았다.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from datetime import datetime, timedelta
from typing import Any

from .expectations import Violation
from .explanation import check_failed_explanation, explain

__all__ = [
    "LOG_WINDOW",
    "OPENOBSERVE_SEARCH_URL",
    "SERVER_5XX_THRESHOLD",
    "LogSearch",
    "evaluate_logs",
]

OPENOBSERVE_SEARCH_URL = "http://openobserve.eatbid.svc:5080/internal/o2/api/default/_search"
"""클러스터 안 OpenObserve 검색 API. ZO_BASE_URI(/internal/o2) 아래로 API도 옮겨진다(fluent-bit 출력과 같은 접두사)."""

LogSearch = Callable[[str, datetime, datetime], Sequence[Mapping[str, Any]]]
"""OpenObserve SQL 한 문장과 [시작, 끝)을 받아 hit 행을 돌려준다. 닿지 못하면 예외다."""

LOG_WINDOW = timedelta(minutes=16)
"""감시는 15분마다 돈다. 1분을 겹쳐 회차 사이 경계에 떨어진 줄을 놓치지 않는다. 겹쳐 두 번 세어도 상태는 같다."""

SERVER_5XX_THRESHOLD = 5
"""상태 확인을 뺀 5xx가 한 창에 이만큼이면 연다. 7일 실측은 한 경로 6건이 전부라 0에 가깝다. 한두 건의 일시 오류(재시도로
풀리는 것)는 화면에만 두고(방법론 알림 3단), 사람이 같은 실패를 여러 번 본 때만 부른다. [추론] 첫 달 오경보를 세어 고친다."""

LOG_RUNBOOK = "docs/operations/diagnosis-map.md"

SERVER_5XX_SQL = """
    SELECT route, count(*) AS n
      FROM k8s
     WHERE kubernetes_container_name = 'server'
       AND event = 'request_completed'
       AND status >= '500'
       AND route NOT LIKE '/health%'
     GROUP BY route
"""

ERROR_EVENTS_SQL = """
    SELECT kubernetes_container_name AS container, event, count(*) AS n
      FROM k8s
     WHERE level = 'error'
     GROUP BY container, event
"""

SERVER_LINES_SQL = """
    SELECT count(*) AS n
      FROM k8s
     WHERE kubernetes_container_name = 'server'
"""


def _server_5xx(rows: Sequence[Mapping[str, Any]]) -> list[Violation]:
    total = sum(int(row.get("n") or 0) for row in rows)
    if total < SERVER_5XX_THRESHOLD:
        return []
    routes = ", ".join(
        f"{row.get('route')}={row.get('n')}"
        for row in sorted(rows, key=lambda row: -int(row.get("n") or 0))[:3]
    )
    return [
        Violation(
            key="log-server-5xx",
            title=f"server가 상태 확인 밖 5xx를 {LOG_WINDOW}에 {SERVER_5XX_THRESHOLD}건 넘게 내지 않는다",
            runbook=LOG_RUNBOOK,
            detail=f"5xx={total}, 경로={routes}",
            explanation=explain(
                f"서버가 최근 15분 동안 오류 응답(5xx)을 {total}번 냈습니다",
                "그 경로를 쓰는 화면·확장에서 사용자가 오류를 보고 있습니다",
            ),
        )
    ]


def _error_events(rows: Sequence[Mapping[str, Any]]) -> list[Violation]:
    violations: list[Violation] = []
    for row in rows:
        container = str(row.get("container") or "unknown")
        event = str(row.get("event") or "unknown")
        violations.append(
            Violation(
                key=f"log-error:{container}:{event}",
                title="error 수준 로그가 나오지 않는다",
                runbook=LOG_RUNBOOK,
                detail=f"컨테이너={container}, 사건={event}, 건수={row.get('n')}",
                explanation=explain(
                    f"{container}이(가) 최근 15분 동안 '{event}' 오류를 {row.get('n')}번 남겼습니다",
                    "처리하지 못한 실패입니다. 사건 이름이 auth_provider면 로그인이 막혔을 수 있습니다",
                ),
            )
        )
    return violations


def _server_silence(rows: Sequence[Mapping[str, Any]]) -> list[Violation]:
    lines = int(rows[0].get("n") or 0) if rows else 0
    if lines > 0:
        return []
    return [
        Violation(
            key="log-silence:server",
            title="server 로그가 OpenObserve에 들어온다",
            runbook=LOG_RUNBOOK,
            detail="server 줄=0",
            explanation=explain(
                "최근 15분 동안 서버 로그가 한 줄도 들어오지 않았습니다",
                "로그 경로(fluent-bit→OpenObserve)나 서버가 멈췄습니다. 그동안 오류 응답·오류 로그 경보는 울리지 않습니다",
            ),
        )
    ]


def evaluate_logs(search: LogSearch, *, now: datetime) -> list[Violation]:
    """규칙마다 따로 감싼다. 한 질의가 막혀도 나머지는 판정하고, 막힌 것은 '검사를 못 했다'로 연다."""
    start = now - LOG_WINDOW
    violations: list[Violation] = []
    for key, title, sql, judge in (
        ("log-server-5xx", "server 5xx", SERVER_5XX_SQL, _server_5xx),
        ("log-error", "error 수준 로그", ERROR_EVENTS_SQL, _error_events),
        ("log-silence", "server 로그 유입", SERVER_LINES_SQL, _server_silence),
    ):
        try:
            violations.extend(judge(search(sql, start, now)))
        except Exception as error:  # noqa: BLE001 - 어떤 실패든 사람에게 알린다
            violations.append(
                Violation(
                    key=f"{key}:check-failed",
                    title=f"기대 '{title}'를 평가하지 못했다",
                    runbook=LOG_RUNBOOK,
                    detail=f"{type(error).__name__}: {error}",
                    explanation=check_failed_explanation(title),
                )
            )
    return violations
