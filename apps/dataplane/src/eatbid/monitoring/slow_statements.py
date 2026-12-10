"""모듈 책임: 제품 요청(API 역할)의 질의가 감시 회차 사이 창에서 평균 3초를 넘었는지 `pg_stat_statements`로 판정하고 그 기준값을 남긴다.

왜: 2026-12-08 결과·성적 화면이 장부 조회 32초로 죽었고 사용자가 먼저 알았다. 원인은 사람이 손으로 EXPLAIN을 돌려서야
찾았다(#338·#346). 느린 질의의 실행 계획은 `auto_explain`이 로그로 남기고, 이 모듈은 "지금 제품 화면이 느린 질의로 죽어
가고 있다"를 사람에게 먼저 알린다.

왜 창인가: `pg_stat_statements`는 누적값만 준다. 누적 평균으로 판정하면 한 번 느렸던 질의는 고친 뒤에도 오래 위반으로
남고, 통계를 지우면 패널의 장기 기록이 사라진다. 그래서 질의마다 직전 회차의 누적값을 `monitoring.statement_watch`에 두고
차이로 이번 창의 평균을 얻는다.

왜 API 역할만 보는가: dataplane의 수집·mart 빌드·백업은 원래 수 초에서 수 분이 걸리는 일괄 작업이라 3초 경계로 울리면
알림이 소음이 된다. 그 질의도 로그(auto_explain)와 Grafana 패널에는 그대로 남는다.

왜 판정이 순수 함수인가: 창 계산과 경계는 DB 없이 검증할 수 있어야 한다. 읽기·쓰기는 호출자가 넣는다.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from .expectations import QueryRunner, Violation
from .explanation import check_failed_explanation, explain

__all__ = [
    "SLOW_AFTER",
    "STALE_AFTER",
    "WATCHED_ROLE",
    "StatementSample",
    "StatementVerdict",
    "WatchState",
    "evaluate_slow_statements",
    "judge_statements",
]

SLOW_AFTER = timedelta(seconds=3)
"""이번 창 평균이 이 값 이상이면 느린 질의다.

Web의 가벼운 개인 조회 예산이 3초다(`apps/web/src/shared/lib/time-policy.ts`의 `requestBudget.serverRead`). 그 조회가
쓰는 질의가 평균 3초면 화면이 "불러오지 못했다"가 된다. 무거운 계산 조회는 15초 예산이라 3초에 바로 죽지는 않지만,
2026-12-08 32초 장부 조회도 처음에는 몇 초에서 시작했다 — 화면이 죽기 전에 알리려고 경계를 가벼운 예산에 맞춘다.
운영 postgres의 `log_min_duration_statement`·`auto_explain.log_min_duration`도 같은 3초라, 알림이 오면 같은 질의의
계획이 로그에 있다(ADR 0082).
"""

STALE_AFTER = timedelta(hours=24)
"""마지막 호출 뒤 이만큼 불리지 않은 질의는 직전 판정을 잇지 않는다.

질의 글을 고쳐 배포하면 queryid가 바뀌어 옛 질의는 다시 불리지 않는다. 판정을 무한히 이으면 고친 질의의 위반이
영원히 열려 60분마다 울린다. 그래서 24시간 침묵은 "그 질의가 사라졌다"로 본다. 대가로 하루보다 드물게 불리는 느린
질의는 하루 뒤 해소됐다가 다음 호출에 다시 열린다 — 영원히 울리는 쪽보다 낫다고 판단했다.
"""

WATCHED_ROLE = "eatbid_api"

_QUERY_HEAD_LENGTH = 160
_KEY_PREFIX = "slow-statement"
_TITLE = "제품 요청 질의가 3초 안에 끝난다"
_RUNBOOK = "docs/operations/slow-queries.md"

SLOW_STATEMENT_EXPLANATION = explain(
    "사용자 화면이 쓰는 DB 질의가 평균 3초를 넘었습니다",
    "그 질의를 쓰는 화면이 열리지 않거나 오류로 보입니다",
    severity="critical",
)

# 이 DB의 최상위 문장만 본다. 함수 안 문장(toplevel=false)은 기본 설정(track=top)에서 모이지 않지만 설정이 바뀌어도
# 같은 질의를 두 번 세지 않게 명시한다. queryid가 비면 권한 없이 읽은 것이라 판정 근거가 될 수 없다.
SAMPLE_SQL = f"""
    select s.userid::bigint as role_oid,
           s.queryid as query_id,
           s.calls,
           s.total_exec_time as total_exec_ms,
           left(regexp_replace(s.query, '\\s+', ' ', 'g'), {_QUERY_HEAD_LENGTH}) as query_head
      from public.pg_stat_statements s
      join pg_roles r on r.oid = s.userid
     where r.rolname = %(role)s
       and s.dbid = (select oid from pg_database where datname = current_database())
       and s.toplevel
       and s.queryid is not null
