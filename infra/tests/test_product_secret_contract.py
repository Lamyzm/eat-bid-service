from __future__ import annotations

import re
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from conftest import ManifestSet

# 사람이 손으로 넣는 Secret은 operator가 자기 자신을 인증하는 `eatbid-infisical-operator` 하나뿐이다(ADR 0083).
# 닭과 달걀이라 이것만은 Infisical에서 올 수 없고, 렌더된 manifest는 이 이름을 credentialsRef로만 가리킨다.
# 워크로드가 참조하는 Secret은 전부 InfisicalSecret이 만든다. 예외 목록을 다시 만들어 "아무도 만들지 않는
# Secret 참조"를 통과시키지 마라. `eatbid-share`는 2026-09-10(EAT-126), `ghcr-pull`·`cloudflared-creds`·
# `eatbid-auth`는 2026-12-08(#348)에 예외 목록에서 빠졌다.
INFISICAL_PROJECT_SLUG = "eatbid-az9z"
INFISICAL_ENV_SLUG = "prod"
OPERATOR_CREDENTIALS_SECRET = "eatbid-infisical-operator"

EXPECTED_SECRET_PATHS = {
    "eatbid-postgres-bootstrap": "/runtime/postgres",
    "eatbid-database-migrator": "/runtime/migrator",
    "eatbid-database-api": "/runtime/server",
    "eatbid-database-dataplane": "/runtime/dataplane",
    "eatbid-r2": "/runtime/dataplane/r2",
    # web 캐시 무효화 토큰. 부르는 쪽(dataplane)은 같은 값을 `/runtime/dataplane`에서 읽으므로
    # 이미 있는 `eatbid-database-dataplane`이 그 키를 함께 실어 온다(ADR 0036-7).
    "eatbid-cache-revalidate": "/runtime/web",
    # 감시가 위반을 사람에게 보내는 경로. 봇 토큰은 환경 사이에 공유하고 대상 방만 환경별로 다르다.
    # 유출돼도 그 방에 글을 쓰는 것 말고는 못 한다 — 클러스터나 DB에 닿지 않는다(ADR 0046 결정 6).
    "eatbid-alerting": "/runtime/alerting",
    # 관측 화면 셋의 자격(Grafana 관리자·eatbid_grafana 비밀번호·OpenObserve 루트). 클러스터 안 화면에만
    # 닿고 원본·업무 사실을 쓰지 못한다(EAT-174).
    "eatbid-observability": "/runtime/observability",
    # 아래 셋은 손으로 넣던 Secret을 operator가 넘겨받는다(#348). 경로에 다른 키가 늘어도 새어 들지 않게
    # 템플릿으로 키를 명시한다.
    "eatbid-auth": "/runtime/auth",
    "ghcr-pull": "/runtime/ghcr",
    "cloudflared-creds": "/runtime/cloudflared",
}

# 템플릿으로 키를 고르는 InfisicalSecret이 내는 키와, 그 키를 만들 때 Infisical에서 읽는 키. 소비자(server의
# secretKeyRef, kubelet의 image pull, cloudflared의 --credentials-file)가 보는 키 이름이 옛 수동 Secret과
# 같아야 operator가 넘겨받는 순간 아무것도 바뀌지 않는다.
TEMPLATED_SECRETS = {
    "eatbid-auth": {
        "BETTER_AUTH_SECRET": ("BETTER_AUTH_SECRET",),
        "GOOGLE_CLIENT_ID": ("GOOGLE_CLIENT_ID",),
        "GOOGLE_CLIENT_SECRET": ("GOOGLE_CLIENT_SECRET",),
    },
    "ghcr-pull": {".dockerconfigjson": ("GHCR_USERNAME", "GHCR_TOKEN")},
    "cloudflared-creds": {"credentials.json": ("CLOUDFLARED_CREDENTIALS_JSON",)},
}
SECRET_TYPES = {"ghcr-pull": "kubernetes.io/dockerconfigjson"}


def _referenced_secret_names(value: Any) -> Iterator[str]:
    if isinstance(value, dict):
        reference = value.get("secretKeyRef")
        if isinstance(reference, dict) and reference.get("name"):
            yield str(reference["name"])
        if value.get("secretName"):
            yield str(value["secretName"])
        for pull_secret in value.get("imagePullSecrets") or []:
            if isinstance(pull_secret, dict) and pull_secret.get("name"):
                yield str(pull_secret["name"])
        for child in value.values():
            yield from _referenced_secret_names(child)
    elif isinstance(value, list):
        for child in value:
            yield from _referenced_secret_names(child)


