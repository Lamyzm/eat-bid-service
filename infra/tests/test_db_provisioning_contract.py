from __future__ import annotations

from collections.abc import Mapping
from pathlib import Path

from conftest import ManifestSet

ROOT = Path(__file__).parents[2]
PROVISIONING_SQL = ROOT / "infra" / "base" / "db-provisioning.sql"

JOB_NAME = "eatbid-db-provisioning"
CONFIG_MAP_PREFIX = "eatbid-db-provisioning-"
SQL_FILE_NAME = "db-provisioning.sql"

# readiness 계약(apps/server/src/platform/database/database-readiness.ts)이 참으로 만들려면
# SQL이 반드시 담아야 하는 문장들이다. 문구가 아니라 "이 권한 결정이 파일에 남아 있는가"를 본다.
REQUIRED_SQL_FRAGMENTS = (
    "eatbid_migrator",
    "eatbid_api",
    "eatbid_dataplane",
    "raise exception",
    "alter default privileges for role",
    "revoke temporary",
    "revoke all on all tables in schema ingest from eatbid_api",
    "grant select on table drizzle.__drizzle_migrations to eatbid_api",
    # 서버는 수집 관제가 읽는 네 표와 build 뒤 수집을 찾는 발행 원장 두 표만 SELECT로 읽는다. 표 전체를 먼저 회수하고
    # default privilege는 주지 않는다(ADR 0092 결정 6, #591, ADR 0140). 수집 모드 표는 그 표가 생긴 DB에서만 준다.
    "revoke all on all tables in schema monitoring from eatbid_api",
    "grant select on ingest.run, monitoring.violation, monitoring.round to eatbid_api",
    "grant select (publication_id, run_id, status, activated_at, projection_progressed_at) on ingest.publication to eatbid_api",
    "grant select (publication_id, normalized_record_id) on ingest.publication_record to eatbid_api",
    "if to_regclass('ingest.collection_source') is not null then",
    "grant select on ingest.collection_source to eatbid_api",
    "revoke all on all sequences in schema core, mart, app, ingest, monitoring, drizzle, public ",
    # mart 빌드는 dataplane이 실행하므로 mart DML이 필요하고, 런타임 DDL은 계속 금지다(ADR 0034).
    "grant select, insert, update, delete on all tables in schema ingest, core, mart ",
    "revoke create on schema ingest, core, mart, drizzle from eatbid_dataplane",
    # Grafana는 회차 지표와 파생 표만 읽는다. 원본·업무 사실·사용자 상태에는 닿지 않는다(EAT-174).
    "eatbid_grafana",
    "grant select on all tables in schema monitoring, mart to eatbid_grafana",
    "revoke all on schema ingest, core, app, drizzle from eatbid_grafana",
    # 크롤러 진척 대시보드는 ingest의 자리 여섯만 읽는다(보류 결정·제외 원장은 표가 있을 때만). 전체 ingest도,
    # default privilege도 아니다(EAT-245).
    "grant select on ingest.backfill_coverage, ingest.run, ingest.publication, ingest.normalization_attempt to eatbid_grafana",
    # 발행에서 뺀 레코드의 원장도 같은 대시보드가 읽는다. 알려진 구멍은 보여야만 허용된다(ADR 0061, EAT-294).
    "grant select on ingest.publication_exclusion to eatbid_grafana",
    # 조사용 읽기 역할은 없어도 배포를 막지 않고, 정규화 본문은 읽지 못한다(ADR 0154). 읽는 열 전부는 서버 통합 시험이 확인한다.
    "if exists (select 1 from pg_roles where rolname = 'eatbid_ops_read') then",
    "revoke all on ingest.normalized_record from eatbid_ops_read",
)


def _mapping(value: object) -> Mapping[str, object]:
    assert isinstance(value, Mapping)
    return value


def _sequence(value: object) -> list[object]:
    assert isinstance(value, list)
    return value


def _job(manifests: ManifestSet) -> Mapping[str, object]:
    return manifests.named("Job", JOB_NAME)


def _container(job: Mapping[str, object]) -> Mapping[str, object]:
    pod = _mapping(_mapping(_mapping(job["spec"])["template"])["spec"])
    containers = _sequence(pod["containers"])
    assert len(containers) == 1
    return _mapping(containers[0])


def _env(container: Mapping[str, object], name: str) -> Mapping[str, object]:
    matches = [
        _mapping(item)
        for item in _sequence(container.get("env", []))
        if isinstance(item, Mapping) and item.get("name") == name
    ]
    assert len(matches) == 1, (name, len(matches))
    return matches[0]


def _provisioning_config_map(manifests: ManifestSet) -> Mapping[str, object]:
    matches = tuple(
        document
        for document in manifests.of_kind("ConfigMap")
        if str(_mapping(document["metadata"])["name"]).startswith(CONFIG_MAP_PREFIX)
    )
    assert len(matches) == 1, [d["metadata"] for d in manifests.of_kind("ConfigMap")]
    return _mapping(matches[0])