"""

# 남의 역할 질의를 읽으려면 `pg_read_all_stats`가 필요하다. 없으면 오류 없이 남의 행의 queryid가 비어 SAMPLE_SQL이
# 0건을 돌려준다 — 감시가 "느린 질의 없음"으로 보이며 눈이 먼다. 그래서 먼저 권한을 묻고 없으면 검사 실패로 올린다.
PRIVILEGE_SQL = """
    select r.rolsuper or pg_has_role(current_user, 'pg_read_all_stats', 'USAGE') as can_read_all_stats
      from pg_roles r
     where r.rolname = current_user
"""

PREVIOUS_SQL = """
    select w.role_oid, w.query_id, w.calls, w.total_exec_ms, w.slow, w.called_at
      from monitoring.statement_watch w
      join pg_roles r on r.oid = w.role_oid
     where r.rolname = %(role)s
"""

# 한 문장으로 전부 덮어쓴다. 질의 수백 개를 한 행씩 commit하면 회차가 길어지고, 중간에 죽으면 반쪽 기준값이 남아 다음
# 창이 둘로 갈라진다. 기준값 행은 지우지 않는다 — 감시 역할은 monitoring에 삭제 권한이 없고, 질의 수는
# `pg_stat_statements.max`를 넘지 않아 쌓여도 작다.
UPSERT_SQL = """
    insert into monitoring.statement_watch (role_oid, query_id, calls, total_exec_ms, slow, observed_at, called_at)
    select role_oid, query_id, calls, total_exec_ms, slow, %(observed_at)s, called_at
      from unnest(%(role_oids)s::bigint[], %(query_ids)s::bigint[], %(calls)s::bigint[],
                  %(totals)s::double precision[], %(slows)s::boolean[], %(called_ats)s::timestamptz[])
           as t(role_oid, query_id, calls, total_exec_ms, slow, called_at)
    on conflict (role_oid, query_id) do update
       set calls = excluded.calls,
           total_exec_ms = excluded.total_exec_ms,
           slow = excluded.slow,
           observed_at = excluded.observed_at,
           called_at = excluded.called_at