def _infisical_secrets(manifests: ManifestSet) -> tuple[dict[str, Any], ...]:
    return manifests.of_kind("InfisicalSecret")


def test_product_render가_선언한_InfisicalSecret을_그대로_갖는다(
    manifests: ManifestSet,
) -> None:
    declared = {
        str(document["metadata"]["name"]): document
        for document in _infisical_secrets(manifests)
    }

    assert set(declared) == set(EXPECTED_SECRET_PATHS)

    for name, document in declared.items():
        scope = document["spec"]["authentication"]["universalAuth"]["secretsScope"]
        credentials = document["spec"]["authentication"]["universalAuth"][
            "credentialsRef"
        ]
        managed = document["spec"]["managedSecretReference"]

        assert document["metadata"]["namespace"] == "eatbid", name
        assert scope["projectSlug"] == INFISICAL_PROJECT_SLUG, name
        assert scope["envSlug"] == INFISICAL_ENV_SLUG, name
        assert scope["secretsPath"] == EXPECTED_SECRET_PATHS[name], name
        assert credentials["secretName"] == OPERATOR_CREDENTIALS_SECRET, name
        assert credentials["secretNamespace"] == "eatbid", name
        assert managed["secretName"] == name, name
        assert managed["secretNamespace"] == "eatbid", name
        # Orphan이어야 InfisicalSecret을 지우거나 이름을 바꿔도 실행 중 워크로드의 Secret이
        # 함께 사라지지 않는다. 배포 실수가 곧바로 장애가 되는 것을 막는 경계다.
        assert managed["creationPolicy"] == "Orphan", name


def test_render가_참조하는_Secret은_전부_생성_주체가_있다(
    manifests: ManifestSet,
) -> None:
    managed = {
        str(document["spec"]["managedSecretReference"]["secretName"])
        for document in _infisical_secrets(manifests)
    }
    referenced = {
        name
        for document in manifests.documents
        if document.get("kind") != "InfisicalSecret"
        for name in _referenced_secret_names(document)
    }

    assert referenced
    assert not referenced - managed


def test_render에_평문_Secret_값이_들어있지_않다(manifests: ManifestSet) -> None:
    for document in manifests.of_kind("Secret"):
        assert not document.get("data"), document["metadata"]["name"]
        assert not document.get("stringData"), document["metadata"]["name"]


def test_템플릿_Secret은_키를_명시하고_Infisical_키가_비면_실패한다(
    manifests: ManifestSet,
) -> None:
    declared = {
        str(document["metadata"]["name"]): document["spec"]["managedSecretReference"]
        for document in _infisical_secrets(manifests)
    }

    for name, expected_keys in TEMPLATED_SECRETS.items():
        managed = declared[name]
        template = managed["template"]

        assert template["includeAllSecrets"] is False, name
        assert set(template["data"]) == set(expected_keys), name
        assert managed.get("secretType", "Opaque") == SECRET_TYPES.get(name, "Opaque"), name
        for key, source_keys in expected_keys.items():
            body = template["data"][key]
            # 키가 비었을 때 템플릿이 실패해야 operator가 운영 Secret을 빈 값으로 덮지 않는다. Helm의
            # `required`는 Sprig에 없어 operator에서 파싱 오류가 나므로 `fail`만 허용한다.
            assert "required" not in body, (name, key)
            assert "fail" in body, (name, key)
            for source in source_keys:
                assert f"empty .{source}.Value" in body, (name, key, source)


def test_부트스트랩은_operator_열쇠_말고는_Secret을_만들지_않는다() -> None:
    script = (
        Path(__file__).resolve().parents[1] / "vm" / "Bootstrap-EatbidCluster.ps1"
    ).read_text(encoding="utf-8")
    # 스크립트가 클러스터에 넣는 Secret은 `kind = 'Secret'` manifest 하나뿐이어야 한다. 옛 복사 함수와
    # `kubectl create secret`(값이 프로세스 인자로 남는다)으로 되돌아가지 않는다.
    created = re.findall(r"kind = 'Secret'.*?name = '([^']+)'", script, re.S)

    assert created == [OPERATOR_CREDENTIALS_SECRET]
    assert "create secret" not in script
    assert "Copy-Secret" not in script
