"""모듈 책임: GitHub Actions 워크플로가 제3자 action을 바뀔 수 없는 commit SHA로만 부르는지 고정한다(#487).

태그(`@v4`)는 action 저장소 주인이 언제든 다른 commit으로 옮길 수 있어, 그 저장소가 털리면 우리 CI가
GITHUB_TOKEN·레지스트리 권한을 쥔 채 남의 코드를 돌린다. GitHub는 전체 길이 SHA 고정만을 불변 참조로
권한다: https://docs.github.com/en/actions/reference/security/secure-use#using-third-party-actions
사람이 읽을 판 번호는 같은 줄 주석에 두며 Dependabot이 SHA와 주석을 함께 올린다.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"

USES_LINE = re.compile(r"^\s*(?:-\s+)?uses:\s*(?P<ref>\S+)(?P<rest>.*)$")
PINNED = re.compile(r"^[\w.-]+/[\w./-]+@[0-9a-f]{40}$")
VERSION_COMMENT = re.compile(r"^\s+#\s+v\d+(?:\.\d+){0,2}\s*$")


def _uses_lines() -> list[tuple[str, int, str, str]]:
    found: list[tuple[str, int, str, str]] = []
    for path in sorted(WORKFLOWS.glob("*.yml")):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            match = USES_LINE.match(line)
            if match:
                found.append((path.name, number, match["ref"], match["rest"]))
    return found


def test_워크플로_action_참조가_실제로_있다() -> None:
    # 정규식이 어긋나 빈 목록을 돌면 아래 고정 검사가 거짓으로 통과한다.
    assert len(_uses_lines()) >= 10


def test_모든_제3자_action은_전체_SHA와_판_주석으로_고정한다() -> None:
    unpinned = [
        f"{name}:{number} {ref}{rest}"
        for name, number, ref, rest in _uses_lines()
        # 같은 저장소 안의 로컬 action(./...)은 우리 commit과 함께 움직이므로 대상이 아니다.
        if not ref.startswith("./")
        and not (PINNED.match(ref) and VERSION_COMMENT.match(rest))
    ]
    assert unpinned == []
