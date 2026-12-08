"""느린 질의 판정의 창 계산과 위반 모양을 DB 없이 고정한다."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from eatbid.monitoring.slow_statements import (
    PREVIOUS_SQL,
    SAMPLE_SQL,
    UPSERT_SQL,
    StatementSample,
    WatchState,
    evaluate_slow_statements,
    judge_statements,
)

지금 = datetime(2026, 12, 8, 21, 3, tzinfo=UTC)


def 표본(query_id: int, calls: int, total_ms: float) -> StatementSample:
    return StatementSample(
        role_oid=16400, query_id=query_id, calls=calls, total_exec_ms=total_ms, query_head="select 1"
    )


def test_처음_본_질의는_누적_전체가_첫_창이다() -> None:
    (판정,) = judge_statements([표본(1, 2, 64_000.0)], {})

    assert 판정.window_calls == 2
    assert 판정.window_mean == timedelta(seconds=32)
    assert 판정.slow is True


def test_창_평균은_직전_누적값과의_차이로_잰다() -> None:
    직전 = {(16400, 1): WatchState(calls=100, total_exec_ms=10_000.0, slow=False)}

    (판정,) = judge_statements([표본(1, 102, 10_000.0 + 7_000.0)], 직전)

    assert 판정.window_calls == 2
    assert 판정.window_mean == timedelta(milliseconds=3_500)
    assert 판정.slow is True


def test_누적_평균이_높아도_이번_창이_빠르면_해소된다() -> None:
    # 고치기 전 32초 호출이 누적 평균을 끌어올려도 고친 뒤 창의 평균은 빠르다.
    직전 = {(16400, 1): WatchState(calls=10, total_exec_ms=320_000.0, slow=True)}

    (판정,) = judge_statements([표본(1, 15, 320_000.0 + 500.0)], 직전)

    assert 판정.window_mean == timedelta(milliseconds=100)
    assert 판정.slow is False


def test_이번_창에_호출이_없으면_직전_판정을_잇는다() -> None:
    느렸음 = {(16400, 1): WatchState(calls=3, total_exec_ms=96_000.0, slow=True)}

    (판정,) = judge_statements([표본(1, 3, 96_000.0)], 느렸음)

    assert 판정.window_calls == 0
    assert 판정.window_mean is None
    assert 판정.slow is True


def test_누적이_줄었으면_통계가_지워진_것이라_0부터_센다() -> None:
    직전 = {(16400, 1): WatchState(calls=500, total_exec_ms=50_000.0, slow=False)}

    (판정,) = judge_statements([표본(1, 4, 16_000.0)], 직전)

    assert 판정.window_calls == 4
    assert 판정.window_mean == timedelta(seconds=4)
    assert 판정.slow is True


def test_경계_3초는_느린_쪽이다() -> None:
    (정확히,) = judge_statements([표본(1, 1, 3_000.0)], {})
    (조금_아래,) = judge_statements([표본(2, 1, 2_999.0)], {})

    assert 정확히.slow is True
    assert 조금_아래.slow is False


class 가짜DB:
    def __init__(self, samples: Sequence[Mapping[str, Any]], previous: Sequence[Mapping[str, Any]]) -> None:
        self.samples = samples
        self.previous = previous
        self.writes: list[Mapping[str, Any]] = []

    def run_query(self, sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
        assert parameters == {"role": "eatbid_api"}
        if sql is SAMPLE_SQL:
            return self.samples
        if sql is PREVIOUS_SQL:
            return self.previous
        raise AssertionError(sql)

    def execute(self, sql: str, parameters: Mapping[str, Any]) -> None:
        assert sql is UPSERT_SQL
        self.writes.append(parameters)


def test_느린_질의만_critical_위반이_되고_기준값은_전부_덮어쓴다() -> None:
    db = 가짜DB(
        samples=[
            {"role_oid": 16400, "query_id": 11, "calls": 3, "total_exec_ms": 99_000.0, "query_head": "select ledger"},
            {"role_oid": 16400, "query_id": 12, "calls": 50, "total_exec_ms": 500.0, "query_head": "select fast"},
        ],
        previous=[],
    )

    위반 = evaluate_slow_statements(db.run_query, db.execute, now=지금)

    assert [(v.key, v.severity) for v in 위반] == [("slow-statement:11", "critical")]
    assert "평균 33000ms" in 위반[0].detail
    assert "select ledger" in 위반[0].detail
    assert 위반[0].runbook == "docs/operations/slow-queries.md"
    assert db.writes == [
        {
            "observed_at": 지금,
            "role_oids": [16400, 16400],
            "query_ids": [11, 12],
            "calls": [3, 50],
            "totals": [99_000.0, 500.0],
            "slows": [True, False],
        }
    ]


def test_표본이_없으면_쓰지_않고_위반도_없다() -> None:
    db = 가짜DB(samples=[], previous=[])

    assert evaluate_slow_statements(db.run_query, db.execute, now=지금) == []
    assert db.writes == []


def test_통계를_못_읽으면_검사_실패를_위반으로_올린다() -> None:
    def 실패(sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
        raise RuntimeError('relation "public.pg_stat_statements" does not exist')

    def 쓰면_안됨(sql: str, parameters: Mapping[str, Any]) -> None:
        raise AssertionError("쓰기 전에 멈춰야 한다")

    (위반,) = evaluate_slow_statements(실패, 쓰면_안됨, now=지금)

    assert 위반.key == "slow-statement:check-failed"
    assert "pg_stat_statements" in 위반.detail
    assert 위반.explanation is not None
