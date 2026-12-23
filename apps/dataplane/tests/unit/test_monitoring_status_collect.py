"""모듈 책임: 상태 보고의 사실 수집이 DB 행·Kubernetes 객체를 맞게 옮기고, 원천 하나가 막혀도 나머지 구획을 채우는지 고정한다."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from eatbid.monitoring.cluster import APPLICATIONS_PATH
from eatbid.monitoring.expectations import EXPECTATIONS
from eatbid.monitoring.report_schedule import report_slot
from eatbid.monitoring.status_cluster import (
    DEPLOYMENTS_PATH,
    PODS_PATH,
    PVC_PATH,
    node_disk,
    short_image,
)
from eatbid.monitoring.status_collect import (
    BACKFILL_SQL,
    CRAWLER_RUNS_SQL,
    DATABASE_SIZE_SQL,
    EXCLUDED_SQL,
    LAST_SUCCESS_SQL,
    RECONCILE_SQL,
    WATCH_TICKS_SQL,
    StatusSources,
    collect_status_report,
)
from eatbid.monitoring.status_facts import (
    CrawlerFacts,
    DatabaseFacts,
    NodeDisk,
    PublicationFacts,
    Unavailable,
    WatchFacts,
)

_지금 = datetime(2026, 9, 29, 11, 18, tzinfo=UTC)  # 20:18 KST
_자리 = report_slot(_지금)
assert _자리 is not None
_멈춘_발행 = next(e for e in EXPECTATIONS if e.key == "stale-validated-publication")

_행: dict[str, Sequence[Mapping[str, Any]]] = {
    CRAWLER_RUNS_SQL: [
        {
            "started": 119,
            "succeeded": 117,
            "failed": 1,
            "running": 1,
            "unfinished": 0,
            "published": 1204,
            "average_duration": timedelta(minutes=7),
            "longest_duration": timedelta(minutes=36),
        }
    ],
    LAST_SUCCESS_SQL: [{"last_success_at": _지금 - timedelta(minutes=21)}],
    RECONCILE_SQL: [
        {
            "status": "published",
            "started_at": _지금 - timedelta(hours=13),
            "ended_at": _지금 - timedelta(hours=12, minutes=40),
            "published_count": 512,
        }
    ],
    EXCLUDED_SQL: [{"excluded": 3}],
    BACKFILL_SQL: [
        {"complete": 58, "total": 60, "unresolved": 2, "unresolved_windows": 1}
    ],
    _멈춘_발행.sql: [{"publication_id": "p1"}],
    DATABASE_SIZE_SQL: [{"size_bytes": 5 * 1024**3}],
}


def _질의(sql: str, _parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
    return _행[sql]


_클러스터: dict[str, Sequence[Mapping[str, Any]]] = {
    DEPLOYMENTS_PATH: [
        {
            "metadata": {"name": "server"},
            "spec": {"replicas": 1},
            "status": {"readyReplicas": 1},
        },
        {"metadata": {"name": "web"}, "spec": {"replicas": 1}, "status": {}},
    ],
    PODS_PATH: [
        {
            "metadata": {"name": "server-abc", "labels": {"app": "server"}},
            "status": {
                "containerStatuses": [
                    {
                        "restartCount": 2,
                        "lastState": {
                            "terminated": {"finishedAt": "2026-09-29T04:00:00Z"}
                        },
                    }
                ]
            },
        },
        {
            "metadata": {"name": "postgres-x", "labels": {"app": "postgres"}},
            "status": {},
        },
    ],
    PVC_PATH: [
        {
            "metadata": {
                "name": "pgdata",
                "annotations": {"volume.kubernetes.io/selected-node": "eatbid-k3s"},
            },
            "status": {"capacity": {"storage": "2Gi"}},
        }
    ],
    APPLICATIONS_PATH: [
        {
            "metadata": {"name": "eatbid-prod"},
            "status": {
                "sync": {"status": "Synced", "revision": "3f9c2a1d0b7e"},
                "health": {"status": "Healthy"},
                "summary": {
                    "images": [
                        "ghcr.io/lamyzm/eatbid-server@sha256:0c6c0292fd12371c1f7d23cff6d9de8f",
                        "docker.io/library/postgres:16",
                    ]
                },
            },
        }
    ],
}


def _목록(path: str) -> Sequence[Mapping[str, Any]]:
    return _클러스터[path]


def _시료(
    metric: str, mount: str, value: int, node: str = "eatbid-k3s"
) -> Mapping[str, Any]:
    return {
        "metric": {"__name__": metric, "node": node, "mountpoint": mount},
        "value": [1796751221, str(value)],
    }


def _지표(promql: str) -> Mapping[str, Any]:
    """운영 node-exporter 응답 꼴(2026-12-09 victoria-metrics). 노드 선택자가 질의에 들어가야 값을 준다."""
    assert 'node="eatbid-k3s"' in promql, promql
    metric = promql.split("{", 1)[0]
    values = {
        "node_filesystem_avail_bytes": {"/": 160 * 1024**3, "/boot": 700 * 1024**2},
        "node_filesystem_size_bytes": {"/": 290 * 1024**3, "/boot": 900 * 1024**2},
    }[metric]
    return {
        "status": "success",
        "data": {
            "resultType": "vector",
            "result": [_시료(metric, mount, value) for mount, value in values.items()],
        },
    }


def test_DB와_클러스터와_백업에서_구획마다_사실을_모은다() -> None:
    보고 = collect_status_report(
        environment="prod",
        slot=_자리,
        now=_지금,
        run_query=_질의,
        sources=StatusSources(
            list_resources=_목록,
            probe_http=lambda url: 200 if "server" in url else 503,
            newest_backup=lambda: _지금 - timedelta(minutes=13),
            query_metrics=_지표,
        ),
        problems=(),
    )

    assert isinstance(보고.crawler, CrawlerFacts)
    assert (보고.crawler.planned, 보고.crawler.started, 보고.crawler.skipped) == (
        121,
        119,
        2,
    )
    assert (보고.crawler.published, 보고.crawler.excluded) == (1204, 3)
    assert (
        보고.crawler.reconcile is not None and 보고.crawler.reconcile.published == 512
    )
    assert 보고.publication == PublicationFacts(1, 58, 60, 2, 1)
    assert 보고.database == DatabaseFacts(
        size_bytes=5 * 1024**3,
        disk=NodeDisk(
            node="eatbid-k3s",
            mountpoint="/",
            available_bytes=160 * 1024**3,
            size_bytes=290 * 1024**3,
        ),
        last_backup_at=_지금 - timedelta(minutes=13),
    )
    assert not isinstance(보고.backend, Unavailable)
    server, web = 보고.backend
    assert (server.ready, server.desired, server.restarts, server.http_status) == (
        1,
        1,
        2,
        200,
    )
    assert server.last_restart_at == datetime(2026, 9, 29, 4, 0, tzinfo=UTC)
    assert (web.ready, web.desired, web.restarts, web.http_status) == (0, 1, 0, 503)
    assert not isinstance(보고.deploy, Unavailable)
    assert 보고.deploy[0].images == ("eatbid-server@sha256:0c6c0292fd12",)
    assert 보고.deploy[0].revision == "3f9c2a1d0b7e"


def test_클러스터_읽기가_막혀도_DB_구획은_채우고_막힌_구획만_확인_못_함이다() -> None:
    def 막힌_목록(path: str) -> Sequence[Mapping[str, Any]]:
        raise PermissionError(f"403 {path}")

    def 끊긴_HTTP(url: str) -> int:
        raise ConnectionError(url)

    보고 = collect_status_report(
        environment="prod",
        slot=_자리,
        now=_지금,
        run_query=_질의,
        sources=StatusSources(
            list_resources=막힌_목록, probe_http=끊긴_HTTP, query_metrics=_지표
        ),
        problems=(),
    )

    assert isinstance(보고.crawler, CrawlerFacts)
    assert isinstance(보고.publication, PublicationFacts)
    assert (
        isinstance(보고.backend, Unavailable)
        and "PermissionError" in 보고.backend.reason
    )
    assert isinstance(보고.deploy, Unavailable)
    assert 보고.database.size_bytes == 5 * 1024**3
    assert isinstance(보고.database.disk, Unavailable)
    assert 보고.database.last_backup_at == Unavailable("백업 조회 수단 없음")


def test_DB_질의가_깨지면_크롤러와_발행은_확인_못_함이다() -> None:
    def 깨진_질의(
        _sql: str, _parameters: Mapping[str, Any]
    ) -> Sequence[Mapping[str, Any]]:
        raise RuntimeError("connection lost")

    보고 = collect_status_report(
        environment="prod",
        slot=_자리,
        now=_지금,
        run_query=깨진_질의,
        sources=StatusSources(),
        problems=(),
    )

    assert 보고.crawler == Unavailable("RuntimeError: connection lost")
    assert 보고.publication == Unavailable("RuntimeError: connection lost")
    assert 보고.database.size_bytes == Unavailable("RuntimeError: connection lost")


def test_정시_수집_질의는_회차의_실행_중_기준_시각을_한_시간_앞으로_넘긴다() -> None:
    받은: dict[str, Any] = {}

    def 기록(sql: str, parameters: Mapping[str, Any]) -> Sequence[Mapping[str, Any]]:
        if sql == CRAWLER_RUNS_SQL:
            받은.update(parameters)
        return _행[sql]

    collect_status_report(
        environment="prod",
        slot=_자리,
        now=_지금,
        run_query=기록,
        sources=StatusSources(),
        problems=(),
    )

    assert 받은["running_since"] == _지금 - timedelta(hours=1)


def test_지표_조회_수단이_없으면_디스크는_확인_못_함이다() -> None:
    보고 = collect_status_report(
        environment="prod",
        slot=_자리,
        now=_지금,
        run_query=_질의,
        sources=StatusSources(list_resources=_목록),
        problems=(),
    )

    assert 보고.database.disk == Unavailable("지표 조회 수단 없음")


def test_노드_디스크는_local_path_저장_경로를_담은_가장_깊은_마운트를_고른다() -> None:
    def 따로_마운트(promql: str) -> Mapping[str, Any]:
        metric = promql.split("{", 1)[0]
        return {
            "status": "success",
            "data": {
                "result": [
                    _시료(metric, "/", 10),
                    _시료(metric, "/var/lib/rancher", 20),
                    _시료(metric, "/var/lib/rancher-old", 30),
                ]
            },
        }

    디스크 = node_disk(_목록, 따로_마운트)

    assert (디스크.node, 디스크.mountpoint, 디스크.available_bytes) == (
        "eatbid-k3s",
        "/var/lib/rancher",
        20,
    )


def test_PVC에_노드_표시가_없으면_디스크를_어림하지_않고_실패한다() -> None:
    def 표시_없음(path: str) -> Sequence[Mapping[str, Any]]:
        return [{"metadata": {"name": "pgdata"}}] if path == PVC_PATH else []

    with pytest.raises(LookupError):
        node_disk(표시_없음, _지표)


def test_이미지는_이름과_digest_앞_12자리로_줄인다() -> None:
    assert (
        short_image("ghcr.io/lamyzm/eatbid-web@sha256:d8a04107853da577ac1275a0f771797c")
        == "eatbid-web@sha256:d8a04107853d"
    )
    assert short_image("ghcr.io/lamyzm/eatbid-web:dev") == "eatbid-web:dev"


def test_감시_줄은_첫_기록부터_예약_대비_빈_회차를_실패와_따로_센다() -> None:
    # 보고 기간 끝(20:10 KST = 11:10 UTC) 20분 전 회차부터 기록이 있다 → 10:51~11:09 홀수 분 10회 예약.
    행 = {
        **_행,
        WATCH_TICKS_SQL: [
            {
                "published": 1,
                "no_new": 6,
                "held": 0,
                "paused": 0,
                "failed": 1,
                "new_count": 2,
                "source_calls": 31,
                "first_started_at": datetime(2026, 9, 29, 10, 51, 4, tzinfo=UTC),
            }
        ],
    }
    보고 = collect_status_report(
        environment="prod",
        slot=_자리,
        now=_지금,
        run_query=lambda sql, _parameters: 행[sql],
        sources=StatusSources(),
        problems=(),
    )

    assert isinstance(보고.crawler, CrawlerFacts)
    감시 = 보고.crawler.watch
    assert isinstance(감시, WatchFacts)
    assert (감시.recorded, 감시.failed, 감시.missing) == (8, 1, 2)
    assert (감시.new_count, 감시.source_calls) == (2, 31)


def test_감시_줄_기록이_없는_기간은_빈_회차를_지어내지_않는다() -> None:
    행 = {**_행, WATCH_TICKS_SQL: [{"first_started_at": None}]}
    보고 = collect_status_report(
        environment="prod",
        slot=_자리,
        now=_지금,
        run_query=lambda sql, _parameters: 행[sql],
        sources=StatusSources(),
        problems=(),
    )

    assert isinstance(보고.crawler, CrawlerFacts)
    assert 보고.crawler.watch is None
