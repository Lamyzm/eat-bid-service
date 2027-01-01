"""모듈 책임: 운영을 조사하는 명령이 쓰는 보기 전용 접속(kubectl 문맥과 DB 읽기 역할)을 열고, `pnpm ops:access`로 새로 받고, 쓸 수 없을 때 까닭과 갱신 방법을 알린다.

왜 따로 두는가(ADR 0154): 조사는 자주 하고 바꾸는 일은 드물다. 조사 명령은 늘 문맥 `eatbid-prod-read`를 쓰고, 그 문맥의 토큰은
ServiceAccount `eatbid-ops-read`(infra/base/ops-read-access.yaml)의 것이며 30일 뒤 만료된다. 관리자 문맥 `eatbid-prod`는 여기서
토큰과 DB 비밀번호를 새로 받을 때만 쓴다.

받은 값은 사용자 폴더의 `.kube` 아래 파일 둘에만 쓴다. 토큰은 kubeconfig의 `tokenFile`이 가리키고, DB 비밀번호는 libpq의
비밀번호 파일 꼴이다. 명령 인자, 화면, 오류 문구에는 싣지 않는다.
"""

from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import psycopg

from eatbid.monitoring.report_schedule import SEOUL

ADMIN_CONTEXT = "eatbid-prod"
READ_CONTEXT = "eatbid-prod-read"
NAMESPACE = "eatbid"
SERVICE_ACCOUNT = "eatbid-ops-read"
TOKEN_DURATION = "720h"
DATABASE = "eatbid"
DATABASE_ROLE = "eatbid_ops_read"
DATABASE_SECRET = ("eatbid-ops-read-db", "OPS_READ_DB_PASSWORD")

RENEW_GUIDE = (
    "`pnpm ops:access`로 새로 받으세요(관리자 문맥 `eatbid-prod`가 있는 PC). "
    "절차: docs/operations/accounts-and-secrets.md §5"
)


class ReadAccessError(RuntimeError):
    """보기 전용 접속을 쓸 수 없는 까닭. 문구를 그대로 사람에게 보여 준다."""


def token_file() -> Path:
    return Path.home() / ".kube" / f"{READ_CONTEXT}.token"


def password_file() -> Path:
    return Path.home() / ".kube" / f"{READ_CONTEXT}.pgpass"


def kubectl(*args: str, context: str | None = READ_CONTEXT) -> subprocess.CompletedProcess[bytes]:
    """`context=None`은 kubeconfig만 읽고 쓰는 `kubectl config`에 쓴다."""
    selected = ["--context", context] if context else []
    try:
        return subprocess.run(
            ["kubectl", *selected, *args], capture_output=True, timeout=60, check=False
        )
    except FileNotFoundError as error:
        raise ReadAccessError("이 PC에서 kubectl을 찾지 못했습니다.") from error
    except subprocess.TimeoutExpired as error:
        raise ReadAccessError("운영 클러스터가 60초 안에 답하지 않았습니다.") from error


def error_text(result: subprocess.CompletedProcess[bytes]) -> str:
    return result.stderr.decode("utf-8", "replace").strip()[:200]


def token_expiry(token: str) -> datetime:
    """ServiceAccount 토큰(JWT)의 만료 시각. 서명은 API 서버가 확인하므로 여기서는 본문만 읽는다."""
    body = token.split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    return datetime.fromtimestamp(claims["exp"], UTC)


def _seoul(at: datetime) -> str:
    return f"{at.astimezone(SEOUL):%Y-%m-%d %H:%M} KST"


def require_read_access(now: datetime) -> None:
    """조사를 시작하기 전에 접속을 쓸 수 있는지 확인한다. 못 쓰면 까닭과 갱신 방법을 담아 `ReadAccessError`를 낸다."""
    if kubectl("config", "get-contexts", READ_CONTEXT, context=None).returncode != 0:
        raise ReadAccessError(
            f"보기 전용 문맥 `{READ_CONTEXT}`가 이 PC에 없습니다. {RENEW_GUIDE}"
        )
    try:
        expires_at = token_expiry(token_file().read_text(encoding="utf-8").strip())
    except (OSError, ValueError, LookupError) as error:
        raise ReadAccessError(
            f"보기 전용 접속의 토큰 파일을 읽지 못했습니다. {RENEW_GUIDE}"
        ) from error
    if expires_at <= now:
        raise ReadAccessError(
            f"보기 전용 접속의 토큰이 {_seoul(expires_at)}에 만료됐습니다. {RENEW_GUIDE}"
        )
    answer = kubectl("auth", "whoami")
    if answer.returncode != 0:
        reason = error_text(answer)
        if "Unauthorized" in reason:
            raise ReadAccessError(
                f"API 서버가 보기 전용 접속의 토큰을 받지 않습니다(폐기됐거나 계정이 없음). {RENEW_GUIDE}"
            )
        raise ReadAccessError(f"운영 클러스터에 연결하지 못했습니다: {reason}")


