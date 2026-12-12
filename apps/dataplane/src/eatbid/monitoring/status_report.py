"""모듈 책임: 하루 두 번 상태 보고의 사실 묶음을 받아 구획마다 ✅/⚠️/❌와 사람 말 문장으로 조립하는 순수 함수를 소유한다.

왜 사실과 문구를 나누는가: 무엇을 세는지(status_collect·status_cluster)와 그것을 어떻게 판정해 말하는지(여기)는
바뀌는 이유가 다르다. 판정 경계와 4096자 제한은 DB·클러스터 없이 검증할 수 있어야 한다.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from .backup import BACKUP_EXPECTATIONS
from .notify import truncate
from .report_schedule import SEOUL, ReportSlot
from .status_facts import (
    ApplicationFacts,
    CrawlerFacts,
    DatabaseFacts,
    NodeDisk,
    PublicationFacts,
    ReconcileFacts,
    StatusReport,
    Unavailable,
    WatchFacts,
    WorkloadFacts,
)
from .status_problems import (
    FAIL,
    OK,
    WARN,
    handed_over_block,
    problem_block,
    problems_status,
)
from .tracked import split_tracked

_WORDS = {OK: "정상", WARN: "살펴볼 것 있음", FAIL: "문제 있음"}

# 보고와 알림이 서로 다른 선으로 판정하면 "보고는 ❌인데 알림이 없다"가 생긴다. 백업 기대의 임계를 그대로 쓴다.
BACKUP_STALE_AFTER = BACKUP_EXPECTATIONS[0].stale_after

DISK_WARN_PERCENT = 80
"""노드 디스크 사용률 경고선. 2026-10-07 물린 mart 사본이 90%까지 채웠을 때 손쓸 여유가 이 정도였다(EAT-303)."""

RECONCILE_RUNNING_GRACE = timedelta(hours=2)
"""일괄 대조가 결과 없이 이만큼 지나면 도는 중이 아니라 끝맺지 못한 것이다. 평소 3~5분 걸린다(2026-12 운영)."""


def _clock(moment: datetime) -> str:
    return moment.astimezone(SEOUL).strftime("%m-%d %H:%M")


def _minutes(span: timedelta) -> str:
    total = max(int(span.total_seconds() // 60), 0)
    if total < 60:
        return f"{total}분"
    hours, minutes = divmod(total, 60)
    return f"{hours}시간 {minutes}분" if minutes else f"{hours}시간"


def _size(size: int) -> str:
    gib = 1024**3
    if size >= gib:
        return f"{size // gib}.{size % gib * 10 // gib}GiB"
    return f"{size // 1024**2}MiB"


def _crawler(facts: CrawlerFacts | Unavailable, now: datetime) -> tuple[str, list[str]]:
    if isinstance(facts, Unavailable):
        return WARN, [f"· {facts}"]
    status = OK
    if facts.planned > 0 and facts.succeeded == 0 and facts.running == 0:
        status = FAIL
    elif facts.skipped or facts.failed or facts.unfinished:
        status = WARN
    outcomes = [f"성공 {facts.succeeded}", f"실패 {facts.failed}"]
    if facts.running:
        outcomes.append(f"진행 중 {facts.running}")
    if facts.unfinished:
        outcomes.append(f"결과 없이 끝남 {facts.unfinished}")
    lines = [
        f"· 정시 수집: 계획 {facts.planned}회 중 {facts.started}회 실행 ({', '.join(outcomes)})",
        f"· 건너뛴 예약: {facts.skipped}회"
        + (
            " — 앞 회차가 길어 겹친 예약은 기록 없이 건너뜁니다"
            if facts.skipped
            else ""
        ),
        "· 마지막 성공: "
        + (
            f"{_clock(facts.last_success_at)} ({_minutes(now - facts.last_success_at)} 전)"
            if facts.last_success_at is not None
            else "기록 없음"
        ),
    ]
    if facts.average_duration is not None and facts.longest_duration is not None:
        lines.append(
            f"· 회차 소요: 평균 {_minutes(facts.average_duration)}, 최장 {_minutes(facts.longest_duration)}"
        )
    else:
        lines.append("· 회차 소요: 끝난 회차 없음")
    lines.append(
        f"· 발행된 공고: {facts.published:,}건 · 발행에서 뺀 공고: {facts.excluded:,}건"
    )
    watch_status, watch_line = _watch(facts.watch)
    lines.append(watch_line)
    if watch_status != OK and status == OK:
        status = WARN
    reconcile = facts.reconcile
    if reconcile is None:
        # 07:00 재대조는 두 보고 기간에 모두 들어 있다. 기간에 없으면 돌지 않은 것이다.
        status = FAIL if status == FAIL else WARN
        lines.append("· 일괄 대조: 이 기간에 돌지 않음")
    else:
        lines.append(_reconcile_line(reconcile, now))
        if reconcile.status != "published" and not _reconcile_running(reconcile, now):
            status = FAIL if status == FAIL else WARN
    return status, lines


def _watch(facts: WatchFacts | Unavailable | None) -> tuple[str, str]:
    """감시 줄 한 줄이다. 실패와 줄 없음(죽은 회차·건너뛴 예약)은 원인이 달라 따로 적는다. 경보는 이 줄이 아니라 기대가 한다."""
    if isinstance(facts, Unavailable):
        return WARN, f"· 감시 줄: {facts}"
    if facts is None:
        return OK, "· 감시 줄: 이 기간 기록 없음"
    outcomes = [
        f"발행 {facts.published}",
        f"새 공고 없음 {facts.no_new}",
        f"보류 {facts.held}",
        f"멈춤 {facts.paused}",
        f"실패 {facts.failed}",
        f"줄 없음 {facts.missing}",
    ]
    line = (
        f"· 감시 줄: {facts.recorded}회 ({', '.join(outcomes)}) · "
        f"새 공고 {facts.new_count:,}건 · eaT 호출 {facts.source_calls:,}회"
    )
    return (WARN if facts.failed or facts.missing else OK), line


def _reconcile_running(reconcile: ReconcileFacts, now: datetime) -> bool:
    return (
        reconcile.ended_at is None
        and now - reconcile.started_at < RECONCILE_RUNNING_GRACE
    )


def _reconcile_line(reconcile: ReconcileFacts, now: datetime) -> str:
    """일괄 대조 한 줄. 결과(성공·실패·도는 중·결과 없이 끝남)마다 같이 적을 숫자가 다르다 — 성공일 때만 공고 수가
    뜻이 있고, 끝나지 않은 회차에 "공고 0건"을 붙이면 0건을 받은 것처럼 읽힌다(2026-12-08 보고, #388)."""
    head = f"· 일괄 대조({_clock(reconcile.started_at)}): "
    if reconcile.status == "published" and reconcile.ended_at is not None:
        took = _minutes(reconcile.ended_at - reconcile.started_at)
        return head + f"성공 · 공고 {reconcile.published:,}건 반영 · {took} 걸림"
    if reconcile.status == "failed":
        return head + "실패 — 이 기간 바뀐 공고 내용이 반영되지 않았습니다"
    if _reconcile_running(reconcile, now):
        return head + f"도는 중 ({_minutes(now - reconcile.started_at)}째)"
    return (
        head
        + f"결과 없이 끝남 — {_minutes(now - reconcile.started_at)} 지나도 성공·실패 기록이 없습니다"
    )


def _publication(facts: PublicationFacts | Unavailable) -> tuple[str, list[str]]:
    if isinstance(facts, Unavailable):
        return WARN, [f"· {facts}"]
    status = WARN if facts.stale_validated or facts.unresolved_exclusions else OK
    return status, [
        f"· 검사 통과 뒤 멈춘 발행: {facts.stale_validated}건",
        f"· 과거 공고 달 창 완결: {facts.backfill_complete}/{facts.backfill_total}",
        f"· 아직 못 채운 제외 공고: {facts.unresolved_exclusions}건"
        + (f"(창 {facts.unresolved_windows}개)" if facts.unresolved_exclusions else ""),
    ]


def _backend(
    facts: tuple[WorkloadFacts, ...] | Unavailable, slot: ReportSlot
) -> tuple[str, list[str]]:
    if isinstance(facts, Unavailable):
        return WARN, [f"· {facts}"]
    status = OK
    lines: list[str] = []
    for workload in facts:
        http = workload.http_status
        http_ok = isinstance(http, int) and http < 400
        if workload.ready < workload.desired or (isinstance(http, int) and not http_ok):
            status = FAIL
        elif isinstance(http, Unavailable) and status == OK:
            status = WARN
        restarted = (
            workload.last_restart_at is not None
            and workload.last_restart_at >= slot.start
        )
        if restarted and status == OK:
            status = WARN
        restart_note = (
            f", 마지막 재시작 {_clock(workload.last_restart_at)}"
            if workload.last_restart_at is not None
            else ""
        )
        lines.append(
            f"· {workload.name}: 준비 {workload.ready}/{workload.desired}, 재시작 {workload.restarts}회"
            f"{restart_note}, 응답 {http if isinstance(http, int) else str(http)}"
        )
    return status, lines


def _database(facts: DatabaseFacts, now: datetime) -> tuple[str, list[str]]:
    status = OK
    size = facts.size_bytes
    size_text = _size(size) if isinstance(size, int) else str(size)
    disk = facts.disk
    if isinstance(disk, NodeDisk) and disk.size_bytes > 0:
        used = (disk.size_bytes - disk.available_bytes) * 100 // disk.size_bytes
        if used >= DISK_WARN_PERCENT:
            status = WARN
        lines = [
            (
                f"· 디스크: {_size(disk.available_bytes)} 남음 / 전체 {_size(disk.size_bytes)} "
                f"(사용 {used}%, 경고선 {DISK_WARN_PERCENT}%) · 그중 DB {size_text}"
            )
        ]
    else:
        status = WARN
        lines = [f"· 디스크: {disk} · DB {size_text}"]
    if isinstance(size, Unavailable):
        status = WARN
    backup = facts.last_backup_at
    if isinstance(backup, Unavailable):
        status = WARN if status == OK else status
        lines.append(f"· 마지막 백업: {backup}")
    elif backup is None:
        status = FAIL
        lines.append("· 마지막 백업: 없음")
    else:
        if now - backup >= BACKUP_STALE_AFTER:
            status = FAIL
        lines.append(f"· 마지막 백업: {_clock(backup)} ({_minutes(now - backup)} 전)")
    return status, lines


def _deploy(facts: tuple[ApplicationFacts, ...] | Unavailable) -> tuple[str, list[str]]:
    if isinstance(facts, Unavailable):
        return WARN, [f"· {facts}"]
    if not facts:
        return FAIL, ["· Argo CD 앱이 하나도 없음"]
    status = OK
    lines: list[str] = []
    for app in facts:
        if app.sync != "Synced" or app.health not in {"Healthy", "Progressing"}:
            status = FAIL
        elif app.health == "Progressing" and status == OK:
            status = WARN
        revision = f", 커밋 {app.revision[:7]}" if app.revision else ""
        lines.append(f"· {app.name}: {app.sync}·{app.health}{revision}")
        lines.extend(f"  {image}" for image in app.images)
    return status, lines


def section_statuses(report: StatusReport) -> tuple[tuple[str, str, list[str]], ...]:
    """구획마다 (이름, 판정, 문장들). 검사와 조립이 같은 판정을 쓰게 한 자리에 둔다."""
    return (
        ("크롤러", *_crawler(report.crawler, report.now)),
        ("발행", *_publication(report.publication)),
        ("백엔드·웹", *_backend(report.backend, report.slot)),
        ("DB", *_database(report.database, report.now)),
        ("배포", *_deploy(report.deploy)),
    )


def format_status_report(report: StatusReport) -> str:
    """보고 한 통. 전체 한 줄 → 구획 다섯 → 열린 문제 → issue로 넘긴 문제 순이며, 전체 줄의 표시는 가장 나쁜 판정을
    따른다. 넘긴 문제는 판정에 넣지 않는다(tracked.py)."""
    problems, handed_over = split_tracked(report.problems)
    sections = section_statuses(report)
    marks = [status for _, status, _ in sections] + [problems_status(problems)]
    troubled = [name for name, status, _ in sections if status != OK]
    if problems:
        troubled.append("열린 문제")
    worst = FAIL if FAIL in marks else WARN if WARN in marks else OK
    overall = (
        f"{OK} 전체 정상"
        if worst == OK
        else f"{worst} 살펴볼 곳 {len(troubled)}곳: {', '.join(troubled)}"
    )
    slot = report.slot
    header = (
        f"[{report.environment}] {slot.label} 상태 보고 · "
        f"{_clock(slot.start)} ~ {_clock(slot.end)}\n{overall}"
    )
    body = "".join(
        f"\n\n{status} {name} — {_WORDS[status]}\n" + "\n".join(lines)
        for name, status, lines in sections
    )
    handed = handed_over_block(handed_over, report.now)
    return truncate(
        header
        + body
        + "\n\n"
        + problem_block(problems, report.now)
        + (f"\n\n{handed}" if handed else "")
    )
