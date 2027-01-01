"""모듈 책임: 운영 조사용 보기 전용 접속(ADR 0154)이 읽기와 DB port-forward 말고는 아무 권한도 갖지 않음을 렌더된 매니페스트에서 확인한다."""

from __future__ import annotations

from collections.abc import Iterator, Mapping
from typing import Any

from conftest import MONOREPO_ROOT, ManifestSet

SUBJECT = {"kind": "ServiceAccount", "name": "eatbid-ops-read", "namespace": "eatbid"}
READ_VERBS = {"get", "list", "watch"}


def _granted_rules(manifests: ManifestSet) -> Iterator[tuple[str, Mapping[str, Any]]]:
    """이 계정에 묶인 Role·ClusterRole의 규칙 전부. 감시 역할을 다시 쓰므로 묶음에서 거꾸로 찾는다."""
    for kind in ("RoleBinding", "ClusterRoleBinding"):
        for binding in manifests.of_kind(kind):
            if SUBJECT not in (binding.get("subjects") or []):
                continue
            reference: Any = binding["roleRef"]
            namespace = binding["metadata"].get("namespace")  # type: ignore[attr-defined]
            (role,) = (
                item
                for item in manifests.of_kind(reference["kind"])
                if item["metadata"]["name"] == reference["name"]  # type: ignore[index]
                and item["metadata"].get("namespace") in (None, namespace)  # type: ignore[attr-defined]
            )
            for rule in role["rules"]:  # type: ignore[attr-defined]
                yield f"{namespace or '*'}/{reference['name']}", rule


def test_보기_전용_계정은_읽기와_DB_port_forward만_한다(manifests: ManifestSet) -> None:
    rules = list(_granted_rules(manifests))
    assert {where.split("/")[0] for where, _ in rules} == {"*", "argocd", "eatbid"}

    for where, rule in rules:
        resources, verbs = set(rule["resources"]), set(rule["verbs"])
        named = f"{where} {sorted(resources)}"
        # exec·attach는 get만 있어도 명령을 실행할 수 있으므로 동사와 관계없이 이름이 없어야 한다.
        assert not resources & {"*", "secrets", "configmaps", "pods/exec", "pods/attach", "nodes/proxy", "serviceaccounts/token"}, named
        assert "*" not in verbs | set(rule["apiGroups"]), named
        assert "nonResourceURLs" not in rule, named
        if resources == {"pods/portforward"}:
            assert (where, verbs) == ("eatbid/eatbid-ops-read", {"create"})
        else:
            assert verbs <= READ_VERBS, named
        if "services/proxy" in resources:
            assert verbs == {"get"}, named
            assert rule["resourceNames"], named


def test_보기_전용_계정은_파드에_붙지_않고_다른_계정과_묶음을_나눠_쓰지_않는다(manifests: ManifestSet) -> None:
    account = manifests.named("ServiceAccount", "eatbid-ops-read")
    assert account["automountServiceAccountToken"] is False
    for kind in ("RoleBinding", "ClusterRoleBinding"):
        for binding in manifests.of_kind(kind):
            subjects: Any = binding.get("subjects") or []
            if SUBJECT in subjects:
                assert subjects == [SUBJECT], binding["metadata"]
    for kind in ("Deployment", "Job", "CronWorkflow", "WorkflowTemplate"):
        for document in manifests.of_kind(kind):
            assert "'serviceAccountName': 'eatbid-ops-read'" not in str(document)


def test_연결_정책은_보기_전용_계정의_목적지를_묶고_어기면_거절한다(manifests: ManifestSet) -> None:
    policy: Any = manifests.named("ValidatingAdmissionPolicy", "eatbid-ops-read-connect")["spec"]
    binding: Any = manifests.named("ValidatingAdmissionPolicyBinding", "eatbid-ops-read-connect")["spec"]

    assert policy["failurePolicy"] == "Fail"
    (match,) = policy["matchConstraints"]["resourceRules"]
    assert match["operations"] == ["CONNECT"]
    assert set(match["resources"]) == {"pods/portforward", "services/proxy"}
    # 다른 계정의 연결은 이 정책이 보지 않는다.
    (condition,) = policy["matchConditions"]
    assert condition["expression"] == "request.userInfo.username == 'system:serviceaccount:eatbid:eatbid-ops-read'"
    assert binding["policyName"] == "eatbid-ops-read-connect"
    assert binding["validationActions"] == ["Deny"]
    assert "matchResources" not in binding


def test_ops_status가_부르는_주소는_역할과_정책이_모두_연다(manifests: ManifestSet) -> None:
    from eatbid.monitoring.status_cluster import METRICS_QUERY_URL, WORKLOADS

    policy: Any = manifests.named("ValidatingAdmissionPolicy", "eatbid-ops-read-connect")["spec"]
    allowed = "\n".join(item["expression"] for item in policy["validations"])
    proxied = {
        name
        for _, rule in _granted_rules(manifests)
        if "services/proxy" in rule["resources"]
        for name in rule["resourceNames"]
    }
    for url in [METRICS_QUERY_URL, *(url for _, url in WORKLOADS)]:
        host, _, path = url.removeprefix("http://").partition("/")
        service, _, port = host.partition(":")
        name, namespace, _ = service.split(".")
        target = f"{name}:{port or 80}"
        assert target in proxied
        assert f"'{namespace}/{target}/{path}'" in allowed


def test_postgres는_저장소의_접속_규칙을_쓰고_TCP_접속에는_비밀번호를_요구한다(manifests: ManifestSet) -> None:
    pod: Any = manifests.named("Deployment", "postgres")["spec"]
    container = pod["template"]["spec"]["containers"][0]
    (mount,) = (item for item in container["volumeMounts"] if item["name"] == "hba")
    (volume,) = (item for item in pod["template"]["spec"]["volumes"] if item["name"] == "hba")
    assert f"hba_file={mount['mountPath']}/pg_hba.conf" in container["args"]

    config: Any = manifests.named("ConfigMap", volume["configMap"]["name"])["data"]["pg_hba.conf"]
    assert config == (MONOREPO_ROOT / "infra" / "base" / "postgres-hba.conf").read_text(encoding="utf-8")
    rules = [line.split() for line in config.splitlines() if line and not line.startswith("#")]
    assert [rule[-1] for rule in rules if rule[0] != "local"] == ["scram-sha-256"]