def test_provisioning_Job은_migration_뒤_앱_앞_sync_wave에서_한_번_돈다(
    manifests: ManifestSet,
) -> None:
    job = _job(manifests)
    annotations = _mapping(_mapping(job["metadata"])["annotations"])

    assert annotations["argocd.argoproj.io/hook"] == "Sync"
    # 순서는 wave 0(postgres·Secret·ConfigMap) → 1(migration) → 2(provisioning) → 3(server·web)이다.
    # migration이 만든 표에 권한을 주고, 그 권한이 선 뒤에야 server가 readiness를 통과할 수 있다.
    assert annotations["argocd.argoproj.io/sync-wave"] == "2"
    assert (
        annotations["argocd.argoproj.io/hook-delete-policy"]
        == "BeforeHookCreation,HookSucceeded"
    )

    migration_annotations = _mapping(
        _mapping(manifests.named("Job", "eatbid-migration")["metadata"])["annotations"]
    )
    assert int(str(migration_annotations["argocd.argoproj.io/sync-wave"])) < int(
        str(annotations["argocd.argoproj.io/sync-wave"])
    )
    for name in ("server", "web"):
        app_annotations = _mapping(
            _mapping(manifests.named("Deployment", name)["metadata"]).get(
                "annotations", {}
            )
        )
        assert int(str(app_annotations["argocd.argoproj.io/sync-wave"])) > int(
            str(annotations["argocd.argoproj.io/sync-wave"])
        ), name

    spec = _mapping(job["spec"])
    assert spec["backoffLimit"] == 1
    assert isinstance(spec["activeDeadlineSeconds"], int)
    assert _mapping(_mapping(spec["template"])["spec"])["restartPolicy"] == "Never"


def test_provisioning_Job은_superuser_Secret만_읽고_평문_자격증명이_없다(
    manifests: ManifestSet,
) -> None:
    container = _container(_job(manifests))

    for key in ("PGUSER", "PGPASSWORD", "PGDATABASE"):
        reference = _mapping(_mapping(_env(container, key)["valueFrom"])["secretKeyRef"])
        # database 소유자만 TEMP 회수와 ALTER DEFAULT PRIVILEGES FOR ROLE을 실행할 수 있다.
        assert reference["name"] == "eatbid-postgres-bootstrap", key
        assert "value" not in _env(container, key), key
    assert _mapping(
        _mapping(_env(container, "PGUSER")["valueFrom"])["secretKeyRef"]
    )["key"] == "POSTGRES_USER"
    assert _mapping(
        _mapping(_env(container, "PGPASSWORD")["valueFrom"])["secretKeyRef"]
    )["key"] == "POSTGRES_PASSWORD"
    assert _mapping(
        _mapping(_env(container, "PGDATABASE")["valueFrom"])["secretKeyRef"]
    )["key"] == "POSTGRES_DB"
    assert _env(container, "PGHOST")["value"] == "postgres"

    rendered = str(_job(manifests))
    for other in (
        "eatbid-database-api",
        "eatbid-database-migrator",
        "eatbid-database-dataplane",
    ):
        assert other not in rendered


def test_provisioning_SQL은_저장소_파일_하나에서만_온다(
    manifests: ManifestSet,
) -> None:
    config_map = _provisioning_config_map(manifests)
    data = _mapping(config_map["data"])
    assert set(data) == {SQL_FILE_NAME}
    # ConfigMap을 손으로 쓰면 저장소 SQL과 클러스터 SQL이 갈라진다. render가 파일과 byte로 같아야
    # 통합 테스트가 검증한 그 권한 집합이 그대로 배포된다.
    assert data[SQL_FILE_NAME] == PROVISIONING_SQL.read_text(encoding="utf-8")

    container = _container(_job(manifests))
    mounts = _sequence(container["volumeMounts"])
    assert len(mounts) == 1
    mount = _mapping(mounts[0])
    volumes = _sequence(
        _mapping(_mapping(_mapping(_job(manifests)["spec"])["template"])["spec"])[
            "volumes"
        ]
    )
    assert len(volumes) == 1
    volume = _mapping(volumes[0])
    assert volume["name"] == mount["name"]
    assert _mapping(volume["configMap"])["name"] == config_map["metadata"]["name"]

    command = [str(item) for item in _sequence(container["command"])]
    assert "ON_ERROR_STOP=1" in command
    assert f"{mount['mountPath']}/{SQL_FILE_NAME}" in command


def test_provisioning_SQL은_역할을_만들지_않고_없으면_실패한다() -> None:
    text = PROVISIONING_SQL.read_text(encoding="utf-8").lower()

    # 역할 생성은 비밀번호를 요구하므로 저장소 파일의 책임이 아니다. 조용히 통과하는 대신 멈춘다.
    assert "create role" not in text
    assert "alter role" not in text
    assert "password" not in text
    for fragment in REQUIRED_SQL_FRAGMENTS:
        assert fragment in text, fragment


def test_migration_Job_시한은_잠금_재시도_마감과_마지막_적용을_품는다(
    manifests: ManifestSet,
) -> None:
    # ADR 0091: migration은 잠금을 못 얻으면 되감고 다시 시도하며 55분까지 기다린다. Job 시한이 그보다 짧으면
    # 재시도가 백업(:05부터 약 31분)을 넘기기 전에 Kubernetes가 파드를 죽여 옛 "시간대 고르기"로 돌아간다.
    source = (ROOT / "packages" / "db" / "src" / "lock-retry.ts").read_text(encoding="utf-8")
    assert "deadline: minutes(55)" in source
    migration_source = (ROOT / "packages" / "db" / "src" / "migrate.ts").read_text(encoding="utf-8")
    assert "migrationStatementTimeout = minutes(5)" in migration_source

    spec = _mapping(manifests.named("Job", "eatbid-migration")["spec"])
    deadline_seconds = spec["activeDeadlineSeconds"]
    assert isinstance(deadline_seconds, int)
    assert deadline_seconds >= 55 * 60 + 5 * 60
    # 다음 시각의 백업·mart와 다시 겹치기 전에 끝나도록 한 시간 남짓으로 묶는다.
    assert deadline_seconds <= 70 * 60
