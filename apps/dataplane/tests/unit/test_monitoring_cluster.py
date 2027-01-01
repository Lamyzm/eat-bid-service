"""모듈 책임: 노드와 Argo Application을 정상·비정상으로 가르는 경계를 클러스터 없이 고정한다."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from eatbid.monitoring.cluster import (
    APPLICATIONS_PATH,
    NODES_PATH,
    WORKFLOWS_PATH,
    evaluate_cluster,
    judge_applications,
    judge_cron_workflows,
    judge_nodes,
)
from eatbid.monitoring.repeat_policy import due_repeats
from eatbid.monitoring.state import OpenViolation, diff_violations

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


def _회차(
    *,
    cron: str | None = "eatbid-backfill-advance",
    phase: str = "Succeeded",
    minutes_ago: int = 10,
    name: str = "eatbid-backfill-advance-1789383600",
    message: str = "",
) -> dict[str, Any]:
    metadata: dict[str, Any] = {
        "name": name,
        "creationTimestamp": (_지금 - timedelta(minutes=minutes_ago))
        .isoformat()
        .replace("+00:00", "Z"),
    }
    if cron is not None:
        metadata["labels"] = {"workflows.argoproj.io/cron-workflow": cron}
    return {"metadata": metadata, "status": {"phase": phase, "message": message}}


def test_최근_회차가_성공이면_위반이_없다() -> None:
    assert judge_cron_workflows([_회차()], now=_지금) == []


def test_최근_회차가_실패하면_cron_이름으로_잡는다() -> None:
    위반 = judge_cron_workflows(
        [_회차(phase="Failed", message="main: Error (exit code 64)")], now=_지금
    )

    assert [v.key for v in 위반] == ["cron-workflow:eatbid-backfill-advance"]
    assert "exit code 64" in 위반[0].detail


def test_보존_편향_때문에_오래된_실패는_울리지_않는다() -> None:
    # 성공은 1시간, 실패는 24시간 남는다. 뒤따른 성공들이 먼저 지워지므로 "남은 것 중 최신이 실패"는
    # 시간이 지나면 반드시 참이 된다. 2026-09-14 21시에 poll-open이 정확히 그 모양이었다.
    위반 = judge_cron_workflows(
        [_회차(cron="eatbid-poll-open", phase="Failed", minutes_ago=370)], now=_지금
    )

    assert 위반 == []


def test_성공이_실패보다_나중이면_위반이_아니다() -> None:
    위반 = judge_cron_workflows(
        [
            _회차(phase="Failed", minutes_ago=70, name="옛회차"),
            _회차(phase="Succeeded", minutes_ago=5, name="새회차"),
        ],
        now=_지금,
    )

    assert 위반 == []


def test_실패가_성공보다_나중이면_위반이다() -> None:
    위반 = judge_cron_workflows(
        [
            _회차(phase="Succeeded", minutes_ago=70, name="옛회차"),
            _회차(phase="Failed", minutes_ago=5, name="새회차"),
        ],
        now=_지금,
    )

    assert [v.key for v in 위반] == ["cron-workflow:eatbid-backfill-advance"]
    assert "새회차" in 위반[0].detail


def test_최근_회차가_아직_안_끝났으면_앞_두_회차가_이어서_실패했을_때만_위반을_유지한다() -> (
    None
):
    # 자물쇠를 기다리는 회차(Pending)와 도는 회차(Running)는 결과를 모른다. 그때마다 해소로 읽으면 5분마다 실패하는
    # cron이 "해소"와 "발생"을 번갈아 알린다. 한 번 실패한 뒤 다음 회차가 도는 중이면 전처럼 알리지 않는다.
    도는_중 = [
        _회차(phase="Pending", minutes_ago=2, name="셋째"),
        _회차(phase="Failed", minutes_ago=7, name="둘째", message="exit 75"),
    ]

    한_번 = judge_cron_workflows(도는_중, now=_지금)
    두_번 = judge_cron_workflows(
        [*도는_중, _회차(phase="Error", minutes_ago=12, name="첫째")], now=_지금
    )
    사이에_성공 = judge_cron_workflows(
        [
            *도는_중,
            _회차(phase="Succeeded", minutes_ago=12, name="성공"),
            _회차(phase="Failed", minutes_ago=17, name="첫째"),
        ],
        now=_지금,
    )

    assert 한_번 == []
    assert [위반.key for 위반 in 두_번] == ["cron-workflow:eatbid-backfill-advance"]
    assert "둘째" in 두_번[0].detail
    assert 사이에_성공 == []


def _남은_회차(
    시작들: list[datetime], *, now: datetime, 실패_끝: datetime
) -> list[dict[str, Any]]:
    """5분 회차 cron의 어느 시각 목록이다. 매시 40~59분에는 과거 기록 mart가 자물쇠를 갖는다.

    앞 회차가 안 끝났으면 그 회차를 건너뛰고(Forbid), 끝난 실패 회차는 둘만 남는다(`failedJobsHistoryLimit: 2`).
    """
    회차들: list[tuple[datetime, datetime]] = []
    for 시작 in 시작들:
        if 시작 > now or (회차들 and 회차들[-1][1] > 시작):
            continue
        자물쇠 = 시작.replace(minute=59) if 시작.minute >= 40 else 시작
        회차들.append((시작, 자물쇠 + timedelta(minutes=2)))
    목록 = []
    for 시작, 끝 in 회차들:
        상태 = "Failed" if 시작 < 실패_끝 else "Succeeded"
        목록.append((시작, 상태 if 끝 <= now else "Pending"))
    실패 = [회차 for 회차 in 목록 if 회차[1] == "Failed"][-2:]
    return [
        _회차(
            cron="eatbid-learned-pick-waiting-firms",
            phase=상태,
            minutes_ago=int((_지금 - 시작).total_seconds() // 60),
            name=f"회차-{시작:%H%M}",
        )
        for 시작, 상태 in (*실패, *(회차 for 회차 in 목록 if 회차[1] != "Failed"))
    ]


def test_5분_회차가_몇_시간_이어서_실패해도_발생과_해소를_한_번씩만_알린다() -> None:
    """왜: 막 등록한 업체의 값을 만드는 5분 회차는 실패하면 하루 288번 실패한다. 감시는 15분마다 보고, 그 사이 회차가
    과거 기록 mart의 자물쇠를 기다리는 때가 섞인다. 그래도 사람은 발생 한 통과 해소 한 통만 받아야 한다(#1535)."""
    처음 = _지금 - timedelta(hours=6)
    실패_끝 = _지금 - timedelta(hours=1)
    시작들 = [처음 + timedelta(minutes=4 + 5 * n) for n in range(72)]
    검사들 = [처음 + timedelta(minutes=18 + 15 * n) for n in range(23)]
    열린: tuple[OpenViolation, ...] = ()
    발생, 해소, 반복 = [], [], []
    기다리는_회차를_본_검사 = 0

    for 검사 in 검사들:
        목록 = _남은_회차(시작들, now=검사, 실패_끝=실패_끝)
        기다리는_회차를_본_검사 += any(
            회차["status"]["phase"] == "Pending" for 회차 in 목록
        )
        차이 = diff_violations(
            judge_cron_workflows(목록, now=검사), 열린, now=검사.isoformat()
        )
        열린 = 차이.still_open
        발생 += [(검사, 위반.key) for 위반 in 차이.opened]
        해소 += [(검사, key) for key in 차이.resolved]
        반복 += due_repeats(
            차이.still_open,
            opened_keys={위반.key for 위반 in 차이.opened},
            resolved_keys=차이.resolved,
            now=검사,
        )

    assert 기다리는_회차를_본_검사 >= 5
    assert [검사 for 검사, _ in 발생] == [검사들[0]]
    assert len(해소) == 1 and 해소[0][0] > 실패_끝
    assert 반복 == []


def test_사람이_제출한_회차는_보지_않는다() -> None:
    # 다음 회차라는 것이 없고, 실패했다면 제출한 사람이 그 자리에서 본다.
    assert judge_cron_workflows([_회차(cron=None, phase="Failed")], now=_지금) == []


def test_cron마다_따로_본다() -> None:
    위반 = judge_cron_workflows(
        [
            _회차(cron="가", phase="Failed", name="가회차"),
            _회차(cron="나", phase="Succeeded", name="나회차"),
            _회차(cron="다", phase="Error", name="다회차"),
        ],
        now=_지금,
    )

    assert sorted(v.key for v in 위반) == ["cron-workflow:가", "cron-workflow:다"]


def test_5분_사본_cron의_실패는_회차_실패로_알리지_않는다() -> None:
    # 배포와 겹쳐 짧게 실패하는 것은 정상이다. 사본이 늙는 것은 백업 신선도 판정이 알린다.
    실패 = _회차(cron="eatbid-db-app-copy", phase="Failed", name="사본회차")

    assert judge_cron_workflows([실패], now=_지금) == []


def test_남은_회차가_없으면_위반이_아니다() -> None:
    # 성공이 TTL로 지워진 것과 한 번도 안 돈 것을 구분할 수 없고, 구분할 수 없는 것을 위반이라
    # 부르면 매일 울린다.
    assert judge_cron_workflows([], now=_지금) == []


def test_한쪽_조회가_막혀도_다른_쪽_판정은_산다() -> None:
    # Application 읽기 권한만 빠져 있을 때 노드 상태까지 함께 모르는 상태가 되면 안 된다.
    def 조회(path: str) -> list[dict[str, Any]]:
        if path == APPLICATIONS_PATH:
            raise PermissionError("applications is forbidden")
        if path == WORKFLOWS_PATH:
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
        return [_회차()]

    assert evaluate_cluster(조회, now=_지금) == []
