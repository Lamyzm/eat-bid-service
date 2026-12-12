"""모듈 책임: 고칠 일(GitHub issue)로 넘긴 위반을 위반 key 단위로 선언하고, 열린 위반을 넘긴 것과 아닌 것으로 가른다.

왜 있는가: 상태 보고는 "issue로 넘기면 보고에서 빠진다"고 말했지만 넘김을 적을 곳이 없었다. 그래서 issue가 이미 있는
위반 17건이 2026-09-21부터 하루 두 번 '급함'으로 되풀이돼 진짜 새 문제를 가렸다(#536). 넘김은 위반을 지우거나 경보를
끄는 것이 아니다 — 위반은 표에 열린 채 남고, 원인이 사라지면 평소처럼 해소 알림이 나간다. 바뀌는 것은 보고가 그것을
"지금 누가 봐야 하는 문제"가 아니라 "고칠 일에서 처리 중인 문제"로 따로 접는 것뿐이다.

왜 기대 key가 아니라 위반 key인가: 같은 기대에서 새 창·새 run이 어긋나면 그것은 새 원인일 수 있다. 기대 통째로 넘기면
새 위반이 옛 issue 뒤에 숨는다. 그래서 issue 본문에 적힌 바로 그 항목만 넘긴다.

왜 DB 표가 아니라 코드 선언인가: 넘김은 "이 위반은 경보 대상에서 내려도 된다"는 판단이고 리뷰를 거쳐야 한다. 운영 DB를
손으로 고쳐 끄는 길을 만들지 않는다(운영 쓰기는 PR과 릴리스로만). 원인이 고쳐져 위반이 닫히면 이 선언은 아무것도 가리지
않으므로 지우는 것은 정리일 뿐이다.

critical 위반은 넘길 수 없다. critical은 "지금 사람이 움직여야 한다"는 선언이라, issue가 있다는 이유로 보고에서 접으면
1시간 재알림과 보고가 서로 다른 말을 한다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from .state import OpenViolation

__all__ = ["TRACKED", "TrackedIssue", "split_tracked"]


@dataclass(frozen=True)
class TrackedIssue:
    """위반을 넘겨받은 고칠 일. `reason`은 보고에 그대로 실리는 한 문장이다."""

    issue: int
    reason: str


_EXCLUSION = TrackedIssue(
    389, "eaT 원문 오기(사정률 칸 등) 11건이라 파서가 그대로면 영영 안 풀림 — 처리 방식 결정 대기"
)
_VOCABULARY = TrackedIssue(
    390, "백필로 들어온 옛 공고 라벨의 낱말 — 품목 원자에 대응시키는 결정 대기"
)
_DEAD_RECORDS = TrackedIssue(
    391, "2026-10-14 이후 workflow 없이 남은 죽은 run·release 기록 — 닫는 운영 쓰기 승인 대기"
)

TRACKED: Mapping[str, TrackedIssue] = {
    # #389 본문 표의 창 10개(공고 11건). 2026-12-10 운영 monitoring.violation에서 열린 key 그대로.
    **{
        f"unresolved-exclusion:{window}": _EXCLUSION
        for window in (
            "20160801:20160831",
            "20161201:20161231",
            "20170201:20170228",
            "20180701:20180731",
            "20190601:20190630",
            "20190901:20190930",
            "20200601:20200630",
            "20200901:20200930",
            "20210301:20210331",
            "20210601:20210630",
        )
    },
    # #390 본문 표의 낱말 5개.
    **{
        f"item-vocabulary-gap:org_round_summary:{fragment}": _VOCABULARY
        for fragment in ("축산물", "떡류", "친환경", "빵류", "유제품")
    },
    # #391 본문 3항의 죽은 기록. planned-release-age는 행을 가르는 key가 없어, 넘긴 뒤 새로 쌓이는 planned도 같은
    # key에 든다. 그래서 보고의 넘김 줄은 detail(쌓인 수·가장 오래된 시각)을 그대로 실어 수가 늘면 보이게 한다.
    "backfill-progress:a8f71f10-488e-5335-9745-9508cf81d731": _DEAD_RECORDS,
    "planned-release-age": _DEAD_RECORDS,
}


def split_tracked(
    problems: Sequence[OpenViolation],
    tracked: Mapping[str, TrackedIssue] = TRACKED,
) -> tuple[tuple[OpenViolation, ...], tuple[tuple[OpenViolation, TrackedIssue], ...]]:
    """(넘기지 않은 위반, 넘긴 위반과 그 issue)로 가른다. critical은 선언이 있어도 넘기지 않는다."""
    open_problems: list[OpenViolation] = []
    handed_over: list[tuple[OpenViolation, TrackedIssue]] = []
    for item in problems:
        issue = tracked.get(item.key)
        if issue is None or item.severity == "critical":
            open_problems.append(item)
        else:
            handed_over.append((item, issue))
    return tuple(open_problems), tuple(handed_over)
