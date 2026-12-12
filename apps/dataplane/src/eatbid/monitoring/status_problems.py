"""모듈 책임: 상태 보고의 "열린 문제" 구획 — 같은 기대의 위반을 한 줄로 묶고, 열린 기간에 따라 급함을 고르고, 글자 예산 안에 접는다.

왜 구획 판정(status_report)과 나누는가: 크롤러·DB 구획은 사실이 바뀔 때 바뀌고, 이 구획은 위반을 사람에게 어떻게
묶어 말할지(묶는 단위·급함 단계·예산)가 바뀔 때 바뀐다. 2026-12-08 보고가 같은 종류 19줄을 77일째 "오늘 안에"로
되풀이한 것이 이 구획의 문제였다(#388).
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from datetime import datetime

from .explanation import Explanation, urgency_for, urgency_for_age
from .notify import age_text, parse_instant
from .state import UNOBSERVED, OpenViolation
from .tracked import TrackedIssue

OK, WARN, FAIL = "✅", "⚠️", "❌"


def _problem_explanation(item: OpenViolation) -> Explanation:
    if item.explanation is not None:
        return item.explanation
    # 이번 회차에 관측하지 못해 표에서 물려받은 위반은 선언의 설명을 들고 오지 않는다. 지어내지 않는다.
    return Explanation(
        what=f"어긋난 기대: {item.title or item.key}",
        impact="확인 못 함 — 이번 회차에 이 항목을 관측하지 못했습니다",
        urgency=urgency_for(item.severity),
    )


_LABELS_SHOWN = 4
"""묶은 줄에 이름을 적는 항목 수. 나머지는 "외 N"으로 접는다 — 전부는 monitoring.violation 표에 있다."""


def _label(item: OpenViolation) -> str:
    """위반 key에서 기대 key를 뗀 나머지(창·조각·발행 id). uuid처럼 긴 것은 앞 8자로 줄인다."""
    _, _, rest = item.key.partition(":")
    return ":".join(part[:8] if len(part) > 20 else part for part in rest.split(":"))


def _age_range(items: Sequence[OpenViolation], now: datetime) -> str:
    ages = [age_text(parse_instant(item.first_seen_at), now) for item in items]
    oldest, newest = ages[0], ages[-1]
    if oldest == newest:
        return oldest
    # "77일째"와 "58일째"는 단위가 같을 때만 "58~77일째"로 붙인다.
    old_match, new_match = _AGE.match(oldest), _AGE.match(newest)
    if old_match and new_match and old_match[2] == new_match[2]:
        return f"{new_match[1]}~{oldest}"
    return f"{newest}~{oldest}"


_AGE = re.compile(r"^(\d+)(\D+)$")
"""age_text의 꼴("58일째", "3시간째")을 수와 단위로 가른다."""


def _group_line(items: Sequence[OpenViolation], now: datetime) -> str:
    """같은 기대에서 나온 위반 묶음 한 줄. `items`는 처음 본 시각 순이다.

    왜 묶는가: 발행에서 뺀 공고가 창 열 개에 있으면 같은 무슨 일·영향·급함이 열 번 되풀이돼 보고의 절반을 덮었다
    (2026-12-08, 19건 중 10건). 사람이 판단할 단위는 "어떤 종류의 문제가 얼마나 오래"이고 항목 목록은 표에 있다.
    """
    first = items[0]
    explanation = _problem_explanation(first)
    severity = "critical" if any(i.severity == "critical" for i in items) else "normal"
    mark = FAIL if severity == "critical" else WARN
    unobserved = [item for item in items if item.observation == UNOBSERVED]
    note = ""
    if unobserved:
        note = (
            " (이번엔 확인 못 함)"
            if len(unobserved) == len(items)
            else f" ({len(unobserved)}건은 이번엔 확인 못 함)"
        )
    what = explanation.what
    if len(items) > 1:
        labels = [label for label in (_label(item) for item in items) if label]
        shown = ", ".join(labels[:_LABELS_SHOWN])
        more = (
            f" 외 {len(labels) - _LABELS_SHOWN}" if len(labels) > _LABELS_SHOWN else ""
        )
        what += f" — {len(items)}건" + (f" ({shown}{more})" if shown else "")
    urgency = urgency_for_age(severity, now - parse_instant(first.first_seen_at))
    return (
        f"{mark} {_age_range(items, now)} · {what}{note}\n"
        f"   영향: {explanation.impact}\n   급함: {urgency}"
    )


def _groups(
    problems: Sequence[OpenViolation],
) -> list[tuple[OpenViolation, ...]]:
    """기대 key로 묶는다. 묶음 순서는 가장 먼저 열린 위반 순이고, 묶음 안도 처음 본 시각 순이다."""
    grouped: dict[str, list[OpenViolation]] = {}
    for item in sorted(problems, key=lambda item: item.first_seen_at):
        grouped.setdefault(item.expectation_key, []).append(item)
    return [tuple(items) for items in grouped.values()]


_PROBLEM_BUDGET = 1800
"""열린 문제 구획에 쓸 글자 수. 나머지 구획이 먼저 자리를 갖고, 넘치는 문제는 "외 N건"으로 접는다 —
문제가 많을수록 구획 보고가 잘려 나가면 "지금 괜찮은가"에 답하지 못한다."""


def problems_status(problems: Sequence[OpenViolation]) -> str:
    if any(item.severity == "critical" for item in problems):
        return FAIL
    return WARN if problems else OK


def problem_block(problems: Sequence[OpenViolation], now: datetime) -> str:
    groups = _groups(problems)
    kinds = f"({len(groups)}가지)" if len(groups) > 1 else ""
    block = f"{problems_status(problems)} 열린 문제 {len(problems)}건{kinds}"
    if not problems:
        return block + " — 없음"
    used = 0
    for index, items in enumerate(groups):
        line = "\n" + _group_line(items, now)
        if used + len(line) > _PROBLEM_BUDGET:
            rest = sum(len(group) for group in groups[index:])
            return (
                block
                + f"\n… 외 {len(groups) - index}가지 {rest}건 (monitoring.violation 표에 전부 있음)"
            )
        block += line
        used += len(line)
    return block


def handed_over_block(
    handed_over: Sequence[tuple[OpenViolation, TrackedIssue]], now: datetime
) -> str:
    """issue로 넘긴 위반 구획. issue·기대마다 한 줄이며 급함 문장 대신 넘긴 이유를 적는다.

    왜 따로 접는가: 넘긴 위반이 "일주일 넘게 그대로"로 매번 되풀이되면 새 문제가 그 아래에 묻힌다(#536). 그렇다고 빼 버리면
    issue가 멈춘 것도 보이지 않는다. 그래서 줄 하나로 남기되 판정(✅·⚠️)과 "살펴볼 곳" 수에는 넣지 않는다.
    한 건짜리 줄은 detail을 함께 적는다 — 행을 가르는 key가 없는 기대(planned-release-age)는 넘긴 뒤 수가 늘어도
    같은 key라서, detail이 없으면 늘어난 것이 보이지 않는다.
    """
    if not handed_over:
        return ""
    groups: dict[tuple[int, str], list[OpenViolation]] = {}
    reasons: dict[int, str] = {}
    for item, issue in sorted(handed_over, key=lambda pair: pair[0].first_seen_at):
        groups.setdefault((issue.issue, item.expectation_key), []).append(item)
        reasons[issue.issue] = issue.reason
    lines = [f"↪ issue로 넘긴 문제 {len(handed_over)}건 — 고칠 일에서 처리 중, 원인이 사라지면 저절로 닫힘"]
    for (number, _), items in sorted(groups.items()):
        what = _problem_explanation(items[0]).what
        count = f" — {len(items)}건" if len(items) > 1 else ""
        line = f"· #{number} {_age_range(items, now)} · {what}{count}\n   넘긴 이유: {reasons[number]}"
        if len(items) == 1 and items[0].detail:
            line += f"\n   지금: {items[0].detail}"
        lines.append(line)
    return "\n".join(lines)
