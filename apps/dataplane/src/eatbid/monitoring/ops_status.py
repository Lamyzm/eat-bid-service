"""모듈 책임: 에이전트·사람이 운영 상태를 한 번에 읽는 `ops:status` 한 장을 감시 회차와 같은 원천에서 모으고 글·JSON으로 옮긴다.

왜 새 규칙을 만들지 않는가: 텔레그램 상태 보고와 다른 판정을 하면 둘 중 하나는 거짓이 된다. 그래서 구획 판정은
`collect_status_report`·`format_status_report`를 그대로 부르고, 열린 위반은 15분마다 같은 `EXPECTATIONS`를 돌린 감시
회차가 남긴 원장(`monitoring.violation`)을 읽는다. 여기서 더하는 것은 원장 밖의 사실뿐이다 — 감시 회차가 마지막으로
돈 시각(원장이 얼마나 새 것인가), 알림 발송 결과, 모드별 최근 수집 회차, 지금 클러스터를 다시 잰 판정.

왜 I/O를 주입받는가: 이 모듈은 로컬 명령(cli/ops_status.py)이 kubectl·읽기 전용 DB 계정으로 넣는 조회만 안다.
쓰기 수단은 받지 않는다 — 받을 자리가 없으니 실수로도 쓰지 못한다.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from .cluster import ResourceLister, evaluate_cluster
from .cluster_explanations import cron_explanation
from .expectations import EXPECTATIONS, QueryRunner, Violation
from .explanation import Explanation, urgency_for
from .ledger import PostgresViolationLedger
from .notify import age_text
from .report_schedule import SEOUL, ReportSlot
from .state import OpenViolation
from .status_collect import BACKFILL_SQL, StatusSources, collect_status_report
from .status_facts import PublicationFacts, StatusReport, Unavailable, attempt
from .status_report import format_status_report

__all__ = ["OpsStatus", "collect_ops_status", "format_ops_status", "ops_status_json"]

MONITOR_STALE_AFTER = timedelta(minutes=30)
"""감시 회차는 15분마다다. 두 번 건너뛰면 원장의 열린 위반은 "지금"이 아니라 그 시각의 사실이다(incident-runbook §3)."""

LAST_ROUND_SQL = """
    select max(observed_at) as last_round_at
      from monitoring.round
     where environment = %(environment)s
"""

NOTIFICATIONS_SQL = """
    select kind,
           count(*) filter (where ok) as sent,
           count(*) filter (where not ok) as failed,
           max(sent_at) as last_sent_at,
           max(error) filter (where not ok) as last_error
      from monitoring.notification
     where environment = %(environment)s and sent_at >= %(since)s
     group by kind
     order by kind
"""

# 모드마다 회차(워크플로 이름) 단위로 센다 — 회차 하나가 ingest.run에 행 둘을 남긴다(status_collect.CRAWLER_RUNS_SQL, #391).
# "생산적"은 공고를 하나라도 발행한 회차다. 성공했는데 0건인 회차가 이어지면 조용한 멈춤이다(방법론 원칙 5).
MODE_TICKS_SQL = """
    with tick as (
        select mode,
               coalesce(workflow_name, run_id::text) as tick,
               min(started_at) as started_at,
               max(ended_at) filter (where status in ('published', 'failed')) as ended_at,
               bool_or(status = 'published') as succeeded,
               bool_or(status = 'failed') as failed,
               coalesce(sum(published_count) filter (where status = 'published'), 0) as published
          from ingest.run
         where started_at >= %(since)s
         group by 1, 2
    )
    select mode,
           count(*) as ticks,
           count(*) filter (where failed and not succeeded) as failed,
           max(ended_at) filter (where succeeded) as last_success_at,
           max(ended_at) filter (where succeeded and published > 0) as last_productive_at,
           coalesce(sum(published), 0) as published
      from tick
     group by mode
     order by mode
