"""모듈 책임: 배포 뒤 화면 속도 점검이 R2에 남긴 결과 파일을 읽어, 두 번 재서 두 번 다 느렸던 화면과 재지 못한 화면을 서로 다른 위반으로 옮긴다.

왜 여기서 다시 판정하지 않는가: 의심이 나면 같은 화면을 다시 재야 하므로 느려졌는지는 재는 쪽
(`infra/base/workflows/speed-probe/judge.mjs`)이 정한다. 두 곳에서 정하면 다시 잰 화면과 알리는 화면이 달라질 수 있다.

왜 이 감시가 알리는가: 한 번만 알리기, 풀림 알림, 전송 실패 기록이 이미 여기 있다. 재는 파드는 텔레그램과 R2 비밀을 받지
않아도 된다(ADR 0153).
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

from .expectations import Violation
from .explanation import Explanation, check_failed_explanation, explain

__all__ = ["evaluate_screen_speed", "judge_screen_speed", "screen_speed_key"]

EXPECTATION = "screen-speed"
TITLE = "배포한 버전의 화면이 앞 버전보다 느리지 않다"
UNMEASURED_TITLE = "배포한 버전의 화면 속도를 모두 쟀다"
RUNBOOK = "docs/operations/speed-probe.md"
SCHEMA_VERSION = 1

HistoryReader = Callable[[], Mapping[str, Any] | None]

_ACTIONS: Mapping[str, str] = {
    "first": "화면을 처음 여는 데",
    "again": "화면을 다시 여는 데",
    "tile": "화면에서 칸을 펼치는 데",
}

# 풀림 알림에는 제목만 실린다. 회차 표의 `구분`과 같은 말을 붙여야 같은 화면의 두 줄을 구분할 수 있다.
_KINDS: Mapping[str, str] = {
    "first": "첫 접속",
    "again": "다시 열기",
    "tile": "칸 펼치기",
}

# 재는 쪽의 `reason`이다. 느린 것이 아니라 확인하지 못한 것이라 화면이 느리다는 말을 쓰지 않는다.
_UNMEASURED: Mapping[str, str] = {
    "no-sample": "화면 속도를 재지 못했습니다. 열어 볼 마감 전 공고가 없었습니다",
    "no-page": "화면 속도를 재지 못했습니다. 본문이 들어갈 자리를 찾지 못했습니다",
    "no-tile": "화면에서 칸을 펼치는 속도를 재지 못했습니다. 펼칠 수 있는 칸을 찾지 못했습니다",
    "no-recheck": "화면이 한 번 느렸는데 다시 재지 못했습니다. 느려졌는지 아직 모릅니다",
}


def screen_speed_key(environment: str) -> str:
    """결과 파일의 자리다. CronWorkflow의 artifact key와 같아야 한다(infra 계약 시험이 묶는다)."""
    return f"monitoring/{environment}/speed-probe.json"


def _seconds(milliseconds: int) -> str:
    return f"{milliseconds / 1000:.1f}초"


def _explanation(measure: Mapping[str, Any]) -> Explanation:
    action = f"{measure['label']} {_ACTIONS[measure['kind']]}"
    now = _seconds(measure["recheck"]["medianMilliseconds"])
    baseline = measure["baselineMilliseconds"]
    usual = (
        f", 느려지기 전 다섯 버전은 {_seconds(baseline)}였습니다"
        if baseline is not None
        else ""
    )
    return explain(
        f"새 버전에서 {action} {now} 걸립니다{usual}",
        "고객도 이 화면을 그만큼 기다립니다. 자동으로 롤백하지 않으므로 고칠지 앞 버전으로 롤백할지 정해야 합니다",
    )


def _is_settled(round_: Mapping[str, Any]) -> bool:
    return not any(
        measure["verdict"] == "suspect" and "recheck" not in measure
        for measure in round_["measures"]
    )


def judge_screen_speed(history: Mapping[str, Any]) -> list[Violation]:
    """다시 재기까지 끝난 마지막 회차만 본다. 그 회차가 느리지 않으면 위반이 사라져 풀림으로 알린다. 기록만 하는 회차는 알리지 않는다.

    왜 끝난 회차만 보는가: 새 버전의 첫 측정과 다시 재기 사이에 이 감시가 여러 번 돈다. 그동안 위반을 비우면 계속 느린 화면이
    풀렸다는 글과 새로 느려졌다는 글이 버전마다 한 번씩 간다.
    """
    if history["schemaVersion"] != SCHEMA_VERSION:
        raise ValueError(f"결과 파일의 판이 다르다: {history['schemaVersion']}")
    rounds = list(history["rounds"])
    while rounds and not _is_settled(rounds[-1]):
        rounds.pop()
    if not rounds or rounds[-1]["recordOnly"]:
        return []
    builds = " → ".join(str(item["build"])[:7] for item in rounds[-2:])
    violations: list[Violation] = []
    for measure in rounds[-1]["measures"]:
        if measure["verdict"] != "slow":
            continue
        reads = ", ".join(
            f"{read['path']} {read['milliseconds']}ms"
            for read in measure["slowestReads"]
        )
        violations.append(
            Violation(
                key=f"{EXPECTATION}:{measure['screen']}-{measure['kind']}",
                title=f"{TITLE} — {measure['label']} {_KINDS[measure['kind']]}",
                runbook=RUNBOOK,
                detail=(
                    f"버전 {builds}, 첫 측정={measure['medianMilliseconds']}ms, "
                    f"다시 잰 값={measure['recheck']['medianMilliseconds']}ms, "
                    f"기준={measure['baselineMilliseconds']}ms, 느린 API={reads or '없음'}"
                ),
                explanation=_explanation(measure),
            )
        )
    violations += [
        Violation(
            key=f"{EXPECTATION}:unmeasured-{missed['screen']}",
            title=f"{UNMEASURED_TITLE} — {missed['label']}",
            runbook=RUNBOOK,
            detail=f"버전 {builds}, 까닭={missed['reason']}",
            explanation=explain(
                f"새 버전의 {missed['label']} {_UNMEASURED[missed['reason']]}",
                "고객 화면이 느리다는 뜻은 아닙니다. 이 버전에서 느려졌어도 알림이 오지 않습니다",
            ),
        )
        for missed in rounds[-1]["unmeasured"]
    ]
    return violations


def evaluate_screen_speed(read_history: HistoryReader) -> list[Violation]:
    """결과 파일이 없으면 아직 잰 적이 없는 것이라 위반이 아니다. 재는 예약이 실패하는 것은 cron 회차 기대가 따로 알린다."""
    try:
        history = read_history()
        return [] if history is None else judge_screen_speed(history)
    except Exception as error:  # noqa: BLE001 - 어떤 실패든 사람에게 알린다
        return [
            Violation(
                key=f"{EXPECTATION}:check-failed",
                title=f"기대 '{TITLE}'를 평가하지 못했다",
                runbook=RUNBOOK,
                detail=f"{type(error).__name__}: {error}",
                explanation=check_failed_explanation(TITLE),
            )
        ]
