"""모듈 책임: 노드·Argo Application·실패 회차를 정상·비정상으로 가르는 경계를 클러스터 없이 고정한다."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from eatbid.monitoring.cluster import (
    APPLICATIONS_PATH,
    CRON_WORKFLOWS_PATH,
    NODES_PATH,
    WORKFLOWS_PATH,
    evaluate_cluster,
    judge_applications,
    judge_cron_workflows,
    judge_nodes,
)

_지금 = datetime(2026, 9, 14, 12, 0, tzinfo=UTC)


def _노드(
    *, name: str = "eatbid-k3s", ready: str = "True", unschedulable: bool = False
) -> dict[str, Any]:
    return {
        "metadata": {"name": name},
        "spec": {"unschedulable": unschedulable},
        "status": {
            "conditions": [
                {"type": "MemoryPressure", "status": "False"},
                {"type": "Ready", "status": ready},
            ]
        },
    }


def _앱(
    *, name: str = "eatbid", sync: str = "Synced", health: str = "Healthy"
) -> dict[str, Any]:
    return {
        "metadata": {"name": name},
        "status": {"sync": {"status": sync}, "health": {"status": health}},
    }


def test_준비된_노드는_위반이_아니다() -> None:
    assert judge_nodes([_노드()]) == []


def test_준비되지_않은_노드를_잡는다() -> None:
    # 2026-09-10에 옛 VM 노드가 28시간 죽어 있었고 사용자가 물어서 알았다.
    위반 = judge_nodes([_노드(ready="False")])

    assert [v.key for v in 위반] == ["node-health:not-ready:eatbid-k3s"]
    assert "Ready=False" in 위반[0].detail


def test_Ready_조건이_아예_없으면_모른다고_보고_잡는다() -> None:
    위반 = judge_nodes([{"metadata": {"name": "낯선노드"}, "status": {}}])

    assert [v.key for v in 위반] == ["node-health:not-ready:낯선노드"]
    assert "Ready=unknown" in 위반[0].detail


def test_cordon된_노드도_알린다() -> None:
    # 되돌리는 것을 잊으면 다음 회차가 조용히 Pending으로 쌓인다.
    위반 = judge_nodes([_노드(unschedulable=True)])

    assert [v.key for v in 위반] == ["node-health:unschedulable:eatbid-k3s"]


def test_노드가_없는_것을_이상_없음으로_읽지_않는다() -> None:
    위반 = judge_nodes([])

    assert [v.key for v in 위반] == ["node-health:empty"]


def test_노드마다_key가_달라_여럿이_동시에_보인다() -> None:
    위반 = judge_nodes(
        [_노드(name="가", ready="False"), _노드(name="나", ready="Unknown")]
    )

    assert sorted(v.key for v in 위반) == [
        "node-health:not-ready:가",
        "node-health:not-ready:나",
    ]


def test_Synced이고_Healthy면_위반이_아니다() -> None:
    assert judge_applications([_앱()]) == []


def test_OutOfSync를_잡는다() -> None:
    # Synced가 곧 배포 digest 일치다. Argo CD가 이미 계산해 둔 답을 그대로 쓴다.
    위반 = judge_applications([_앱(sync="OutOfSync")])

    assert [v.key for v in 위반] == ["argocd-application:eatbid"]
    assert "sync=OutOfSync" in 위반[0].detail


def test_Degraded를_잡는다() -> None:
    위반 = judge_applications([_앱(health="Degraded")])

    assert [v.key for v in 위반] == ["argocd-application:eatbid"]


def test_동기화_중인_Progressing은_울리지_않는다() -> None:
    # 회차마다 울리면 배포할 때마다 알림이 온다.
    assert judge_applications([_앱(health="Progressing")]) == []


def test_Application이_하나도_없는_것을_이상_없음으로_읽지_않는다() -> None:
    assert [v.key for v in judge_applications([])] == ["argocd-application:empty"]


def _시각(minutes_ago: float) -> str:
    return (_지금 - timedelta(minutes=minutes_ago)).isoformat().replace("+00:00", "Z")


def _회차(
    *,
    cron: str | None = "eatbid-backfill-advance",
    phase: str = "Succeeded",
    minutes_ago: int = 10,
    finished_minutes_ago: int | None = None,
    name: str = "eatbid-backfill-advance-1789383600",
    message: str = "",
    template: str | None = None,
) -> dict[str, Any]:
    metadata: dict[str, Any] = {"name": name, "creationTimestamp": _시각(minutes_ago)}
    if cron is not None:
        metadata["labels"] = {"workflows.argoproj.io/cron-workflow": cron}
    status: dict[str, Any] = {"phase": phase, "message": message}
    if finished_minutes_ago is not None:
        status["finishedAt"] = _시각(finished_minutes_ago)
    workflow: dict[str, Any] = {"metadata": metadata, "status": status}
    if template is not None:
        workflow["spec"] = {"workflowTemplateRef": {"name": template}}
    return workflow


def test_성공한_회차만_있으면_위반이_없다() -> None:
    assert judge_cron_workflows([_회차()], now=_지금) == []


def test_회복하지_않은_실패는_회차_이름까지_key에_담아_잡는다() -> None:
    위반 = judge_cron_workflows(
        [_회차(phase="Failed", message="main: Error (exit code 64)")], now=_지금
    )

    assert [v.key for v in 위반] == [
        "cron-workflow:eatbid-backfill-advance:eatbid-backfill-advance-1789383600"
    ]
    assert "exit code 64" in 위반[0].detail
    assert "아직 회복 안 함" in 위반[0].detail


def test_실패_뒤_다음_감시_전에_성공이_와도_여유_안이면_알린다() -> None:
    """옛 판정은 cron마다 최신 회차 하나만 봐서 이 실패를 한 번도 알리지 못했다(#538).

    2026-12-09 17:35 KST 호스트 재시작으로 db-backup이 exit 143으로 죽었고, 다음 회차는 18:05 KST에 성공했다.
    감시가 그 사이 돌지 못했다고 치고 18:15 KST에 처음 본다.
    """
    지금 = datetime(2026, 12, 9, 9, 15, tzinfo=UTC)
    실패 = {
        "metadata": {
            "name": "eatbid-db-backup-1796803500",
            "creationTimestamp": "2026-12-09T08:05:00Z",
            "labels": {"workflows.argoproj.io/cron-workflow": "eatbid-db-backup"},
        },
        "status": {
            "phase": "Failed",
            "finishedAt": "2026-12-09T08:35:14Z",
            "message": "dump: Error (exit code 143)",
        },
    }
    성공 = {
        "metadata": {
            "name": "eatbid-db-backup-1796807100",
            "creationTimestamp": "2026-12-09T09:05:00Z",
            "labels": {"workflows.argoproj.io/cron-workflow": "eatbid-db-backup"},
        },
        "status": {"phase": "Succeeded", "finishedAt": "2026-12-09T09:12:40Z"},
    }

    위반 = judge_cron_workflows([실패, 성공], now=지금)

    assert [v.key for v in 위반] == [
        "cron-workflow:eatbid-db-backup:eatbid-db-backup-1796803500"
    ]
    assert "exit code 143" in 위반[0].detail
    assert "뒤_회차=회복" in 위반[0].detail
    # 여유가 지나면 회복한 실패는 닫힌다.
    assert judge_cron_workflows([실패, 성공], now=지금 + timedelta(minutes=30)) == []


def test_다음_회차까지_긴_cron의_실패는_다음_회차가_올_때까지_열려_있다() -> None:
    """replay-advance는 4시간마다다. 2026-12-09 07:25 UTC 회차가 08:35에 죽었고 다음은 11:25다."""
    실패 = {
        "metadata": {
            "name": "eatbid-replay-advance-1796801100",
            "creationTimestamp": "2026-12-09T07:25:01Z",
            "labels": {"workflows.argoproj.io/cron-workflow": "eatbid-replay-advance"},
        },
        "status": {"phase": "Failed", "finishedAt": "2026-12-09T08:35:14Z"},
    }
    마지막_예약 = {"eatbid-replay-advance": datetime(2026, 12, 9, 7, 25, 1, tzinfo=UTC)}

    세시간_뒤 = judge_cron_workflows(
        [실패],
        now=datetime(2026, 12, 9, 11, 0, tzinfo=UTC),
        last_scheduled=마지막_예약,
    )
    assert [v.key for v in 세시간_뒤] == [
        "cron-workflow:eatbid-replay-advance:eatbid-replay-advance-1796801100"
    ]

    다음_회차 = {
        "metadata": {
            "name": "eatbid-replay-advance-1796815500",
            "creationTimestamp": "2026-12-09T11:25:04Z",
            "labels": {"workflows.argoproj.io/cron-workflow": "eatbid-replay-advance"},
        },
        "status": {"phase": "Running"},
    }
    assert (
        judge_cron_workflows(
            [실패, 다음_회차], now=datetime(2026, 12, 9, 11, 30, tzinfo=UTC)
        )
        == []
    )


def test_뒤따른_성공이_지워져도_마지막_예약_시각으로_회복을_안다() -> None:
    # 성공은 1시간, 실패는 24시간 남는다. 뒤따른 성공들이 먼저 지워지면 남은 것 중 최신이 실패로 보인다.
    # 2026-09-14 21시에 poll-open이 05:50 실패 하나만 남은 꼴이었다.
    실패 = _회차(
        cron="eatbid-poll-open",
        phase="Failed",
        minutes_ago=370,
        finished_minutes_ago=368,
        name="eatbid-poll-open-1",
    )

    위반 = judge_cron_workflows(
        [실패],
        now=_지금,
        last_scheduled={"eatbid-poll-open": _지금 - timedelta(minutes=5)},
    )

    assert 위반 == []


def test_더_새_회차도_실패면_옛_실패도_회복이_아니다() -> None:
    위반 = judge_cron_workflows(
        [
            _회차(
                phase="Failed", minutes_ago=130, finished_minutes_ago=125, name="옛회차"
            ),
            _회차(
                phase="Error", minutes_ago=70, finished_minutes_ago=65, name="새회차"
            ),
        ],
        now=_지금,
        last_scheduled={"eatbid-backfill-advance": _지금 - timedelta(minutes=70)},
    )

    assert [v.key.rsplit(":", 1)[1] for v in 위반] == ["새회차", "옛회차"]


def test_회복하지_않은_실시간_수집_실패만_critical이다() -> None:
    poll = "eatbid-poll-open"
    회복_안_함 = judge_cron_workflows(
        [
            _회차(
                cron=poll,
                phase="Failed",
                minutes_ago=5,
                finished_minutes_ago=4,
                name="p1",
            )
        ],
        now=_지금,
    )
    회복함 = judge_cron_workflows(
        [
            _회차(
                cron=poll,
                phase="Failed",
                minutes_ago=15,
                finished_minutes_ago=14,
                name="p1",
            ),
            _회차(cron=poll, phase="Succeeded", minutes_ago=5, name="p2"),
        ],
        now=_지금,
    )

    assert [v.severity for v in 회복_안_함] == ["critical"]
    assert [v.severity for v in 회복함] == ["normal"]


def test_손으로_제출한_회차의_실패도_잡는다() -> None:
    # 에이전트가 재처리·닫기를 제출하고 떠나면 그 자리에서 보는 사람이 없다(#538).
    위반 = judge_cron_workflows(
        [
            _회차(
                cron=None,
                phase="Failed",
                minutes_ago=600,
                name="fail-release-x7k2p",
                template="eatbid-fail-release",
                message="child failed",
            )
        ],
        now=_지금,
    )

    assert [v.key for v in 위반] == ["workflow-failed:fail-release-x7k2p"]
    assert "템플릿=eatbid-fail-release" in 위반[0].detail
    assert 위반[0].severity == "normal"


def test_cron마다_따로_본다() -> None:
    위반 = judge_cron_workflows(
        [
            _회차(cron="가", phase="Failed", name="가회차"),
            _회차(cron="나", phase="Succeeded", name="나회차"),
            _회차(cron="다", phase="Error", name="다회차"),
        ],
        now=_지금,
    )

    assert sorted(v.key for v in 위반) == [
        "cron-workflow:가:가회차",
        "cron-workflow:다:다회차",
    ]


def test_남은_회차가_없으면_위반이_아니다() -> None:
    # 성공이 TTL로 지워진 것과 한 번도 안 돈 것을 구분할 수 없고, 구분할 수 없는 것을 위반이라
    # 부르면 매일 울린다. 회차를 아예 건너뛰는 사고는 capture-freshness가 DB 쪽에서 본다.
    assert judge_cron_workflows([], now=_지금) == []


def test_CronWorkflow_조회가_막히면_cron_판정은_모른다고_알린다() -> None:
    # 예약 시각 없이 판정하면 지워진 성공을 모르는 채 오래된 실패를 다시 연다.
    def 조회(path: str) -> list[dict[str, Any]]:
        if path == CRON_WORKFLOWS_PATH:
            raise PermissionError("cronworkflows is forbidden")
        if path == WORKFLOWS_PATH:
            return [_회차(phase="Failed", minutes_ago=300, finished_minutes_ago=290)]
        if path == NODES_PATH:
            return [_노드()]
        return [_앱()]

    키 = {v.key for v in evaluate_cluster(조회, now=_지금)}

    assert 키 == {"cron-workflow:check-failed"}


def test_한쪽_조회가_막혀도_다른_쪽_판정은_산다() -> None:
    # Application 읽기 권한만 빠져 있을 때 노드 상태까지 함께 모르는 상태가 되면 안 된다.
    def 조회(path: str) -> list[dict[str, Any]]:
        if path == APPLICATIONS_PATH:
            raise PermissionError("applications is forbidden")
        if path in (WORKFLOWS_PATH, CRON_WORKFLOWS_PATH):
            return []
        return [_노드(ready="False")]

    위반 = evaluate_cluster(조회, now=_지금)

    assert sorted(v.key for v in 위반) == [
        "argocd-application:check-failed",
        "node-health:not-ready:eatbid-k3s",
    ]


def test_셋_다_정상이면_아무것도_올리지_않는다() -> None:
    def 조회(path: str) -> list[dict[str, Any]]:
        if path == NODES_PATH:
            return [_노드()]
        if path == APPLICATIONS_PATH:
            return [_앱()]
        if path == CRON_WORKFLOWS_PATH:
            return []
        return [_회차()]

    assert evaluate_cluster(조회, now=_지금) == []