"""

PRODUCTIVE_LOOKBACK = timedelta(days=7)


@dataclass(frozen=True)
class OpsStatus:
    now: datetime
    report: StatusReport
    last_round_at: datetime | None | Unavailable
    notifications: tuple[Mapping[str, Any], ...] | Unavailable
    modes: tuple[Mapping[str, Any], ...] | Unavailable
    cluster_now: tuple[Violation, ...]


def _explained(item: OpenViolation) -> OpenViolation:
    """원장 행에 사람 말 설명을 붙인다. 원장은 설명을 저장하지 않는다 — 선언이 소유한다(state.OpenViolation)."""
    for expectation in EXPECTATIONS:
        if item.expectation_key == expectation.key:
            return replace(item, explanation=expectation.explanation())
    if item.expectation_key == "cron-workflow":
        cron = item.key.split(":")[1] if item.key.count(":") >= 1 else "unknown"
        return replace(item, explanation=cron_explanation(cron, item.severity))
    # 백업·노드·배포·GitHub 위반의 설명은 판정 회차에만 있다. 지어내지 않고 원장의 문장을 그대로 싣는다.
    return replace(
        item,
        explanation=Explanation(
            what=item.title or item.key,
            impact=f"원장에 적힌 그대로: {item.detail}",
            urgency=urgency_for(item.severity),
        ),
    )


def _publication_from_ledger(
    run_query: QueryRunner, problems: Sequence[OpenViolation]
) -> PublicationFacts:
    """읽기 전용 계정은 core를 못 읽어 멈춘 발행 질의가 막힌다. 그 수는 같은 기대를 15분마다 돌린 원장에서 센다."""
    coverage = run_query(BACKFILL_SQL, {})[0]
    return PublicationFacts(
        stale_validated=sum(
            1 for item in problems if item.expectation_key == "stale-validated-publication"
        ),
        backfill_complete=int(coverage["complete"] or 0),
        backfill_total=int(coverage["total"] or 0),
        unresolved_exclusions=int(coverage["unresolved"] or 0),
        unresolved_windows=int(coverage["unresolved_windows"] or 0),
    )


def _rows(read: Callable[[], Sequence[Mapping[str, Any]]]) -> tuple[Mapping[str, Any], ...] | Unavailable:
    result = attempt(read)
    return result if isinstance(result, Unavailable) else tuple(result)


def collect_ops_status(
    *,
    environment: str,
    now: datetime,
    run_query: QueryRunner,
    sources: StatusSources,
    list_resources: ResourceLister | None,
) -> OpsStatus:
    ledger = PostgresViolationLedger(
        query=run_query,
        mutate=_refuse_write,
        environment=environment,
    )
    problems = attempt(ledger.read_open)
    local = now.astimezone(SEOUL)
    slot = ReportSlot(
        label="지금",
        due_at=now,
        start=local.replace(hour=0, minute=0, second=0, microsecond=0),
        end=now,
    )
    report = collect_status_report(
        environment=environment,
        slot=slot,
        now=now,
        run_query=run_query,
        sources=sources,
        problems=()
        if isinstance(problems, Unavailable)
        else tuple(_explained(item) for item in problems),
    )
    if isinstance(report.publication, Unavailable) and not isinstance(problems, Unavailable):
        report = replace(
            report,
            publication=attempt(lambda: _publication_from_ledger(run_query, problems)),
        )
    last_round = attempt(
        lambda: run_query(LAST_ROUND_SQL, {"environment": environment})[0]["last_round_at"]
    )
    return OpsStatus(
        now=now,
        report=report,
        last_round_at=last_round,
        notifications=_rows(
            lambda: run_query(
                NOTIFICATIONS_SQL,
                {"environment": environment, "since": now - timedelta(hours=24)},
            )
        ),
        modes=_rows(lambda: run_query(MODE_TICKS_SQL, {"since": now - PRODUCTIVE_LOOKBACK})),
        cluster_now=tuple(evaluate_cluster(list_resources, now=now))
        if list_resources is not None
        else (),
    )


def _refuse_write(_sql: str, _parameters: Mapping[str, Any]) -> list[dict[str, Any]]:
    raise PermissionError("ops:status는 읽기만 한다")


def _when(moment: object, now: datetime) -> str:
    if not isinstance(moment, datetime):
        return "없음"
    return f"{moment.astimezone(SEOUL):%m-%d %H:%M} ({age_text(moment, now).removesuffix('째')} 전)"


def _monitor_lines(status: OpsStatus) -> list[str]:
    last = status.last_round_at
    if isinstance(last, Unavailable):
        return [f"❌ 감시 회차: {last}"]
    if not isinstance(last, datetime):
        return ["❌ 감시 회차: 한 번도 돈 기록이 없음"]
    mark = "✅" if status.now - last <= MONITOR_STALE_AFTER else "❌"
    lines = [f"{mark} 감시 회차: 마지막 {_when(last, status.now)} — 열린 위반은 이 시각의 사실"]
    notes = status.notifications
    if isinstance(notes, Unavailable):
        return [*lines, f"⚠️ 알림 발송(24시간): {notes}"]
    failed = sum(int(row["failed"]) for row in notes)
    parts = ", ".join(f"{row['kind']} {row['sent']}" for row in notes) or "보낸 것 없음"
    lines.append(f"{'⚠️' if failed else '✅'} 알림 발송(24시간): {parts} · 실패 {failed}")
    if failed:
        error = next((row["last_error"] for row in notes if row["last_error"]), "")
        lines.append(f"   마지막 실패: {error}")
    return lines


def _mode_lines(status: OpsStatus) -> list[str]:
    modes = status.modes
    if isinstance(modes, Unavailable):
        return [f"수집 회차(7일): {modes}"]
    lines = ["수집 회차(7일, 모드별): 회차 · 실패 · 마지막 성공 · 마지막 공고 발행"]
    for row in modes:
        lines.append(
            f"· {row['mode']}: {row['ticks']}회 · 실패 {row['failed']} · "
            f"{_when(row['last_success_at'], status.now)} · {_when(row['last_productive_at'], status.now)}"
        )
    return lines


def _cluster_lines(status: OpsStatus) -> list[str]:
    found = status.cluster_now
    if not found:
        return ["✅ 지금 클러스터 판정(노드·배포·실패 회차·자물쇠): 위반 없음"]
    return [f"⚠️ 지금 클러스터 판정: {len(found)}건"] + [
        f"· {item.key} ({item.severity}) — {item.detail}" for item in found
    ]


def format_ops_status(status: OpsStatus) -> str:
    """상태 보고 본문 앞뒤에 원장 신선도·알림·모드별 회차·지금 클러스터 판정을 붙인다."""
    blocks = [
        "\n".join(_monitor_lines(status)),
        format_status_report(status.report),
        "\n".join(_mode_lines(status)),
        "\n".join(_cluster_lines(status)),
    ]
    return "\n\n".join(blocks)


def _plain(value: object) -> object:
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, timedelta):
        return value.total_seconds()
    if isinstance(value, Unavailable):
        return {"unavailable": value.reason}
    if isinstance(value, Decimal):
        # sum()이 numeric으로 돌려주는 건수. 정수가 아닌 값은 이 표에 없지만 잃지 않게 문자열로 남긴다.
        return int(value) if value == value.to_integral_value() else str(value)
    if isinstance(value, Mapping):
        return {str(key): _plain(item) for key, item in value.items()}
    if isinstance(value, (tuple, list)):
        return [_plain(item) for item in value]
    if hasattr(value, "__dataclass_fields__"):
        return {
            name: _plain(getattr(value, name))
            for name in value.__dataclass_fields__  # type: ignore[attr-defined]
            if name != "explanation"
        }
    return value


def ops_status_json(status: OpsStatus) -> dict[str, Any]:
    """기계가 읽는 같은 사실. 글과 같은 값을 담고, 모르는 값은 `{"unavailable": 이유}`다."""
    return {
        "now": status.now.isoformat(),
        "monitor": {
            "last_round_at": _plain(status.last_round_at),
            "stale_after_seconds": MONITOR_STALE_AFTER.total_seconds(),
        },
        "notifications_24h": _plain(status.notifications),
        "modes_7d": _plain(status.modes),
        "open_violations": _plain(status.report.problems),
        "report": {
            "text": format_status_report(status.report),
            "crawler": _plain(status.report.crawler),
            "publication": _plain(status.report.publication),
            "backend": _plain(status.report.backend),
            "database": _plain(status.report.database),
            "deploy": _plain(status.report.deploy),
        },
        "cluster_now": _plain(status.cluster_now),
    }
