"""모듈 책임: 마지막 백업이 제때, 제대로 된 크기로 R2에 놓였는지 객체 목록만 보고 판정한다.

왜 Workflow 성공이 아니라 객체를 보는가: 2026-09-10에 매시 백업이 권한 오류로 계속 실패했고 사람이
지켜보다 알았다. 그런데 실패하지 않으면서 쓸모없어지는 길도 있다 — 덤프가 0바이트로 올라가거나, 업로드는
성공했는데 pg_dump가 빈 결과를 냈거나. 복구에 쓰이는 것은 회차의 결론이 아니라 객체 자체이므로 객체를 본다.

왜 판정이 순수 함수인가: 임계와 문구는 R2 없이 검증할 수 있어야 한다. 목록 조회는 호출자가 넣는다.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from .expectations import Violation
from .explanation import Explanation, check_failed_explanation, explain

__all__ = [
    "APP_COPY",
    "BACKUP_EXPECTATIONS",
    "FULL_BACKUP",
    "BackupExpectation",
    "BackupObject",
    "ObjectLister",
    "evaluate_backups",
    "judge_backups",
]


@dataclass(frozen=True, slots=True)
class BackupObject:
    """백업 객체 하나에서 이 판정에 필요한 것만 가져온 값이다."""

    key: str
    last_modified: datetime
    size_bytes: int


@dataclass(frozen=True)
class BackupExpectation:
    key: str
    title: str
    runbook: str
    prefix: str
    stale_after: timedelta
    minimum_bytes: int
    stale_explanation: Explanation
    missing_explanation: Explanation
    too_small_explanation: Explanation
    severity: str = "critical"


ObjectLister = Callable[[BackupExpectation], Sequence[BackupObject]]

# 늦은 것·비어 있는 것·없는 것은 원인도 대응도 달라 key를 나눴고(judge_backups), 사람에게 하는 말도 다르다.
BACKUP_MISSING_EXPLANATION = explain(
    "DB 백업 파일이 하나도 없습니다",
    "지금 DB가 망가지면 되살릴 방법이 없습니다",
    severity="critical",
)
BACKUP_STALE_EXPLANATION = explain(
    "DB 백업이 3시간 넘게 새로 만들어지지 않았습니다",
    "지금 DB가 망가지면 마지막 백업 이후의 사용자 설정과 수집 결과를 잃습니다",
    severity="critical",
)
BACKUP_TOO_SMALL_EXPLANATION = explain(
    "마지막 DB 백업 파일이 비정상적으로 작습니다",
    "그 백업으로는 복구가 안 될 가능성이 큽니다. 앞선 정상 백업만 믿을 수 있습니다",
)


# 5분 사본은 매시 전체 백업 위에 더한 것이라 critical로 두지 않는다. 사본이 끊겨도 전체 백업이 살아 있고, 전체 백업이
# 함께 끊기면 `backup-freshness`가 critical로 알린다.
APP_COPY_MISSING_EXPLANATION = explain(
    "고객 기록 5분 사본이 하나도 없습니다",
    "지금 DB가 망가지면 마지막 전체 백업 뒤에 고객이 만든 기록을 잃습니다",
)
APP_COPY_STALE_EXPLANATION = explain(
    "고객 기록 5분 사본이 20분 넘게 새로 만들어지지 않았습니다",
    "지금 DB가 망가지면 고객이 만든 기록을 마지막 사본이나 전체 백업 시점까지만 되살립니다",
)
APP_COPY_TOO_SMALL_EXPLANATION = explain(
    "마지막 고객 기록 사본이 비정상적으로 작습니다",
    "그 사본으로는 되살리지 못할 수 있습니다. 앞선 사본을 써야 합니다",
)


# 상태 보고와 운영 명령은 "마지막 백업"을 전체 백업으로 읽으므로 tuple 순서가 아니라 이름으로 가리킨다.
FULL_BACKUP = BackupExpectation(
    key="backup-freshness",
    title="마지막 백업이 임계 시간 안에 있다",
    runbook="docs/operations/backup-and-restore.md",
    prefix="backup/postgres/hourly/",
    # 백업은 매시 5분에 돈다. 회차 둘을 놓칠 때까지 기다린다 — 한 회차 지연으로 울리면 재부팅이나
    # 잠깐의 노드 압박에도 알림이 오고, 그러면 사람이 이 알림을 무시하게 된다.
    stale_after=timedelta(hours=3),
    # 손실 허용치(RPO)가 1시간이므로 늦는 것만큼 비어 있는 것도 사고다. 1MiB는 "덤프가 헤더만 남고
    # 잘렸다"를 잡되 정상 크기의 변동에는 걸리지 않는 선이다. 지금 덤프는 GiB 단위다.
    minimum_bytes=1024 * 1024,
    stale_explanation=BACKUP_STALE_EXPLANATION,
    missing_explanation=BACKUP_MISSING_EXPLANATION,
    too_small_explanation=BACKUP_TOO_SMALL_EXPLANATION,
)
APP_COPY = BackupExpectation(
    key="app-copy-freshness",
    title="고객 기록 5분 사본이 임계 시간 안에 있다",
    runbook="docs/operations/backup-and-restore.md",
    prefix="backup/postgres/app/recent/",
    # 5분마다 뜬다. 네 회차를 내리 놓쳐야 울린다. 배포 중 잠금에 한두 번 막히는 것은 다음 회차가 메운다.
    stale_after=timedelta(minutes=20),
    # 빈 `app`도 표 정의와 대응표를 담아 이보다 크다.
    minimum_bytes=16 * 1024,
    stale_explanation=APP_COPY_STALE_EXPLANATION,
    missing_explanation=APP_COPY_MISSING_EXPLANATION,
    too_small_explanation=APP_COPY_TOO_SMALL_EXPLANATION,
    severity="normal",
)

BACKUP_EXPECTATIONS: tuple[BackupExpectation, ...] = (FULL_BACKUP, APP_COPY)


def judge_backups(
    expectation: BackupExpectation,
    objects: Sequence[BackupObject],
    *,
    now: datetime,
) -> list[Violation]:
    """가장 최근 객체 하나로 판정한다. 오래됐거나 너무 작으면 위반이다.

    객체가 하나도 없는 것은 위반이다. 워크플로가 한 번도 안 돈 워크플로와 달리, 백업은 이미 돌고 있다고
    선언된 일이라 "없음"이 곧 "복구할 수 없음"이다.
    """
    if not objects:
        return [
            Violation(
                key=f"{expectation.key}:missing",
                title=f"{expectation.title} — 백업 객체가 하나도 없다",
                runbook=expectation.runbook,
                detail=f"prefix={expectation.prefix}",
                severity=expectation.severity,
                explanation=expectation.missing_explanation,
            )
        ]

    newest = max(objects, key=lambda item: item.last_modified)
    age = now - newest.last_modified
    violations: list[Violation] = []
    if age >= expectation.stale_after:
        minutes = int(age.total_seconds() // 60)
        elapsed = f"{minutes // 60}시간" if minutes >= 60 else f"{minutes}분"
        violations.append(
            Violation(
                key=f"{expectation.key}:stale",
                severity=expectation.severity,
                title=f"{expectation.title} — 마지막 백업이 {elapsed} 전이다",
                runbook=expectation.runbook,
                detail=(
                    f"key={newest.key}, 크기={newest.size_bytes}바이트, "
                    f"마지막 성공={newest.last_modified.isoformat()}"
                ),
                explanation=expectation.stale_explanation,
            )
        )
    if newest.size_bytes < expectation.minimum_bytes:
        # 신선도와 key를 나눈다. 늦은 것과 비어 있는 것은 원인도 대응도 다르고, 같은 key를 쓰면
        # 상태 파일에서 한쪽이 다른 쪽을 덮어쓴다.
        violations.append(
            Violation(
                key=f"{expectation.key}:too-small",
                severity=expectation.severity,
                title=f"{expectation.title} — 마지막 백업이 너무 작다",
                runbook=expectation.runbook,
                detail=(
                    f"key={newest.key}, 크기={newest.size_bytes}바이트, "
                    f"최소={expectation.minimum_bytes}바이트"
                ),
                explanation=expectation.too_small_explanation,
            )
        )
    return violations


def evaluate_backups(
    list_objects: ObjectLister,
    expectations: Sequence[BackupExpectation] = BACKUP_EXPECTATIONS,
    *,
    now: datetime | None = None,
) -> list[Violation]:
    """각 백업 자리를 조회해 위반만 돌려준다. 조회가 실패하면 그 사실을 위반으로 올린다."""
    moment = now or datetime.now(UTC)
    violations: list[Violation] = []
    for expectation in expectations:
        try:
            objects = list_objects(expectation)
        except Exception as error:  # noqa: BLE001 - 어떤 실패든 사람에게 알린다
            violations.append(
                Violation(
                    key=f"{expectation.key}:check-failed",
                    title=f"기대 '{expectation.title}'를 평가하지 못했다",
                    runbook=expectation.runbook,
                    detail=f"{type(error).__name__}: {error}",
                    explanation=check_failed_explanation(expectation.title),
                )
            )
            continue
        violations.extend(judge_backups(expectation, objects, now=moment))
    return violations