@contextmanager
def _port_forward() -> Iterator[int]:
    process = subprocess.Popen(
        ["kubectl", "--context", READ_CONTEXT, "-n", NAMESPACE, "port-forward", "svc/postgres", ":5432"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        assert process.stdout is not None
        line = process.stdout.readline().decode("utf-8", "replace")
        found = re.search(r"127\.0\.0\.1:(\d+)", line)
        if not found:
            assert process.stderr is not None
            # 프로세스가 살아 있으면 stderr를 끝까지 읽을 수 없으므로 먼저 끝낸다.
            process.terminate()
            reason = process.stderr.read().decode("utf-8", "replace").strip()[:200]
            raise ReadAccessError(f"DB로 port-forward를 열지 못했습니다: {reason}")
        yield int(found.group(1))
    finally:
        process.terminate()
        process.wait(timeout=10)


@contextmanager
def read_only_connection() -> Iterator[psycopg.Connection[Any]]:
    """조사용 읽기 역할로 연 읽기 전용 세션. 역할에 쓰기 권한이 없고, 세션도 읽기 전용이라 쓰기는 서버가 거절한다."""
    if not password_file().is_file():
        raise ReadAccessError(f"DB 읽기 역할의 비밀번호 파일이 이 PC에 없습니다. {RENEW_GUIDE}")
    with _port_forward() as port:
        try:
            connection = psycopg.connect(
                host="127.0.0.1",
                port=port,
                dbname=DATABASE,
                user=DATABASE_ROLE,
                passfile=str(password_file()),
                options="-c default_transaction_read_only=on -c statement_timeout=60000",
                connect_timeout=15,
                autocommit=True,
            )
        except psycopg.OperationalError as error:
            if "password authentication failed" in str(error):
                raise ReadAccessError(
                    f"DB가 `{DATABASE_ROLE}`의 비밀번호를 받지 않습니다(역할이 없거나 비밀번호가 바뀜). {RENEW_GUIDE}"
                ) from error
            # 다시 시작하는 중, 연결 한도 초과, 로그인을 막은 역할이다. libpq 문구에는 비밀번호가 들지 않는다.
            raise ReadAccessError(f"DB에 연결하지 못했습니다: {str(error).strip()[:300]}") from error
        with connection:
            yield connection


def _write_private(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.unlink(missing_ok=True)
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as file:
        file.write(text)


def _configure(*args: str) -> None:
    result = kubectl("config", *args, context=None)
    if result.returncode != 0:
        raise ReadAccessError(f"kubeconfig를 고치지 못했습니다: {error_text(result)}")


def renew_token() -> datetime:
    """관리자 문맥으로 토큰을 받아 파일에 쓰고 보기 전용 문맥을 맞춘다. 지금 고른 문맥은 바꾸지 않는다."""
    cluster = kubectl(
        "config", "view", "-o", f'jsonpath={{.contexts[?(@.name=="{ADMIN_CONTEXT}")].context.cluster}}', context=None
    )
    cluster_name = cluster.stdout.decode("utf-8").strip()
    if not cluster_name:
        raise ReadAccessError(
            f"이 PC에 관리자 문맥 `{ADMIN_CONTEXT}`가 없어 토큰을 받을 수 없습니다. 그 문맥이 있는 PC에서 실행하세요."
        )
    issued = kubectl(
        "-n", NAMESPACE, "create", "token", SERVICE_ACCOUNT, f"--duration={TOKEN_DURATION}", context=ADMIN_CONTEXT
    )
    if issued.returncode != 0:
        raise ReadAccessError(f"토큰을 받지 못했습니다: {error_text(issued)}")
    token = issued.stdout.decode("utf-8").strip()
    _write_private(token_file(), token)
    _configure("set", f"users.{READ_CONTEXT}.tokenFile", str(token_file()))
    _configure(
        "set-context", READ_CONTEXT, f"--cluster={cluster_name}", f"--user={READ_CONTEXT}", f"--namespace={NAMESPACE}"
    )
    return token_expiry(token)


def renew_database_password() -> None:
    """Infisical이 소유한 비밀번호를 클러스터 Secret에서 읽어 libpq 비밀번호 파일로 옮긴다."""
    name, key = DATABASE_SECRET
    result = kubectl(
        "-n", NAMESPACE, "get", "secret", name, "-o", f'go-template={{{{index .data "{key}"}}}}', context=ADMIN_CONTEXT
    )
    if result.returncode != 0 or not result.stdout or result.stdout == b"<no value>":
        raise ReadAccessError(
            f"Secret `{name}`의 `{key}`를 읽지 못했습니다. "
            "Infisical에 값이 있고 operator가 그 경로를 읽는지 확인하세요(accounts-and-secrets.md §5)."
        )
    password = base64.b64decode(result.stdout).decode("utf-8")
    escaped = password.replace("\\", "\\\\").replace(":", "\\:")
    _write_private(password_file(), f"127.0.0.1:*:{DATABASE}:{DATABASE_ROLE}:{escaped}\n")


def main() -> int:
    try:
        expires_at = renew_token()
        sys.stdout.write(f"문맥 `{READ_CONTEXT}`: {_seoul(expires_at)}까지\n")
        renew_database_password()
        require_read_access(datetime.now(UTC))
        with read_only_connection() as connection:
            connection.execute("select 1")
        sys.stdout.write(f"DB 역할 `{DATABASE_ROLE}`: 접속 확인\n")
    except ReadAccessError as error:
        sys.stderr.write(f"{error}\n")
        return 1
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    sys.stderr.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    raise SystemExit(main())
