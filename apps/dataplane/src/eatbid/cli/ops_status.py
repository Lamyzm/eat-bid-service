"""모듈 책임: 운영 PC에서 `pnpm ops:status`로 운영 상태 한 장을 읽는 입구 — kubectl 읽기와 읽기 전용 DB 계정만으로 조회를 만든다.

왜 이 경로인가: 감시 회차는 클러스터 안에서 ServiceAccount로 돈다. 총괄 에이전트는 밖(운영 PC)에서 같은 사실을 읽어야
하는데, 클러스터에 파드를 띄우는 것은 운영 쓰기다. 그래서
- Kubernetes는 `kubectl --context eatbid-prod get --raw`(GET)만 쓴다. Service 응답 확인도 API 서버 proxy GET이다.
- DB는 `kubectl port-forward`로 붙되 Grafana의 읽기 전용 역할 `eatbid_grafana`(db-provisioning.sql: monitoring·mart와
  ingest 몇 표 SELECT만)로 접속하고, 세션도 `default_transaction_read_only`로 연다. 쓰기 권한이 있는 계정은 쓰지 않는다.
- 비밀번호는 Secret에서 메모리로만 읽고 어디에도 찍지 않는다. 오류 문구에도 싣지 않는다.

백업 시각은 R2 객체 나이가 원칙이지만(backup.py), R2 자격을 운영 PC로 꺼내지 않는다. 대신 마지막으로 성공한 백업
회차가 끝난 시각을 쓰고, 객체 나이 판정은 감시 회차의 `backup-*` 위반이 원장에 남긴다.
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import subprocess
import sys
from collections.abc import Iterator, Mapping, Sequence
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any, LiteralString, cast
from urllib.parse import quote, urlencode, urlsplit

import psycopg
from psycopg import sql as psycopg_sql
from psycopg.rows import dict_row

from eatbid.monitoring.cluster import WORKFLOWS_PATH
from eatbid.monitoring.ops_status import (
    collect_ops_status,
    format_ops_status,
    ops_status_json,
)
from eatbid.monitoring.status_cluster import METRICS_QUERY_URL
from eatbid.monitoring.status_collect import StatusSources

CONTEXT = "eatbid-prod"
NAMESPACE = "eatbid"
READ_ROLE = "eatbid_grafana"
READ_ROLE_SECRET = ("eatbid-observability", "GRAFANA_DB_PASSWORD")
BACKUP_CRON = "eatbid-db-backup"


def _kubectl(*args: str, verbose: bool = False) -> subprocess.CompletedProcess[bytes]:
    command = ["kubectl", "--context", CONTEXT, *args]
    if verbose:
        command.append("-v=6")
    return subprocess.run(command, capture_output=True, timeout=60, check=False)


def list_resources(path: str) -> list[Mapping[str, Any]]:
    result = _kubectl("get", "--raw", path)
    if result.returncode != 0:
        raise RuntimeError(result.stderr.decode("utf-8", "replace").strip()[:200])
    items = json.loads(result.stdout).get("items")
    return list(items) if isinstance(items, list) else []


def _service_proxy_path(url: str) -> str:
    """`http://server.eatbid.svc/health/ready` → API 서버의 Service proxy 경로."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    service, namespace = host.split(".")[0], host.split(".")[1]
    port = parts.port or 80
    query = f"?{parts.query}" if parts.query else ""
    return f"/api/v1/namespaces/{namespace}/services/{service}:{port}/proxy{parts.path}{query}"


# kubectl 1.3x의 -v=6 응답 줄: `"Response" verb="GET" url="…" status="200 OK"`. 옛 꼴 `GET https://… 200 OK`도 받는다.
_STATUS_LINE = re.compile(r'(?:status="(\d{3})|GET https://\S+ (\d{3}) )')


def probe_http(url: str) -> int:
    """Service proxy로 GET하고 응답 코드를 돌려준다. kubectl은 2xx가 아니면 실패로 끝나므로 코드는 -v=6 줄에서 읽는다."""
    result = _kubectl("get", "--raw", _service_proxy_path(url), verbose=True)
    found = _STATUS_LINE.findall(result.stderr.decode("utf-8", "replace"))
    if not found:
        raise RuntimeError("응답 코드를 읽지 못함")
    return int(next(code for code in found[-1] if code))


