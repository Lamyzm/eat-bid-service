"""모듈 책임: 보기 전용 접속으로 운영 DB에 질의해 결과를 표로 보여 주는 입구(`pnpm ops:sql`). 질의 묶음 하나가 실패해도 나머지는 보여 준다."""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any, LiteralString, cast

import psycopg
from psycopg import sql as psycopg_sql

from .ops_access import ReadAccessError, read_only_connection, require_read_access


def format_table(columns: Sequence[str], rows: Sequence[Sequence[Any]]) -> str:
    cells = [["" if value is None else str(value) for value in row] for row in rows]
    widths = [max(map(len, column)) for column in zip(columns, *cells, strict=True)]
    lines = [columns, ["-" * width for width in widths], *cells]
    body = "\n".join("  ".join(cell.ljust(width) for cell, width in zip(line, widths, strict=True)).rstrip() for line in lines)
    return f"{body}\n({len(rows)}행)"


def _run(connection: psycopg.Connection[Any], sql: str) -> str:
    # 사람이 친 글 그대로 보낸다. 인자를 넘기지 않아 `like '%x'`의 %도 그대로 간다.
    cursor = connection.execute(psycopg_sql.SQL(cast(LiteralString, sql)))
    results: list[str] = []
    more: bool | None = True
    while more:
        if cursor.description is not None:
            results.append(format_table([column.name for column in cursor.description], cursor.fetchall()))
        more = cursor.nextset()
    return "\n".join(results) or cursor.statusmessage or ""


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="ops:sql",
        description="보기 전용 접속으로 운영 DB에 질의한다. 질의를 주지 않으면 표준 입력에서 읽는다.",
    )
    parser.add_argument("sql", nargs="*", help="질의. 여럿이면 차례로 실행한다")
    parser.add_argument("--titled", action="store_true", help='표준 입력에서 [{"title", "sql"}] JSON을 읽어 제목을 붙여 낸다')
    args = parser.parse_args(argv)
    queries: list[tuple[str | None, str]]
    if args.titled:
        queries = [(item["title"], item["sql"]) for item in json.load(sys.stdin)]
    else:
        queries = [(None, text) for text in args.sql or [sys.stdin.read()]]

    failures = 0
    try:
        require_read_access(datetime.now(UTC))
        with read_only_connection() as connection:
            for title, text in queries:
                heading = f"\n## {title}\n" if title else ""
                try:
                    sys.stdout.write(f"{heading}{_run(connection, text)}\n")
                except psycopg.Error as error:
                    # 읽지 못한 사실을 빈 결과처럼 보이게 하지 않는다. 표가 없거나 권한이 없는 것도 진단 결과다.
                    failures += 1
                    sys.stdout.write(f"{heading}(읽지 못함) {str(error).strip()}\n")
    except ReadAccessError as error:
        sys.stderr.write(f"{error}\n")
        return 1
    return 1 if failures else 0


if __name__ == "__main__":
    sys.stdin.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    sys.stderr.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    raise SystemExit(main())
