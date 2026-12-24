"""mart 빌더의 SQL과 서버 통합 시험이 읽는 사본이 같은지 확인한다(ADR 0140, 0141).

서버는 build 뒤에 수집된 공고를 core에서 바로 읽어 빌더와 같은 규칙으로 줄을 만든다. 두 결과가 같은지는 서버 통합 시험
`apps/server/src/testing/round-summary.integration.test.ts`와
`apps/server/src/modules/procurement/shared/firm-round/testing/firm-round.integration.test.ts`가 이 사본을 실행해 견준다.
빌더를 고치면 사본도 새로 적어야 그 시험이 새 규칙을 본다.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from eatbid.mart.firm_round import FIRM_ROUND_ENTRY_FILL_SQL
from eatbid.mart.org_round_summary import ORG_ROUND_SUMMARY_FILL_SQL

REPOSITORY = Path(__file__).resolve().parents[4]
REWRITE_COMMAND = (
    "uv run --project apps/dataplane python "
    "apps/dataplane/tests/unit/test_mart_sql_for_server.py"
)
# 사본 경로, 빌더 모듈, 그 모듈의 상수 이름, SQL이다.
COPIES = (
    (
        "apps/server/fixtures/org-round-summary-fill.sql",
        "apps/dataplane/src/eatbid/mart/org_round_summary.py",
        "ORG_ROUND_SUMMARY_FILL_SQL",
        ORG_ROUND_SUMMARY_FILL_SQL,
    ),
    (
        "apps/server/fixtures/firm-round-entry-fill.sql",
        "apps/dataplane/src/eatbid/mart/firm_round.py",
        "FIRM_ROUND_ENTRY_FILL_SQL",
        FIRM_ROUND_ENTRY_FILL_SQL,
    ),
)


def _server_copy(module: str, constant: str, fill_sql: str) -> str:
    return (
        f"-- {module}의 {constant} 사본이다. 손으로 고치지 않는다.\n"
        f"-- 새로 적기: {REWRITE_COMMAND}\n"
        f"{fill_sql.strip()}\n"
    )


@pytest.mark.parametrize(("path", "module", "constant", "fill_sql"), COPIES)
def test_서버_통합_시험이_쓰는_mart_SQL_사본이_빌더와_같다(
    path: str, module: str, constant: str, fill_sql: str
) -> None:
    assert (REPOSITORY / path).read_text(encoding="utf-8") == _server_copy(
        module, constant, fill_sql
    ), f"사본을 새로 적으세요: {REWRITE_COMMAND}"


if __name__ == "__main__":
    for path, module, constant, fill_sql in COPIES:
        (REPOSITORY / path).write_text(
            _server_copy(module, constant, fill_sql), encoding="utf-8", newline="\n"
        )