def query_metrics(promql: str) -> Mapping[str, Any]:
    path = _service_proxy_path(METRICS_QUERY_URL) + "?" + urlencode({"query": promql}, quote_via=quote)
    result = _kubectl("get", "--raw", path)
    if result.returncode != 0:
        raise RuntimeError(result.stderr.decode("utf-8", "replace").strip()[:200])
    payload = json.loads(result.stdout)
    if not isinstance(payload, Mapping) or payload.get("status") != "success":
        raise ValueError(f"지표 질의 실패: {promql}")
    return payload


def newest_backup() -> datetime | None:
    """마지막으로 성공한 백업 회차가 끝난 시각. 성공 회차는 1시간 남으므로 그보다 오래되면 None이다."""
    finished: list[datetime] = []
    for workflow in list_resources(WORKFLOWS_PATH):
        labels = (workflow.get("metadata") or {}).get("labels") or {}
        status = workflow.get("status") or {}
        if labels.get("workflows.argoproj.io/cron-workflow") != BACKUP_CRON:
            continue
        if status.get("phase") == "Succeeded" and status.get("finishedAt"):
            finished.append(datetime.fromisoformat(status["finishedAt"]))
    return max(finished, default=None)


def _secret(name: str, key: str) -> str:
    result = _kubectl("-n", NAMESPACE, "get", "secret", name, "-o", f"go-template={{{{index .data \"{key}\"}}}}")
    if result.returncode != 0 or not result.stdout:
        raise RuntimeError(f"Secret {name}의 {key}를 읽지 못함")
    return base64.b64decode(result.stdout).decode("utf-8")


@contextmanager
def _port_forward() -> Iterator[int]:
    process = subprocess.Popen(
        ["kubectl", "--context", CONTEXT, "-n", NAMESPACE, "port-forward", "svc/postgres", ":5432"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        assert process.stdout is not None
        line = process.stdout.readline().decode("utf-8", "replace")
        found = re.search(r"127\.0\.0\.1:(\d+)", line)
        if not found:
            raise RuntimeError(f"port-forward 실패: {line.strip()[:200]}")
        yield int(found.group(1))
    finally:
        process.terminate()
        process.wait(timeout=10)


@contextmanager
def read_only_query() -> Iterator[Any]:
    password = _secret(*READ_ROLE_SECRET)
    with _port_forward() as port, psycopg.connect(
        host="127.0.0.1",
        port=port,
        dbname="eatbid",
        user=READ_ROLE,
        password=password,
        options="-c default_transaction_read_only=on -c statement_timeout=60000",
        connect_timeout=15,
        autocommit=True,
    ) as connection:

        def run_query(sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
            # 질의마다 짧은 읽기 전용 트랜잭션 하나. 세션이 이미 read_only라 쓰기는 서버가 거절한다.
            with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(psycopg_sql.SQL(cast(LiteralString, sql)), parameters)
                return list(cursor.fetchall()) if cursor.description else []

        yield run_query


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="ops:status",
        description="운영(eatbid-prod) 상태를 읽기 전용으로 한 장에 모은다. 감시 회차·텔레그램 보고와 같은 판정을 쓴다.",
    )
    parser.add_argument("--json", action="store_true", help="기계가 읽는 JSON으로 낸다")
    parser.add_argument("--environment", default="prod", help="감시 원장의 environment 값")
    args = parser.parse_args(argv)
    sources = StatusSources(
        list_resources=list_resources,
        probe_http=probe_http,
        newest_backup=newest_backup,
        query_metrics=query_metrics,
    )
    with read_only_query() as run_query:
        status = collect_ops_status(
            environment=args.environment,
            now=datetime.now(UTC),
            run_query=run_query,
            sources=sources,
            list_resources=list_resources,
        )
    if args.json:
        json.dump(ops_status_json(status), sys.stdout, ensure_ascii=False, indent=2)
        sys.stdout.write("\n")
    else:
        sys.stdout.write(format_ops_status(status) + "\n")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    raise SystemExit(main())
