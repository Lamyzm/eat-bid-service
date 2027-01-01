"""점검 세션을 내주는 서버 경로가 클러스터 밖으로 열리지 않고, 화면 속도를 재는 예약의 설정이 스크립트와 감시에서 어긋나지 않는지 확인한다(ADR 0151)."""

from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
import yaml
from conftest import ManifestSet
from eatbid.monitoring.screen_speed import screen_speed_key

SCRIPTS = Path(__file__).parents[1] / "base/workflows/speed-probe"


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


def _measure(manifests: ManifestSet) -> dict[str, Any]:
    cron: dict[str, Any] = manifests.named("CronWorkflow", "eatbid-speed-probe")
    [template] = cron["spec"]["workflowSpec"]["templates"]
    return template


def test_재는_예약은_멈춘_채_들어오고_겹쳐_돌지_않으며_시한이_있다(rendered: ManifestSet) -> None:
    # 켜는 일은 운영에 점검 계정과 토큰을 넣은 뒤의 커밋 하나다. 그 커밋이 이 단언도 함께 바꾼다.
    spec: dict[str, Any] = rendered.named("CronWorkflow", "eatbid-speed-probe")["spec"]
    assert spec["suspend"] is True
    assert spec["concurrencyPolicy"] == "Forbid"
    assert spec["workflowSpec"]["activeDeadlineSeconds"] == 1200


def test_재는_파드는_자원_상한이_있고_자리가_모자라면_고객용_파드보다_먼저_나간다(
    rendered: ManifestSet,
) -> None:
    spec: dict[str, Any] = rendered.named("CronWorkflow", "eatbid-speed-probe")["spec"]
    priority: dict[str, Any] = rendered.named("PriorityClass", spec["workflowSpec"]["podPriorityClassName"])
    # 고객용 파드는 우선순위를 적지 않아 0이다. 이 등급이 기본값이 되면 고객용 파드도 같이 낮아진다.
    assert priority["value"] < 0
    assert "globalDefault" not in priority
    assert priority["preemptionPolicy"] == "Never"
    assert not [
        document["metadata"]["name"]
        for document in rendered.of_kind("Deployment")
        if "priorityClassName" in document["spec"]["template"]["spec"]
    ]
    assert _measure(rendered)["container"]["resources"] == {
        "requests": {"cpu": "10m", "memory": "16Mi"},
        "limits": {"cpu": "2", "memory": "1Gi"},
    }


def test_설치_스크립트를_돌리지_않고_커밋한_lock으로만_받는다(rendered: ManifestSet) -> None:
    [script] = _measure(rendered)["container"]["args"]
    installs = [line for line in script.splitlines() if "npm" in line]
    assert len(installs) == 1
    assert installs[0].startswith("npm ci ")
    assert "--ignore-scripts" in installs[0]


def test_브라우저_이미지는_digest로_고정되고_스크립트의_Playwright와_버전이_같다(
    rendered: ManifestSet,
) -> None:
    # 버전이 다르면 playwright-core가 이미지에 없는 브라우저를 찾다 모든 회차가 실패한다.
    lock = json.loads((SCRIPTS / "package-lock.json").read_text(encoding="utf-8"))
    version = lock["packages"]["node_modules/playwright-core"]["version"]
    image, _, digest = _measure(rendered)["container"]["image"].partition("@")
    assert image == f"mcr.microsoft.com/playwright:v{version}-noble"
    assert digest.startswith("sha256:")


def test_재는_파드가_받는_비밀은_점검_토큰_하나다(rendered: ManifestSet) -> None:
    container = _measure(rendered)["container"]
    assert "envFrom" not in container
    assert [
        (item["name"], item["valueFrom"]["secretKeyRef"])
        for item in container["env"]
        if "valueFrom" in item
    ] == [
        (
            "EATBID_SPEED_PROBE_TOKEN",
            # 키가 없을 때 파드가 시작하지 못하고 시한까지 멈추면 실패로 알린다. 시작해야 스크립트가 건너뛰었다고 적고 끝낸다.
            {
                "name": "eatbid-database-dataplane",
                "key": "EATBID_SPEED_PROBE_TOKEN",
                "optional": True,
            },
        )
    ]


def test_결과_파일은_감시가_읽는_자리에_쓰고_없어도_시작한다(rendered: ManifestSet) -> None:
    template = _measure(rendered)
    [read], [written] = (template[side]["artifacts"] for side in ("inputs", "outputs"))
    for artifact in (read, written):
        assert artifact["s3"] == {"key": screen_speed_key("prod")}
        # 원본과 백업과 Workflow 로그의 자리에 쓰면 지워지거나 원본으로 읽힌다.
        assert not artifact["s3"]["key"].startswith(("raw/", "backup/", "workflow-logs/"))
        # 압축해 두면 감시가 JSON으로 읽지 못한다.
        assert artifact["archive"] == {"none": {}}
        assert artifact["optional"] is True


def test_스크립트_ConfigMap은_내용의_해시로_이어지고_시험을_싣지_않는다(rendered: ManifestSet) -> None:
    [volume] = _measure(rendered)["volumes"]
    name = volume["configMap"]["name"]
    assert name.startswith("eatbid-speed-probe-")
    scripts: dict[str, Any] = rendered.named("ConfigMap", name)["data"]  # type: ignore[assignment]
    assert set(scripts) == {
        path.name
        for path in SCRIPTS.iterdir()
        if path.is_file() and not path.name.endswith((".test.mjs", ".example.json"))
    }


def test_화면은_로그인_쿠키를_내는_공개_주소로_연다(prod_manifests: ManifestSet) -> None:
    server = prod_manifests.named("Deployment", "server")["spec"]["template"]["spec"]["containers"][0]
    auth_url = next(item["value"] for item in server["env"] if item["name"] == "BETTER_AUTH_URL")
    origins = {item["name"]: item.get("value") for item in _measure(prod_manifests)["container"]["env"]}
    assert origins["SPEED_PROBE_WEB_ORIGIN"] == auth_url
    assert origins["SPEED_PROBE_SERVER_ORIGIN"] == "http://server"
