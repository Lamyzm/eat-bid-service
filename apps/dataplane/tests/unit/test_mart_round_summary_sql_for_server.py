"""회차 요약 빌더의 SQL과 서버 통합 시험이 읽는 사본이 같은지 확인한다(ADR 0139).

서버는 build 뒤에 수집된 공고를 core에서 바로 읽어 빌더와 같은 규칙으로 요약한다. 두 결과가 같은지는 서버 통합 시험
`apps/server/src/testing/round-summary.integration.test.ts`가 이 사본을 실행해 견준다. 빌더를 고치면 사본도 새로 적어야 그 시험이 새 규칙을 본다.
"""

from __future__ import annotations

from pathlib import Path

from eatbid.mart.org_round_summary import ORG_ROUND_SUMMARY_FILL_SQL

SERVER_COPY = (
    Path(__file__).resolve().parents[4]
    / "apps/server/fixtures/org-round-summary-fill.sql"
)
HEADER = (
    "-- apps/dataplane/src/eatbid/mart/org_round_summary.py의 ORG_ROUND_SUMMARY_FILL_SQL 사본이다. 손으로 고치지 않는다.\n"
    "-- 새로 적기: uv run --project apps/dataplane python apps/dataplane/tests/unit/test_mart_round_summary_sql_for_server.py\n"
)


def _server_copy() -> str:
    return HEADER + ORG_ROUND_SUMMARY_FILL_SQL.strip() + "\n"


def test_서버_통합_시험이_쓰는_회차_요약_SQL_사본이_빌더와_같다() -> None:
    assert SERVER_COPY.read_text(encoding="utf-8") == _server_copy(), (
        "사본을 새로 적으세요: uv run --project apps/dataplane python "
        "apps/dataplane/tests/unit/test_mart_round_summary_sql_for_server.py"
    )


if __name__ == "__main__":
    SERVER_COPY.write_text(_server_copy(), encoding="utf-8", newline="\n")
