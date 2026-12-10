"""모듈 책임: 노드·Argo CD Application·cron 회차가 정상인지를 Kubernetes API가 준 상태만 보고 판정한다.

왜 이 셋인가: 전부 DB에 흔적을 남기지 않는 사고다. 2026-09-10에 옛 VM 노드가 28시간 죽어 있었고 사용자가
물어서 알았다 — 노드가 죽으면 이상한 행이 생기는 게 아니라 새 행이 안 생긴다. Application은 저장소와
클러스터가 벌어진 것을 Argo CD가 이미 계산해 둔 답이다. cron 회차는 기동 전에 죽으면 `ingest.run`조차
만들지 못한다(2026-09-14 전진 cron이 설정 검증에서 exit 64). 끝난 단계가 자물쇠를 놓지 않으면 기다리는 회차는
실패도 하지 않고 새 행도 만들지 않는다(2026-10-14~16, 35시간).

왜 판정이 순수 함수인가: Ready·Synced·실패의 경계는 클러스터 없이 검증할 수 있어야 한다. 조회는
호출자가 넣는다.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from .cluster_explanations import (
    APPLICATION_DRIFT_EXPLANATION,
    APPLICATION_EMPTY_EXPLANATION,
    LIVE_CRON,
    NODE_CORDONED_EXPLANATION,
    NODE_EMPTY_EXPLANATION,
    NODE_NOT_READY_EXPLANATION,
    cron_explanation,
    stuck_lock_explanation,
    submitted_run_explanation,
)
from .expectations import Violation
from .explanation import check_failed_explanation
from .stuck_locks import find_stuck_locks

__all__ = [
    "APPLICATION_RUNBOOK",
    "CRON_RUNBOOK",
    "CRON_WORKFLOWS_PATH",
    "FAILED_RUN_GRACE",
    "NODE_RUNBOOK",
    "ResourceLister",
    "evaluate_cluster",
    "judge_applications",
    "judge_cron_workflows",
    "judge_nodes",
    "judge_stuck_locks",
    "last_scheduled_times",
]

NODE_RUNBOOK = "docs/operations/k3s-hyperv-vm.md"
APPLICATION_RUNBOOK = "docs/operations/ci-gate-failure-response.md"
CRON_RUNBOOK = "docs/operations/collection-runbook.md"

ResourceLister = Callable[[str], Sequence[Mapping[str, Any]]]
"""API 경로 하나를 받아 그 목록의 `items`를 돌려준다. 경로를 문자열로 두는 이유는 노드와 Application이
서로 다른 API group에 있고, 그 차이를 이 모듈이 알 필요가 없기 때문이다."""

NODES_PATH = "/api/v1/nodes"
APPLICATIONS_PATH = "/apis/argoproj.io/v1alpha1/namespaces/argocd/applications"
WORKFLOWS_PATH = "/apis/argoproj.io/v1alpha1/namespaces/eatbid/workflows"

CRON_LABEL = "workflows.argoproj.io/cron-workflow"

CRON_WORKFLOWS_PATH = "/apis/argoproj.io/v1alpha1/namespaces/eatbid/cronworkflows"

# 회복한 실패도 끝난 뒤 이만큼은 위반으로 낸다. 감시는 15분마다 돌므로 세 번 볼 기회다. 이 여유가 없으면 실패 뒤
# 다음 감시 전에 성공이 오는 회차(10분 주기 lock-release)는 한 번도 알림에 닿지 못한다(#538). 45분은 critical
# 재알림 간격(1시간)보다 짧아야 한다 — 길면 이미 회복한 poll-open 실패가 "아직 열림"으로 다시 울린다.
# 감시가 45분 넘게 돌지 못하면 그 사이 회복한 실패는 놓칠 수 있다. 그 공백은 바깥 심장박동이 알린다(heartbeat.py).
FAILED_RUN_GRACE = timedelta(minutes=45)

_FAILED_PHASES: frozenset[str] = frozenset({"Failed", "Error"})


def _name(resource: Mapping[str, Any]) -> str:
    metadata = resource.get("metadata")
    if isinstance(metadata, Mapping):
        return str(metadata.get("name") or "unknown")
    return "unknown"


def _metadata(resource: Mapping[str, Any]) -> Mapping[str, Any]:
    metadata = resource.get("metadata")
    return metadata if isinstance(metadata, Mapping) else {}


def _created_at(resource: Mapping[str, Any]) -> datetime | None:
    raw = _metadata(resource).get("creationTimestamp")
    if not isinstance(raw, str) or not raw:
        return None
    try:
        moment = datetime.fromisoformat(raw)
    except ValueError:
        return None
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=UTC)


def _instant(raw: object) -> datetime | None:
    if not isinstance(raw, str) or not raw:
        return None
    try:
        moment = datetime.fromisoformat(raw)
    except ValueError:
        return None
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=UTC)


def _phase(resource: Mapping[str, Any]) -> str:
    status = resource.get("status")
    return str(status.get("phase") or "") if isinstance(status, Mapping) else ""


def _finished_at(resource: Mapping[str, Any]) -> datetime | None:
    status = resource.get("status")
    finished = (
        _instant(status.get("finishedAt")) if isinstance(status, Mapping) else None
    )
    return finished or _created_at(resource)


def _cron_of(resource: Mapping[str, Any]) -> str | None:
    labels = _metadata(resource).get("labels")
    cron = labels.get(CRON_LABEL) if isinstance(labels, Mapping) else None
    return cron if isinstance(cron, str) and cron else None


def last_scheduled_times(
    cron_workflows: Sequence[Mapping[str, Any]],
) -> dict[str, datetime]:
    """CronWorkflow마다 마지막으로 회차를 만든 시각(`status.lastScheduledTime`)."""
    times: dict[str, datetime] = {}
    for cron_workflow in cron_workflows:
        status = cron_workflow.get("status")
        moment = (
            _instant(status.get("lastScheduledTime"))
            if isinstance(status, Mapping)
            else None
        )
        if moment is not None:
            times[_name(cron_workflow)] = moment
    return times


def _recovered(
    failed: Mapping[str, Any],
    runs: Sequence[Mapping[str, Any]],
    last_scheduled: datetime | None,
) -> bool:
    """실패한 cron 회차 뒤에 같은 cron의 더 새 회차가 있고 그것이 실패가 아니면 회복이다.

    왜 CronWorkflow의 마지막 예약 시각까지 보는가: 성공 회차는 1시간, 실패는 24시간 남는다(ttlStrategy). 뒤따른
    성공이 먼저 지워지면 남은 객체만으로는 실패가 "가장 최근"처럼 보인다 — 2026-09-14 21시에 poll-open이 05:50 실패
    하나만 남은 꼴이었다. 마지막 예약이 남은 회차보다 새로우면 그 회차는 이미 지워진 것이고, 실패는 24시간 남으므로
    지워졌다는 것은 실패가 아니었다는 뜻이다.
    """
    created = _created_at(failed)
    if created is None:
        return False
    later = [run for run in runs if (_created_at(run) or created) > created]
    newest = max(later, key=lambda run: _created_at(run) or created, default=None)
    if newest is not None and _phase(newest) in _FAILED_PHASES:
        return False
    newest_seen = _created_at(newest) if newest is not None else created
    if (
        last_scheduled is not None
        and newest_seen is not None
        and last_scheduled > newest_seen
    ):
        return True
    return newest is not None


def judge_cron_workflows(
    workflows: Sequence[Mapping[str, Any]],
    *,
    now: datetime,
    last_scheduled: Mapping[str, datetime] | None = None,
) -> list[Violation]:
    """Failed·Error로 끝난 회차를 하나씩 위반으로 돌려준다. 모든 실패가 적어도 한 번은 알림에 닿게 하는 것이 목적이다.

    옛 판정은 cron마다 가장 최근 회차 하나만 봤다. 그래서 실패 뒤 다음 감시 전에 성공이 오면 실패가 한 번도 보이지
    않았고, 손으로 제출한 회차는 아예 보지 않았다(#538). 지금은 회차마다 key가 다르고 다음 셋 중 하나면 위반이다.

    - cron 회차가 아직 회복하지 않았다(_recovered). 회복하면 닫히고 해소 알림이 나간다.
    - cron 회차가 회복했어도 끝난 지 `FAILED_RUN_GRACE`가 지나지 않았다. 감시 사이에 묻히지 않게 하는 여유다.
    - cron이 아닌 회차(사람·에이전트가 제출한 재처리·백필·닫기)다. 다음 회차라는 것이 없으므로 회차 객체가 남아 있는
      동안(지우거나 실패 보존 24시간이 지날 때까지) 열려 있다. 제출한 쪽이 그 자리에서 본다는 가정은 에이전트가
      제출하고 떠나는 지금은 맞지 않는다.

    critical은 회복하지 않은 실시간 수집(poll-open) 회차뿐이다(ADR 0054 결정 1).
    """
    scheduled = last_scheduled or {}
    by_cron: dict[str, list[Mapping[str, Any]]] = {}
    for workflow in workflows:
        cron = _cron_of(workflow)
        if cron is not None:
            by_cron.setdefault(cron, []).append(workflow)

    violations: list[Violation] = []
    for workflow in sorted(workflows, key=_name):
        phase = _phase(workflow)
        if phase not in _FAILED_PHASES:
            continue
        status = workflow.get("status")
        message = (
            str(status.get("message") or "") if isinstance(status, Mapping) else ""
        )
        name = _name(workflow)
        cron = _cron_of(workflow)
        if cron is None:
            template = workflow.get("spec")
            reference = (
                template.get("workflowTemplateRef")
                if isinstance(template, Mapping)
                else None
            )
            origin = (
                str(reference.get("name"))
                if isinstance(reference, Mapping) and reference.get("name")
                else "unknown"
            )
            violations.append(
                Violation(
                    key=f"workflow-failed:{name}",
                    title="손으로 제출한 회차가 끝까지 갔다",
                    runbook=CRON_RUNBOOK,
                    detail=f"회차={name}, 템플릿={origin}, 상태={phase}, 사유={message or 'unknown'}",
                    explanation=submitted_run_explanation(name),
                )
            )
            continue
        recovered = _recovered(workflow, by_cron[cron], scheduled.get(cron))
        finished = _finished_at(workflow)
        recent = finished is not None and now - finished < FAILED_RUN_GRACE
        if recovered and not recent:
            continue
        severity = "critical" if cron == LIVE_CRON and not recovered else "normal"
        violations.append(
            Violation(
                key=f"cron-workflow:{cron}:{name}",
                title=f"{cron}의 회차가 끝까지 갔다",
                runbook=CRON_RUNBOOK,
                detail=(
                    f"회차={name}, 상태={phase}, 사유={message or 'unknown'}, "
                    f"뒤_회차={'회복' if recovered else '아직 회복 안 함'}"
                ),
                severity=severity,
                explanation=cron_explanation(cron, severity),
            )
        )
    return violations


def judge_nodes(nodes: Sequence[Mapping[str, Any]]) -> list[Violation]:
    """`Ready`가 아니거나 스케줄이 막힌 노드를 위반으로 돌려준다.

    노드가 0개인 것도 위반이다. 목록이 비었다는 것은 클러스터가 비었다는 뜻이고, 그것을 "이상 없음"으로
    읽으면 가장 큰 사고가 가장 조용해진다.
    """
    if not nodes:
        return [
            Violation(
                key="node-health:empty",
                title="노드가 하나도 없다",
                runbook=NODE_RUNBOOK,
                detail="Kubernetes API가 노드를 하나도 돌려주지 않았다",
                severity="critical",
                explanation=NODE_EMPTY_EXPLANATION,
            )
        ]

    violations: list[Violation] = []
    for node in nodes:
        name = _name(node)
        status = node.get("status")
        conditions = status.get("conditions") if isinstance(status, Mapping) else None
        ready = "unknown"
        for condition in conditions or ():
            if isinstance(condition, Mapping) and condition.get("type") == "Ready":
                ready = str(condition.get("status") or "unknown")
                break
        spec = node.get("spec")
        unschedulable = (
            bool(spec.get("unschedulable")) if isinstance(spec, Mapping) else False
        )

        if ready != "True":
            violations.append(
                Violation(
                    key=f"node-health:not-ready:{name}",
                    title="노드가 정상이다",
                    runbook=NODE_RUNBOOK,
                    detail=f"노드={name}, Ready={ready}",
                    severity="critical",
                    explanation=NODE_NOT_READY_EXPLANATION,
                )
            )
        elif unschedulable:
            # Ready이면서 스케줄이 막힌 상태는 사람이 의도적으로 cordon한 것일 수도 있다. 그래도
            # 알린다 — 되돌리는 것을 잊으면 다음 회차가 조용히 Pending으로 쌓인다.
            violations.append(
                Violation(
                    key=f"node-health:unschedulable:{name}",
                    title="노드가 새 파드를 받는다",
                    runbook=NODE_RUNBOOK,
                    detail=f"노드={name}, cordon됨",
                    severity="critical",
                    explanation=NODE_CORDONED_EXPLANATION,
                )
            )
    return violations


def judge_applications(applications: Sequence[Mapping[str, Any]]) -> list[Violation]:
    """`Synced`가 아니거나 `Healthy`가 아닌 Application을 위반으로 돌려준다.

    `Synced`가 곧 배포 digest 일치다. Argo CD가 라이브 리소스와 `deploy/prod`의 manifest를 비교해 둔
    답이므로 image digest 드리프트를 여기서 함께 받는다 — 우리가 kustomization을 다시 읽어 비교하면
    같은 질문의 답이 둘이 되고, 둘이 어긋나는 날 어느 쪽이 맞는지 알 방법이 없다.
    """
    if not applications:
        return [
            Violation(
                key="argocd-application:empty",
                title="Argo CD Application이 하나도 없다",
                runbook=APPLICATION_RUNBOOK,
                detail="Kubernetes API가 Application을 하나도 돌려주지 않았다",
                severity="critical",
                explanation=APPLICATION_EMPTY_EXPLANATION,
            )
        ]

    violations: list[Violation] = []
    for application in applications:
        name = _name(application)
        status = application.get("status")
        sync = "unknown"
        health = "unknown"
        if isinstance(status, Mapping):
            sync_block = status.get("sync")
            if isinstance(sync_block, Mapping):
                sync = str(sync_block.get("status") or "unknown")
            health_block = status.get("health")
            if isinstance(health_block, Mapping):
                health = str(health_block.get("status") or "unknown")

        # `Progressing`은 동기화 도중의 정상 상태다. 회차마다 울리면 배포할 때마다 알림이 온다.
        if sync != "Synced" or health not in {"Healthy", "Progressing"}:
            violations.append(
                Violation(
                    key=f"argocd-application:{name}",
                    title="Argo CD Application이 저장소와 같고 정상이다",
                    runbook=APPLICATION_RUNBOOK,
                    detail=f"application={name}, sync={sync}, health={health}",
                    severity="critical",
                    explanation=APPLICATION_DRIFT_EXPLANATION,
                )
            )
    return violations


def judge_stuck_locks(
    workflows: Sequence[Mapping[str, Any]],
    *,
    now: datetime,
) -> list[Violation]:
    """끝난 단계가 자물쇠를 놓지 않은 회차를 critical로 알린다(EAT-361).

    대기는 실패가 아니라서 다른 기대가 원인을 말하지 못한다 — 2026-10-15에는 공고 수집 멈춤 경보가 열 번 울렸지만 무엇이
    막고 있는지는 어디에도 없었다. 그래서 막은 회차 이름과 푸는 명령을 detail에 적는다.
    """
    violations: list[Violation] = []
    by_workflow: dict[str, list[Any]] = {}
    for stuck in find_stuck_locks(workflows, now=now):
        by_workflow.setdefault(stuck.workflow, []).append(stuck)
    for workflow, items in sorted(by_workflow.items()):
        first = items[0]
        locks = ", ".join(sorted({item.lock.rsplit("/", 1)[-1] for item in items}))
        since = first.since.isoformat() if first.since is not None else "unknown"
        remedy = (
            f'kubectl -n eatbid patch wf {workflow} --type merge -p \'{{"spec":{{"shutdown":"Terminate"}}}}\''
            if first.releasable
            else f"kubectl -n eatbid delete wf {workflow} 뒤 workflow-controller rollout restart(runbook §4.4)"
        )
        violations.append(
            Violation(
                key=f"stuck-lock:{workflow}",
                title="끝난 단계가 자물쇠를 오래 쥐고 있지 않다",
                runbook=CRON_RUNBOOK,
                detail=f"회차={workflow}, 자물쇠={locks}, 보유 단계 상태={first.holder_phase}, 그때부터={since}, 푸는 법={remedy}",
                severity="critical",
                explanation=stuck_lock_explanation(
                    first.cron or workflow, locks, releasable=first.releasable
                ),
            )
        )
    return violations


def evaluate_cluster(
    list_resources: ResourceLister, *, now: datetime | None = None
) -> list[Violation]:
    """노드·Application·cron 회차·자물쇠 보유를 조회해 위반만 돌려준다.

    판정마다 따로 감싸는 이유는 한쪽 조회가 막혀도 나머지 판정은 살아야 하기 때문이다. Application 읽기
    권한만 빠져 있을 때 노드 상태까지 함께 모르는 상태가 되면 안 된다.
    """
    moment = now or datetime.now(UTC)
    violations: list[Violation] = []
    for path, key, title, runbook, judge in (
        (NODES_PATH, "node-health", "노드가 정상이다", NODE_RUNBOOK, judge_nodes),
        (
            APPLICATIONS_PATH,
            "argocd-application",
            "Argo CD Application이 저장소와 같고 정상이다",
            APPLICATION_RUNBOOK,
            judge_applications,
        ),
        (
            WORKFLOWS_PATH,
            "cron-workflow",
            "cron·제출 회차가 끝까지 갔다",
            CRON_RUNBOOK,
            lambda items: judge_cron_workflows(
                items,
                now=moment,
                last_scheduled=last_scheduled_times(
                    list_resources(CRON_WORKFLOWS_PATH)
                ),
            ),
        ),
        (
            WORKFLOWS_PATH,
            "stuck-lock",
            "끝난 단계가 자물쇠를 오래 쥐고 있지 않다",
            CRON_RUNBOOK,
            lambda items: judge_stuck_locks(items, now=moment),
        ),
    ):
        # 판정 안에서 더 읽는 것(cron 회차의 CronWorkflow 예약 시각)도 같은 try 안에 둔다. 그 조회가 막혔는데
        # 판정을 그대로 돌리면 지워진 성공을 모르는 채 오래된 실패를 "회복 안 함"으로 다시 연다.
        try:
            items = list_resources(path)
            found = judge(items)
        except Exception as error:  # noqa: BLE001 - 어떤 실패든 사람에게 알린다
            violations.append(
                Violation(
                    key=f"{key}:check-failed",
                    title=f"기대 '{title}'를 평가하지 못했다",
                    runbook=runbook,
                    detail=f"{type(error).__name__}: {error}",
                    explanation=check_failed_explanation(title),
                )
            )
            continue
        violations.extend(found)
    return violations
