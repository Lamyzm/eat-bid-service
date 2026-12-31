"""점검 세션을 내주는 서버 경로가 클러스터 밖으로 열리지 않는지 확인한다(ADR 0151)."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

import pytest
import yaml
from conftest import ManifestSet


@pytest.fixture(params=["prod_manifests", "dev_manifests"])
def rendered(request: pytest.FixtureRequest) -> ManifestSet:
    return request.getfixturevalue(request.param)


def _paths_to_server(manifests: ManifestSet) -> Iterator[str]:
    for ingress in manifests.of_kind("Ingress"):
        spec: dict[str, Any] = ingress["spec"]
        default = spec.get("defaultBackend", {}).get("service", {}).get("name")
        if default == "server":
            yield "(defaultBackend)"
        for rule in spec.get("rules", []):
            for path in rule["http"]["paths"]:
                if path["backend"]["service"]["name"] == "server":
                    yield path["path"]


def test_Ingress가_서버로_보내는_경로는_api_하나다(rendered: ManifestSet) -> None:
    # 서버의 `/internal` 경로는 이 규칙 하나로 밖에서 닿지 않는다. 경로를 더하면 점검 세션을 내주는 자리도 함께 열릴 수 있다.
    assert list(_paths_to_server(rendered)) == ["/api"]


def test_서버를_클러스터_밖으로_바로_여는_Service나_다른_라우터가_없다(
    rendered: ManifestSet,
) -> None:
    services = [
        document
        for document in rendered.of_kind("Service")
        if document["spec"].get("selector", {}).get("app") == "server"
    ]
    assert [document["metadata"]["name"] for document in services] == ["server"]
    assert services[0]["spec"].get("type", "ClusterIP") == "ClusterIP"
    assert not services[0]["spec"].get("externalIPs")
    for kind in ("IngressRoute", "IngressRouteTCP", "HTTPRoute"):
        assert not rendered.of_kind(kind), kind

    pod = rendered.named("Deployment", "server")["spec"]["template"]["spec"]
    assert not pod.get("hostNetwork")
    assert not [port for port in pod["containers"][0]["ports"] if "hostPort" in port]


def test_터널은_서버를_바로_가리키지_않는다(rendered: ManifestSet) -> None:
    for document in rendered.of_kind("ConfigMap"):
        for name, text in (document.get("data") or {}).items():
            if not name.endswith((".yaml", ".yml")):
                continue
            config = yaml.safe_load(text)
            if not isinstance(config, dict) or "tunnel" not in config:
                continue
            targets = [str(rule.get("service", "")) for rule in config["ingress"]]
            assert targets
            assert not [target for target in targets if "//server" in target]


def test_점검_토큰은_선택_Secret에서만_온다(rendered: ManifestSet) -> None:
    container = rendered.named("Deployment", "server")["spec"]["template"]["spec"][
        "containers"
    ][0]
    token = next(
        item for item in container["env"] if item["name"] == "EATBID_SPEED_PROBE_TOKEN"
    )

    # 토큰을 넣지 않은 환경도 서버는 그대로 떠야 한다. 토큰이 없으면 서버는 점검 세션을 내주지 않는다.
    assert token["valueFrom"]["secretKeyRef"] == {
        "name": "eatbid-database-api",
        "key": "EATBID_SPEED_PROBE_TOKEN",
        "optional": True,
    }
    assert "value" not in token
