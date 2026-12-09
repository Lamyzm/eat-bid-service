"""CloudNativePG 전환 component가 옛 postgres의 운영 계약을 그대로 옮기는지 렌더된 매니페스트로 확인한다(ADR 0085, #374).

전환 리허설(tools/ops/cnpg-rehearsal, 2026-12-09)에서 실제로 깨졌던 것들을 고정한다. 하나라도 어긋나면 전환 밤에
사이트가 서지 않거나(readiness), 백업 경로에 R2 계정이 새거나, import 도중 원본이 꺼진다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from pathlib import Path

import pytest
import yaml
from conftest import ManifestSet, _render

MONOREPO_ROOT = Path(__file__).parents[2]
FIXTURES = Path(__file__).parent / "fixtures"
# operator가 스스로 소유하는 설정이다. 옛 Deployment의 -c 인자 중 이것들은 Cluster parameter로 옮기지 않는다.
OPERATOR_OWNED = {"shared_preload_libraries", "log_line_prefix"}
APP_ROLES = ("eatbid_migrator", "eatbid_api", "eatbid_dataplane", "eatbid_grafana")


def _mapping(value: object) -> Mapping[str, object]:
    assert isinstance(value, Mapping)
    return value


def _sequence(value: object) -> Sequence[object]:
    assert isinstance(value, Sequence) and not isinstance(value, str)
    return value


@pytest.fixture(scope="module")
def stage1() -> ManifestSet:
    return _render(FIXTURES / "cnpg-stage1")


@pytest.fixture(scope="module")
def stage2() -> ManifestSet:
    return _render(FIXTURES / "cnpg-stage2")


def _legacy_args(manifests: ManifestSet) -> dict[str, str]:
    pod = _mapping(
        _mapping(
            _mapping(manifests.named("Deployment", "postgres")["spec"])["template"]
        )["spec"]
    )
    (container,) = (
        _mapping(c)
        for c in _sequence(pod["containers"])
        if _mapping(c)["name"] == "postgres"
    )
    args = [str(a) for a in _sequence(container.get("args", []))]
    pairs = [args[i + 1] for i, a in enumerate(args) if a == "-c"]
    return dict(pair.split("=", 1) for pair in pairs)


def _cluster_spec(manifests: ManifestSet) -> Mapping[str, object]:
    return _mapping(manifests.named("Cluster", "eatbid-pg")["spec"])


def test_운영_overlay는_전환_커밋_전에는_CNPG를_담지_않는다(
    prod_manifests: ManifestSet,
) -> None:
    """왜: Cluster가 운영에 처음 적용되는 순간 import가 시작된다. 병합·릴리스만으로 전환이 일어나면 안 된다."""
    assert prod_manifests.of_kind("Cluster") == ()
    selector = _mapping(
        _mapping(prod_manifests.named("Service", "postgres")["spec"])["selector"]
    )
    assert selector == {"app": "postgres"}


def test_1단계는_접속_이름과_옛_DB를_건드리지_않는다(stage1: ManifestSet) -> None:
    """왜: import는 옛 DB를 원본으로 읽는다. 1단계에서 옛 DB가 꺼지거나 접속 이름이 넘어가면 import가 빈 원본을 본다."""
    service = _mapping(stage1.named("Service", "postgres")["spec"])
    assert _mapping(service["selector"]) == {"app": "postgres"}
    assert _mapping(stage1.named("Deployment", "postgres")["spec"])["replicas"] == 1
    legacy = _mapping(stage1.named("Service", "postgres-legacy")["spec"])
    assert _mapping(legacy["selector"]) == {"app": "postgres"}
    source = _mapping(_sequence(_cluster_spec(stage1)["externalClusters"])[0])
    assert _mapping(source["connectionParameters"])["host"] == "postgres-legacy"


def test_2단계는_접속_이름만_CNPG_primary로_넘기고_옛_DB를_남긴다(
    stage2: ManifestSet,
) -> None:
    """왜: 앱 설정과 Infisical의 DATABASE_URL을 바꾸지 않는 것이 결정 8이다. 옛 Deployment·PVC는 되돌리기 몫이다."""
    service = _mapping(stage2.named("Service", "postgres")["spec"])
    assert _mapping(service["selector"]) == {
        "cnpg.io/cluster": "eatbid-pg",
        "cnpg.io/instanceRole": "primary",
    }
    assert _mapping(stage2.named("Deployment", "postgres")["spec"])["replicas"] == 0
    assert stage2.named("PersistentVolumeClaim", "pgdata")


def test_CNPG_설정은_옛_postgres의_값을_그대로_옮긴다(
    prod_manifests: ManifestSet, stage1: ManifestSet
) -> None:
    """왜: 이전에서 값을 바꾸지 않는다(결정 5). 옛 Deployment에 인자를 더하면(예: #356) Cluster에도 더해야 한다."""
    parameters = _mapping(_mapping(_cluster_spec(stage1)["postgresql"])["parameters"])
    for key, value in _legacy_args(prod_manifests).items():
        if key in OPERATOR_OWNED:
            continue
        assert str(parameters.get(key)) == value, key


def test_CNPG는_memory_limit_없이_requests와_shm_1Gi를_둔다(
    stage1: ManifestSet,
) -> None:
    """왜: 한도에 닿으면 OOM killer가 진실의 주인을 죽인다. /dev/shm 64MB는 병렬 VACUUM을 죽였다(EAT-304)."""
    spec = _cluster_spec(stage1)
    resources = _mapping(spec["resources"])
    assert "limits" not in resources
    assert _mapping(resources["requests"]) == {"cpu": "500m", "memory": "3Gi"}
    assert _mapping(spec["ephemeralVolumesSizeLimit"])["shm"] == "1Gi"


def test_새_DB는_옛_정렬_순서를_지키는_C_UTF_8로_만든다(stage1: ManifestSet) -> None:
    """왜: 옛 DB는 musl의 en_US.utf8이라 실제 정렬이 바이트 순서였다. glibc en_US.UTF-8이면 ORDER BY가 바뀐다."""
    initdb = _mapping(_mapping(_cluster_spec(stage1)["bootstrap"])["initdb"])
    assert initdb["localeCollate"] == "C.UTF-8"
    assert initdb["localeCType"] == "C.UTF-8"
    assert initdb["database"] == "eatbid"
    assert initdb["owner"] == "eatbid"


def test_앱_역할은_NOINHERIT이고_비밀번호를_operator가_바꾸지_않는다(
    stage1: ManifestSet,
) -> None:
    """왜: import가 NOINHERIT을 INHERIT로 바꿨다(리허설). eatbid_api의 NOINHERIT는 server readiness 계약이다.
    passwordSecret을 두면 operator가 비밀번호를 덮어 Infisical의 DATABASE_URL과 갈라진다."""
    roles = {
        str(_mapping(role)["name"]): _mapping(role)
        for role in _sequence(_mapping(_cluster_spec(stage1)["managed"])["roles"])
    }
    for name in APP_ROLES:
        assert roles[name]["inherit"] is False, name
        assert roles[name]["superuser"] is False, name
        assert "passwordSecret" not in roles[name], name
    assert "passwordSecret" not in roles["eatbid"]
    assert set(_sequence(roles["eatbid"]["inRoles"])) == {
        "eatbid_migrator",
        "pg_read_all_stats",
    }
    assert "eatbid_migrator" not in _sequence(roles["eatbid_api"].get("inRoles", []))


def test_pg_stat_statements_뷰는_PUBLIC에서_거둔다(stage1: ManifestSet) -> None:
    """왜: operator가 만든 뷰가 PUBLIC에 열려 있으면 server readiness가 거부해 사이트가 서지 않는다(리허설 503)."""
    statements = [
        str(s)
        for s in _sequence(
            _mapping(_mapping(_cluster_spec(stage1)["bootstrap"])["initdb"])[
                "postInitApplicationSQL"
            ]
        )
    ]
    assert any(
        s.startswith("REVOKE ALL ON public.pg_stat_statements")
        and s.endswith("FROM PUBLIC")
        for s in statements
    )


def test_백업_경로는_R2_계정을_저장소에_적지_않는다(stage1: ManifestSet) -> None:
    """왜: 저장소는 공개다. endpoint는 Secret eatbid-r2에서 sidecar env로만 들어간다(리허설에서 동작 확인)."""
    store = _mapping(stage1.named("ObjectStore", "eatbid-r2")["spec"])
    configuration = _mapping(store["configuration"])
    assert "endpointURL" not in configuration
    assert (
        str(configuration["destinationPath"]) == "s3://eatbid-lake/backup/postgres-cnpg"
    )
    assert store["retentionPolicy"] == "30d"
    env = {
        str(_mapping(e)["name"]): _mapping(e)
        for e in _sequence(_mapping(store["instanceSidecarConfiguration"])["env"])
    }
    ref = _mapping(_mapping(env["AWS_ENDPOINT_URL_S3"]["valueFrom"])["secretKeyRef"])
    assert (ref["name"], ref["key"]) == ("eatbid-r2", "R2_ENDPOINT_URL")
    rendered = yaml.safe_dump(store)
    assert "r2.cloudflarestorage.com" not in rendered


def test_WAL_보관은_plugin으로_하고_주_1회_base_backup을_둔다(
    stage1: ManifestSet,
) -> None:
    """왜: 내장 barmanObjectStore는 1.32에서 빠진다(결정 1). base backup이 없으면 WAL만으로는 복구할 수 없다."""
    spec = _cluster_spec(stage1)
    assert "backup" not in spec
    (plugin,) = (_mapping(p) for p in _sequence(spec["plugins"]))
    assert plugin["name"] == "barman-cloud.cloudnative-pg.io"
    assert plugin["isWALArchiver"] is True
    scheduled = _mapping(stage1.named("ScheduledBackup", "eatbid-pg-weekly")["spec"])
    assert scheduled["method"] == "plugin"
    assert scheduled["immediate"] is True


def test_platform_Application은_plugin과_operator를_같은_namespace에_둔다() -> None:
    """왜: operator가 plugin을 같은 namespace의 Service로 찾는다. cert-manager가 둘 사이 인증서를 발급한다."""
    platform = MONOREPO_ROOT / "infra" / "platform"
    apps = {
        name: yaml.safe_load(
            (platform / f"{name}.application.yaml").read_text(encoding="utf-8")
        )
        for name in ("cert-manager", "cloudnative-pg", "plugin-barman-cloud")
    }
    assert apps["cloudnative-pg"]["spec"]["destination"]["namespace"] == "cnpg-system"
    assert (
        apps["plugin-barman-cloud"]["spec"]["destination"]["namespace"] == "cnpg-system"
    )
    for app in apps.values():
        assert "ServerSideApply=true" in app["spec"]["syncPolicy"]["syncOptions"]
        assert "automated" not in app["spec"]["syncPolicy"]
