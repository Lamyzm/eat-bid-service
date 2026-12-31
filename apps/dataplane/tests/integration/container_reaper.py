"""모듈 책임: dataplane 통합 시험 DB container에 server 시험과 같은 이름·label 규칙을 붙이고, 이름에 든 주인
프로세스가 죽은 container를 시험 DB를 띄우기 전에 지운다(#857).

규칙의 원본은 `apps/server/fixtures/test-container-reaper.fixture.ts`다. 시험이 강제로 끊기면 `finally`가
돌지 않아 container가 남고, testcontainers Ryuk는 이 PC에서 연결이 불안정해 그것만 믿을 수 없다.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import time
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from typing import Literal

REAP_LABEL_KEY = "eatbid.reap"
REAP_LABEL_VALUE = "owner-pid"
REAP_LABEL = f"{REAP_LABEL_KEY}={REAP_LABEL_VALUE}"

# Linux `ps`의 시작 시각이 초 단위라 진짜 주인도 생성 시각보다 1초 가까이 늦게 보일 수 있다.
PID_REUSE_SLACK_MS = 2_000

_OWNED_NAME = re.compile(r"^eatbid-.+-(\d+)-(\d{13})$")

Reason = Literal["owner-exited", "owner-pid-reused"]
_REASON_TEXT: Mapping[Reason, str] = {
    "owner-exited": "주인 프로세스가 끝남",
    "owner-pid-reused": "주인 pid를 다른 프로세스가 다시 씀",
}


@dataclass(frozen=True)
class OwnedContainer:
    name: str
    owner_pid: int
    created_at_ms: int


@dataclass(frozen=True)
class OrphanVerdict:
    container: OwnedContainer
    reason: Reason


@dataclass(frozen=True)
class ProcessState:
    """`started_at_ms`가 None이면 시작 시각을 모른다는 뜻이고, 그 container는 지우지 않는다."""

    alive: bool
    started_at_ms: int | None


def owned_container_name(task: str, now_ms: Callable[[], int] | None = None) -> str:
    clock = now_ms or (lambda: time.time_ns() // 1_000_000)
    return f"eatbid-{task}-{os.getpid()}-{clock()}"


def parse_owned_container_name(name: str) -> OwnedContainer | None:
    match = _OWNED_NAME.match(name)
    if match is None:
        return None
    return OwnedContainer(
        name=name, owner_pid=int(match[1]), created_at_ms=int(match[2])
    )


if sys.platform == "win32":
    import ctypes
    from ctypes import wintypes

    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _kernel32.OpenProcess.restype = wintypes.HANDLE
    _kernel32.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
    _PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
    _ERROR_INVALID_PARAMETER = 87
    _STILL_ACTIVE = 259
    _FILETIME_UNIX_EPOCH = 116_444_736_000_000_000

    def process_state(pid: int) -> ProcessState:
        # Windows에서 `os.kill(pid, 0)`은 존재 확인이 아니라 CTRL_C_EVENT 전송이므로 쓰지 않는다.
        # 없는 pid만 ERROR_INVALID_PARAMETER로 열기에 실패하고, 권한 거절은 살아 있는 것으로 본다.
        handle = _kernel32.OpenProcess(_PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            return ProcessState(
                alive=ctypes.get_last_error() != _ERROR_INVALID_PARAMETER,
                started_at_ms=None,
            )
        try:
            exit_code = wintypes.DWORD()
            if (
                _kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code))
                and exit_code.value != _STILL_ACTIVE
            ):
                return ProcessState(alive=False, started_at_ms=None)
            creation, exited, kernel, user = (wintypes.FILETIME() for _ in range(4))
            if not _kernel32.GetProcessTimes(
                handle,
                ctypes.byref(creation),
                ctypes.byref(exited),
                ctypes.byref(kernel),
                ctypes.byref(user),
            ):
                return ProcessState(alive=True, started_at_ms=None)
            ticks = (creation.dwHighDateTime << 32) | creation.dwLowDateTime
            return ProcessState(
                alive=True, started_at_ms=(ticks - _FILETIME_UNIX_EPOCH) // 10_000
            )
        finally:
            _kernel32.CloseHandle(handle)

else:

    def process_state(pid: int) -> ProcessState:
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return ProcessState(alive=False, started_at_ms=None)
        except PermissionError:
            return ProcessState(alive=True, started_at_ms=None)
        result = subprocess.run(
            ["ps", "-o", "etimes=", "-p", str(pid)],
            check=False,
            capture_output=True,
            text=True,
        )
        elapsed = result.stdout.strip()
        if result.returncode != 0 or not elapsed.isdigit():
            return ProcessState(alive=True, started_at_ms=None)
        return ProcessState(
            alive=True, started_at_ms=time.time_ns() // 1_000_000 - int(elapsed) * 1000
        )


def select_orphans(
    names: Iterable[str], *, self_pid: int, probe: Callable[[int], ProcessState]
) -> list[OrphanVerdict]:
    """자기 pid의 container, 산 주인의 container, 시작 시각을 모르는 산 pid의 container는 남긴다."""
    verdicts: list[OrphanVerdict] = []
    for name in names:
        container = parse_owned_container_name(name)
        if container is None or container.owner_pid == self_pid:
            continue
        state = probe(container.owner_pid)
        if not state.alive:
            verdicts.append(OrphanVerdict(container, "owner-exited"))
        elif (
            state.started_at_ms is not None
            and state.started_at_ms > container.created_at_ms + PID_REUSE_SLACK_MS
        ):
            verdicts.append(OrphanVerdict(container, "owner-pid-reused"))
    return verdicts


def reap_orphan_test_containers() -> list[str]:
    """회수 label을 단 container 가운데 주인이 죽은 것을 지우고, 지운 이름을 표준 오류에 남긴다."""
    try:
        listed = subprocess.run(
            [
                "docker",
                "ps",
                "--all",
                "--filter",
                f"label={REAP_LABEL}",
                "--format",
                "{{.Names}}",
            ],
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        ).stdout
    except (OSError, subprocess.CalledProcessError) as error:
        # 회수는 청소이지 시험의 전제가 아니다. docker 조회가 실패하면 뒤의 container 기동이 진짜 원인을 말한다.
        print(f"[reap] 시험 DB container 회수를 건너뜁니다: {error}", file=sys.stderr)
        return []
    removed: list[str] = []
    for verdict in select_orphans(
        listed.split(), self_pid=os.getpid(), probe=process_state
    ):
        name = verdict.container.name
        subprocess.run(
            ["docker", "rm", "--force", "--volumes", name], check=False, capture_output=True
        )
        print(
            f"[reap] 시험 DB container를 지웠습니다: {name} "
            f"({_REASON_TEXT[verdict.reason]}, pid {verdict.container.owner_pid})",
            file=sys.stderr,
        )
        removed.append(name)
    return removed
