from __future__ import annotations

import os
import subprocess
import sys
import time

from ..integration.container_reaper import (
    OrphanVerdict,
    OwnedContainer,
    ProcessState,
    owned_container_name,
    parse_owned_container_name,
    process_state,
    select_orphans,
)

CREATED_AT = 1_765_000_000_000


def _probe(states: dict[int, ProcessState]):
    return lambda pid: states.get(pid, ProcessState(alive=False, started_at_ms=None))


def test_이름에서_주인_pid와_생성_시각을_읽고_다른_꼴은_무시한다() -> None:
    assert parse_owned_container_name(
        f"eatbid-dataplane-test-4242-{CREATED_AT}"
    ) == OwnedContainer(
        name=f"eatbid-dataplane-test-4242-{CREATED_AT}",
        owner_pid=4242,
        created_at_ms=CREATED_AT,
    )
    assert parse_owned_container_name("eatbid-dev-712") is None
    assert parse_owned_container_name("testcontainers-ryuk-3ceff2c6") is None


def test_이_프로세스가_만드는_이름은_자기_pid와_지금_시각을_담는다() -> None:
    assert owned_container_name("dataplane-test", lambda: CREATED_AT) == (
        f"eatbid-dataplane-test-{os.getpid()}-{CREATED_AT}"
    )


def test_주인이_끝난_container만_고르고_자기_것과_산_주인의_것은_남긴다() -> None:
    names = [
        f"eatbid-eat37-100-{CREATED_AT}",
        f"eatbid-eat37-200-{CREATED_AT}",
        f"eatbid-eat57-300-{CREATED_AT}",
        f"eatbid-eat57-400-{CREATED_AT}",
        "eatbid-dev-712",
    ]
    states = {
        300: ProcessState(alive=True, started_at_ms=CREATED_AT - 60_000),
        400: ProcessState(alive=True, started_at_ms=None),
    }
    verdicts = select_orphans(names, self_pid=100, probe=_probe(states))
    assert verdicts == [
        OrphanVerdict(
            OwnedContainer(f"eatbid-eat37-200-{CREATED_AT}", 200, CREATED_AT),
            "owner-exited",
        )
    ]


def test_산_pid가_container보다_나중에_시작했으면_재사용된_번호로_보고_고른다() -> None:
    states = {300: ProcessState(alive=True, started_at_ms=CREATED_AT + 3_600_000)}
    verdicts = select_orphans(
        [f"eatbid-eat37-300-{CREATED_AT}"], self_pid=1, probe=_probe(states)
    )
    assert [verdict.reason for verdict in verdicts] == ["owner-pid-reused"]


def test_실제_프로세스로_생존과_시작_시각을_판정한다() -> None:
    child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
    try:
        state = process_state(child.pid)
        assert state.alive
        assert state.started_at_ms is not None
        assert abs(state.started_at_ms - time.time_ns() // 1_000_000) < 60_000
    finally:
        child.kill()
        child.wait()
    assert process_state(child.pid).alive is False
