"""모듈 책임: 상태 보고의 백엔드·웹·DB 디스크·배포 구획 사실을 Kubernetes API 응답과 클러스터 안 HTTP 응답에서 읽어 옮긴다.

왜 DB 질의와 나누는가: Kubernetes 객체의 모양(Deployment·Pod·PVC·Application)과 권한은 DB 스키마와 다른 이유로
바뀐다. 이 모듈이 읽는 Kubernetes 경로는 전부 `infra/base/workflows/monitoring-rbac.yaml`이 get·list로만 허락한 것이다.
노드 디스크는 Kubernetes가 아니라 클러스터 안 지표 저장소(victoria-metrics)에서 읽는다.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from datetime import UTC, datetime
from typing import Any

from .cluster import APPLICATIONS_PATH, ResourceLister
from .status_facts import (
    ApplicationFacts,
    NodeDisk,
    Unavailable,
    WorkloadFacts,
    attempt,
)

HttpProbe = Callable[[str], int]
"""URL 하나를 GET해 상태 코드를 돌려준다. 연결 자체가 안 되면 예외다."""

NAMESPACE = "eatbid"
DEPLOYMENTS_PATH = f"/apis/apps/v1/namespaces/{NAMESPACE}/deployments"
PODS_PATH = f"/api/v1/namespaces/{NAMESPACE}/pods"
PVC_PATH = f"/api/v1/namespaces/{NAMESPACE}/persistentvolumeclaims"
DATABASE_VOLUME = "pgdata"

# 클러스터 안 Service 주소와 각 Deployment의 readinessProbe 경로다(infra/base/app.yaml). kubelet이 보는 것과 같은
# 경로를 Service를 거쳐 한 번 더 묻는다 — 파드가 Ready여도 Service가 엉뚱한 곳을 가리키면 사이트는 죽어 있다.
WORKLOADS: tuple[tuple[str, str], ...] = (
    ("server", f"http://server.{NAMESPACE}.svc/health/ready"),
    ("web", f"http://web.{NAMESPACE}.svc/results"),
)


def _metadata(resource: Mapping[str, Any]) -> Mapping[str, Any]:
    value = resource.get("metadata")
    return value if isinstance(value, Mapping) else {}


def _block(resource: Mapping[str, Any], name: str) -> Mapping[str, Any]:
    value = resource.get(name)
    return value if isinstance(value, Mapping) else {}


def _instant(raw: object) -> datetime | None:
    if not isinstance(raw, str) or not raw:
        return None
    try:
        moment = datetime.fromisoformat(raw)
    except ValueError:
        return None
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=UTC)


def _count(value: object, default: int = 0) -> int:
    return (
        int(value) if isinstance(value, int | str) and str(value).isdigit() else default
    )


def workload_facts(
    name: str,
    deployments: Sequence[Mapping[str, Any]],
    pods: Sequence[Mapping[str, Any]],
    http_status: int | Unavailable,
) -> WorkloadFacts:
    """Deployment 하나의 준비 상태와 그 파드들의 재시작 합계. 파드는 `app` label로 묶는다(infra/base/app.yaml)."""
    deployment = next(
        (item for item in deployments if _metadata(item).get("name") == name), {}
    )
    restarts = 0
    last_restart: datetime | None = None
    for pod in pods:
        labels = _metadata(pod).get("labels")
        if not isinstance(labels, Mapping) or labels.get("app") != name:
            continue
        for container in _block(pod, "status").get("containerStatuses") or ():
            if not isinstance(container, Mapping):
                continue
            restarts += _count(container.get("restartCount"))
            terminated = _block(_block(container, "lastState"), "terminated")
            finished = _instant(terminated.get("finishedAt"))
            if finished is not None and (
                last_restart is None or finished > last_restart
            ):
                last_restart = finished
    return WorkloadFacts(
        name=name,
        ready=_count(_block(deployment, "status").get("readyReplicas")),
        # Deployment가 목록에 없으면 기대 1, 준비 0이다. 없어진 Deployment는 정상이 아니다.
        desired=_count(_block(deployment, "spec").get("replicas"), default=1),
        restarts=restarts,
        last_restart_at=last_restart,
        http_status=http_status,
    )


def _http_status(probe: HttpProbe | None, url: str) -> int | Unavailable:
    if probe is None:
        return Unavailable("HTTP 조회 수단 없음")
    return attempt(lambda: probe(url))


def collect_workloads(
    list_resources: ResourceLister, probe: HttpProbe | None
) -> tuple[WorkloadFacts, ...]:
    deployments = list_resources(DEPLOYMENTS_PATH)
    pods = list_resources(PODS_PATH)
    return tuple(
        workload_facts(name, deployments, pods, _http_status(probe, url))
        for name, url in WORKLOADS
    )


DATABASE_NODE_ANNOTATION = "volume.kubernetes.io/selected-node"
LOCAL_PATH_STORAGE = "/var/lib/rancher/k3s/storage"
"""local-path provisioner가 PVC 디렉터리를 만드는 곳(kube-system ConfigMap `local-path-config`의 기본 경로).
pgdata의 실제 한도는 이 경로를 담은 노드 파일시스템이다."""

METRICS_QUERY_URL = "http://victoria-metrics.observability.svc:8428/api/v1/query"
"""클러스터 안 지표 저장소의 Prometheus 즉시 질의 주소. node-exporter를 긁는 곳이 이것 하나다(observability)."""

MetricsQuery = Callable[[str], Mapping[str, Any]]
"""PromQL 즉시 질의 하나를 보내 Prometheus HTTP API 응답 JSON을 돌려준다. 연결이 안 되면 예외다."""


def database_node(list_resources: ResourceLister) -> str:
    """pgdata가 묶인 노드 이름. local-path PVC는 스케줄러가 고른 노드를 annotation으로 남긴다."""
    for claim in list_resources(PVC_PATH):
        metadata = _metadata(claim)
        if metadata.get("name") == DATABASE_VOLUME:
            annotations = metadata.get("annotations")
            node = (
                annotations.get(DATABASE_NODE_ANNOTATION)
                if isinstance(annotations, Mapping)
                else None
            )
            if not isinstance(node, str) or not node:
                raise LookupError(f"PVC {DATABASE_VOLUME}에 노드 annotation 없음")
            return node
    raise LookupError(f"PVC {DATABASE_VOLUME} 없음")


def _samples(payload: Mapping[str, Any]) -> list[tuple[Mapping[str, Any], int]]:
    data = payload.get("data")
    result = data.get("result") if isinstance(data, Mapping) else None
    samples: list[tuple[Mapping[str, Any], int]] = []
    for item in result or ():
        if not isinstance(item, Mapping):
            continue
        labels, value = item.get("metric"), item.get("value")
        if isinstance(labels, Mapping) and isinstance(value, list | tuple):
            samples.append((labels, int(float(value[1]))))
    return samples


def _covering_mount(mountpoints: Sequence[str], path: str) -> str | None:
    """`path`를 담은 마운트 가운데 가장 깊은 것. `/`만 있으면 `/`다."""
    covering = [
        mount
        for mount in mountpoints
        if path == mount or path.startswith(mount.rstrip("/") + "/")
    ]
    return max(covering, key=len, default=None)


def node_disk(list_resources: ResourceLister, query_metrics: MetricsQuery) -> NodeDisk:
    """DB 파일이 놓인 노드 파일시스템의 남은 양과 전체 크기.

    왜 PVC 용량이 아닌가: local-path PVC의 선언 용량(2Gi)은 한도가 아니라 장식이다. 2026-12-08 보고가 그것을 분모로
    "약 3338%"를 냈다(#388). 실제로 차는 것은 노드 디스크이고 2026-10-07에 90%까지 찼다(EAT-303).
    왜 kubelet 통계가 아닌 node-exporter인가: kubelet stats는 nodes/proxy 권한이 필요한데 그것은 노드의 모든 파드에
    명령을 보낼 수 있는 넓은 권한이다. node-exporter 값은 observability의 victoria-metrics가 이미 모은다.
    지표가 끊기면 이 줄만 "확인 못 함"이 된다 — DB 기대 판정은 여전히 PostgreSQL에 직접 묻는다(ADR 0046 결정 4).
    """
    node = database_node(list_resources)
    selector = f'{{node="{node}",fstype!~"tmpfs|overlay|squashfs"}}'
    available = _samples(query_metrics(f"node_filesystem_avail_bytes{selector}"))
    sizes = {
        str(labels.get("mountpoint")): value
        for labels, value in _samples(
            query_metrics(f"node_filesystem_size_bytes{selector}")
        )
    }
    by_mount = {str(labels.get("mountpoint")): value for labels, value in available}
    mount = _covering_mount(tuple(by_mount), LOCAL_PATH_STORAGE)
    if mount is None or mount not in sizes:
        raise LookupError(
            f"노드 {node}에서 {LOCAL_PATH_STORAGE}를 담은 파일시스템 지표 없음"
        )
    return NodeDisk(
        node=node,
        mountpoint=mount,
        available_bytes=by_mount[mount],
        size_bytes=sizes[mount],
    )


def short_image(image: str) -> str:
    """`ghcr.io/lamyzm/eatbid-server@sha256:0c6c…`를 `eatbid-server@sha256:0c6c0292fd12`로. 운영 이미지는 태그 없이
    digest로 고정되므로(ADR 0051) digest 앞 12자리가 릴리스를 가리키는 가장 짧은 식별이다."""
    name, _, digest = image.rpartition("@")
    if not name:
        return image.rsplit("/", 1)[-1]
    return f"{name.rsplit('/', 1)[-1]}@{digest[: len('sha256:') + 12]}"


def collect_applications(
    list_resources: ResourceLister,
) -> tuple[ApplicationFacts, ...]:
    facts: list[ApplicationFacts] = []
    for application in list_resources(APPLICATIONS_PATH):
        status = _block(application, "status")
        sync = _block(status, "sync")
        images = _block(status, "summary").get("images") or ()
        facts.append(
            ApplicationFacts(
                name=str(_metadata(application).get("name") or "unknown"),
                sync=str(sync.get("status") or "unknown"),
                health=str(_block(status, "health").get("status") or "unknown"),
                revision=str(sync["revision"]) if sync.get("revision") else None,
                images=tuple(
                    sorted(
                        short_image(str(image))
                        for image in images
                        if "eatbid-" in str(image)
                    )
                ),
            )
        )
    return tuple(sorted(facts, key=lambda item: item.name))