"""

Executor = Callable[[str, Mapping[str, Any]], None]


@dataclass(frozen=True, slots=True)
class StatementSample:
    """`pg_stat_statements` 한 항목의 지금 누적값이다."""

    role_oid: int
    query_id: int
    calls: int
    total_exec_ms: float
    query_head: str


@dataclass(frozen=True, slots=True)
class WatchState:
    """직전 회차가 남긴 같은 질의의 누적값과 판정이다."""

    calls: int
    total_exec_ms: float
    slow: bool
    called_at: datetime
    """마지막으로 호출이 있던 회차 시각이다."""


@dataclass(frozen=True, slots=True)
class StatementVerdict:
    sample: StatementSample
    window_calls: int
    window_mean: timedelta | None
    """이번 창에 호출이 없으면 None이고, 판정은 직전 것을 잇는다."""
    slow: bool
    called_at: datetime
    """이번 창에 호출이 있었으면 지금, 없었으면 직전 값이다. 다음 회차의 만료 판단에 쓴다."""


def judge_statements(
    samples: Sequence[StatementSample],
    previous: Mapping[tuple[int, int], WatchState],
    *,
    now: datetime,
    slow_after: timedelta = SLOW_AFTER,
    stale_after: timedelta = STALE_AFTER,
) -> list[StatementVerdict]:
    """질의마다 이번 창의 호출 수·평균과 판정을 낸다.

    - 기준값이 없으면 처음 본 질의라 누적 전체가 첫 창이다.
    - 누적 호출이나 총 시간이 기준값보다 작으면 통계가 지워졌거나(서버의 reset) 항목이 밀려났다 다시 생긴 것이라 0부터 센다.
    - 이번 창에 호출이 없으면 판정을 잇는다. 한 시간에 한 번 열리는 화면이 창마다 해소·재발을 되풀이하면 해소 알림이
      거짓말을 한다. 다시 불려 빨라져야 해소된다.
    - 단, 마지막 호출 뒤 `stale_after`가 지나면 잇지 않는다. 고쳐서 queryid가 바뀐 옛 질의의 위반이 영원히 열리지 않게 한다.
    """
    verdicts: list[StatementVerdict] = []
    for sample in samples:
        state = previous.get((sample.role_oid, sample.query_id))
        # 누적이 줄었으면 통계가 지워진 것이다. reset 뒤 호출이 직전 누적보다 많이 쌓이면 calls만으로는 못 알아보고
        # 시간 차이가 음수가 되어 거짓 "빨라짐"이 나므로 총 시간이 줄어든 것도 같이 본다.
        if state is None or sample.calls < state.calls or sample.total_exec_ms < state.total_exec_ms:
            base_calls, base_total = 0, 0.0
        else:
            base_calls, base_total = state.calls, state.total_exec_ms
        window_calls = sample.calls - base_calls
        if window_calls <= 0:
            if state is None:
                verdicts.append(StatementVerdict(sample, 0, None, False, now))
                continue
            carried = state.slow and now - state.called_at < stale_after
            verdicts.append(StatementVerdict(sample, 0, None, carried, state.called_at))
            continue
        window_mean = timedelta(milliseconds=max(sample.total_exec_ms - base_total, 0.0) / window_calls)
        verdicts.append(StatementVerdict(sample, window_calls, window_mean, window_mean >= slow_after, now))
    return verdicts


def _violation(verdict: StatementVerdict) -> Violation:
    sample = verdict.sample
    if verdict.window_mean is None:
        window = "이번 창 호출 없음(직전 판정 유지)"
    else:
        window = f"이번 창 {verdict.window_calls}회 평균 {verdict.window_mean.total_seconds() * 1000:.0f}ms"
    return Violation(
        key=f"{_KEY_PREFIX}:{sample.query_id}",
        title=_TITLE,
        runbook=_RUNBOOK,
        detail=f"queryid={sample.query_id}, {window}, 누적 {sample.calls}회 — {sample.query_head}",
        severity="critical",
        explanation=SLOW_STATEMENT_EXPLANATION,
    )


def evaluate_slow_statements(
    run_query: QueryRunner,
    execute: Executor,
    *,
    now: datetime,
    role: str = WATCHED_ROLE,
    slow_after: timedelta = SLOW_AFTER,
    stale_after: timedelta = STALE_AFTER,
) -> list[Violation]:
    """지금 누적값을 읽어 판정하고, 기준값을 덮어쓴 뒤 느린 질의만 위반으로 돌려준다.

    읽기·쓰기가 실패하면 그 사실을 위반으로 올린다. 확장이 없거나(superuser bootstrap 누락) 권한이 빠지면 여기서
    드러난다 — 검사가 조용히 죽는 것이 검사 없는 것보다 나쁘다.
    """
    try:
        privilege = list(run_query(PRIVILEGE_SQL, {}))
        if not privilege or not bool(privilege[0]["can_read_all_stats"]):
            raise PermissionError("감시 역할에 pg_read_all_stats가 없어 API 역할의 질의를 읽을 수 없다")
        samples = [
            StatementSample(
                role_oid=int(row["role_oid"]),
                query_id=int(row["query_id"]),
                calls=int(row["calls"]),
                total_exec_ms=float(row["total_exec_ms"]),
                query_head=str(row["query_head"] or ""),
            )
            for row in run_query(SAMPLE_SQL, {"role": role})
        ]
        previous = {
            (int(row["role_oid"]), int(row["query_id"])): WatchState(
                calls=int(row["calls"]),
                total_exec_ms=float(row["total_exec_ms"]),
                slow=bool(row["slow"]),
                called_at=row["called_at"],
            )
            for row in run_query(PREVIOUS_SQL, {"role": role})
        }
        verdicts = judge_statements(samples, previous, now=now, slow_after=slow_after, stale_after=stale_after)
        if verdicts:
            execute(
                UPSERT_SQL,
                {
                    "observed_at": now,
                    "role_oids": [v.sample.role_oid for v in verdicts],
                    "query_ids": [v.sample.query_id for v in verdicts],
                    "calls": [v.sample.calls for v in verdicts],
                    "totals": [v.sample.total_exec_ms for v in verdicts],
                    "slows": [v.slow for v in verdicts],
                    "called_ats": [v.called_at for v in verdicts],
                },
            )
    except Exception as error:  # noqa: BLE001 - 어떤 실패든 사람에게 알린다
        return [
            Violation(
                key=f"{_KEY_PREFIX}:check-failed",
                title=f"기대 '{_TITLE}'를 평가하지 못했다",
                runbook=_RUNBOOK,
                detail=f"{type(error).__name__}: {error}",
                explanation=check_failed_explanation(_TITLE),
            )
        ]
    return [_violation(verdict) for verdict in verdicts if verdict.slow]
