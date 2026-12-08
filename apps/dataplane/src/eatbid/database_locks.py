"""모듈 책임: DB를 지키는 상호 배제를 PostgreSQL session advisory lock으로 잡고 놓는다(ADR 0084 결정 2).

자물쇠는 자원을 가진 쪽이 쥔다. Argo mutex는 쥔 파드가 결과를 보고하지 못하고 죽으면 영구히 남아 10분마다 풀어야
했다(ADR 0069). session advisory lock은 연결이 끊기면 서버가 놓으므로 어떻게 죽든 죽은 보유가 생기지 않는다. 무엇을
어떤 순서로 만들지는 각 명령이 갖고, 여기는 "어느 이름을 어떤 키로, 기다릴지 말지"만 갖는다.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import timedelta
from typing import Any, Literal

import psycopg

# advisory lock 키 공간에서 우리 것을 가르는 앞자리다. 두 int4 형식(`pg_advisory_lock(int, int)`)의 첫 값이며, 다른
# 확장이나 도구가 같은 숫자를 쓸 일이 없게 'eatb'의 바이트 값으로 정했다.
_NAMESPACE = 0x65617462

LockName = Literal[
    "mart:org_round_summary",
    "mart:win_rate_distribution_monthly",
    "mart:open_auction_snapshot",
    "mart:learned_pick",
    "core:reference-publication",
]

# 이름마다 고정 번호다. 해시로 만들지 않는 이유는 키가 바뀌면 배포 도중 옛 파드와 새 파드가 서로 다른 자물쇠를 잡아
# 상호 배제가 조용히 깨지기 때문이다. 번호는 늘리기만 하고 다시 쓰지 않는다.
#
# 학습 맞춤의 모형과 값은 한 자물쇠다. 값 계산 도중 활성 모형이 바뀌면 안 되기 때문이다(옛 mutex 주석과 같은 이유).
_LOCK_KEYS: dict[LockName, int] = {
    "mart:org_round_summary": 1,
    "mart:win_rate_distribution_monthly": 2,
    "mart:open_auction_snapshot": 3,
    "mart:learned_pick": 4,
    "core:reference-publication": 5,
}

# 기다리는 쪽의 상한이다. 정시 수집 DAG의 스냅숏 빌드는 다른 스냅숏 빌드 하나(수 분)가 끝나기를 기다릴 수 있어야 하고,
# 그보다 오래 걸리면 쥔 쪽이 비정상이라 일시 실패(`LockNotAvailable` → TRANSIENT_NETWORK)로 끝내 다음 회차에 맡긴다.
# 옛 Argo mutex는 무한 대기였고 그 대기가 Forbid로 사이 회차를 지웠다.
DEFAULT_LOCK_TIMEOUT = timedelta(minutes=20)


def lock_key(name: LockName) -> tuple[int, int]:
    return _NAMESPACE, _LOCK_KEYS[name]


@contextmanager
def advisory_lock(
    connect: Callable[[], psycopg.Connection[Any]],
    name: LockName,
    *,
    wait: bool,
    lock_timeout: timedelta = DEFAULT_LOCK_TIMEOUT,
) -> Iterator[bool]:
    """자물쇠를 잡고 블록 동안 쥔다. 잡았으면 True, 기다리지 않는데 다른 쪽이 쥐고 있으면 False를 준다.

    자물쇠 전용 연결을 따로 연다. 명령의 연결은 거래를 열고 닫으며 일하므로, 거기서 session 자물쇠를 잡으면 거래
    경계와 무관하게 남는 상태가 그 연결에 섞인다. 전용 연결은 autocommit이라 거래를 열어 두지 않고(VACUUM을 막지 않는다),
    블록이 끝나거나 파드가 죽어 연결이 끊기면 자물쇠가 함께 풀린다.

    기다리는 쪽은 `lock_timeout`을 넘기면 `psycopg.errors.LockNotAvailable`을 그대로 올린다. 실패 범주는 일시 실패다.
    """
    classid, objid = lock_key(name)
    connection = connect()
    try:
        connection.autocommit = True
        with connection.cursor() as cursor:
            if wait:
                milliseconds = int(lock_timeout.total_seconds() * 1000)
                if milliseconds < 1:
                    raise ValueError("advisory lock timeout must be positive")
                cursor.execute(
                    "select set_config('lock_timeout', %s, false)",
                    (f"{milliseconds}ms",),
                )
                cursor.execute(
                    "select pg_advisory_lock(%s::int4, %s::int4)", (classid, objid)
                )
                acquired = True
            else:
                cursor.execute(
                    "select pg_try_advisory_lock(%s::int4, %s::int4)", (classid, objid)
                )
                row = cursor.fetchone()
                acquired = bool(row is not None and row[0])
        try:
            yield acquired
        finally:
            if acquired:
                with connection.cursor() as cursor:
                    cursor.execute(
                        "select pg_advisory_unlock(%s::int4, %s::int4)",
                        (classid, objid),
                    )
    finally:
        # 놓기가 실패해도 연결을 닫으면 서버가 놓는다. 그래서 닫기는 언제나 한다.
        connection.close()


@contextmanager
def optional_advisory_lock(
    connect: Callable[[], psycopg.Connection[Any]] | None,
    name: LockName,
    *,
    wait: bool,
) -> Iterator[bool]:
    """연결 공장이 없으면(단위 시험 조립) 자물쇠 없이 잡은 것으로 본다. 운영 조립은 언제나 공장을 준다."""
    if connect is None:
        yield True
        return
    with advisory_lock(connect, name, wait=wait) as acquired:
        yield acquired


def mart_lock_name(mart_name: str) -> LockName:
    """mart 종류마다 자물쇠 하나다. 서로 다른 mart의 활성 포인터는 겹치지 않으므로 서로 기다릴 까닭이 없다."""
    name = f"mart:{mart_name}"
    if name not in _LOCK_KEYS:
        raise ValueError(f"mart has no advisory lock [mart={mart_name}]")
    return name  # type: ignore[return-value]
