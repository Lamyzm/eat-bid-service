from __future__ import annotations

import datetime
import re
import subprocess
from pathlib import Path

import yaml

ROOT = Path(__file__).parents[2]
WORKFLOW = ROOT / ".github" / "workflows" / "build.yml"
PRODUCT_KUSTOMIZATION = ROOT / "infra" / "envs" / "prod" / "kustomization.yaml"

# publication은 tag push에서만 돌고, tag가 annotated면 github.sha는 commit이 아닐 수 있다.
# 그래서 모든 소비자는 preflight가 peel해 낸 commit 하나만 참조해야 한다.
RELEASE_COMMIT = "${{ needs.preflight.outputs.release_commit }}"
RELEASE_TAG_OBJECT = "${{ needs.preflight.outputs.release_tag_object }}"
RELEASE_TAG_PATTERN = r"^refs/tags/release/v[0-9]+\.[0-9]+\.[0-9]+$"
# needs가 preflight 하나뿐인 입구 job. 운영에 더 새 릴리스가 있으면 여기서 건너뛰고, 나머지 job은 needs로 따라 건너뛴다(#1226).
ENTRY_JOBS = ("test", "contract-portability")
SKIP_WHEN_SUPERSEDED = "needs.preflight.outputs.superseded != 'true'"
COSIGN_IDENTITY_REGEXP = (
    r"^https://github\.com/Lamyzm/eat-bid-service/"
    r"\.github/workflows/build\.yml@refs/tags/release/v[0-9]+\.[0-9]+\.[0-9]+$"
)


def _workflow_text() -> str:
    return WORKFLOW.read_text(encoding="utf-8")


def _workflow() -> dict[str, object]:
    parsed = yaml.safe_load(_workflow_text())
    assert isinstance(parsed, dict)
    return parsed


def _job(name: str) -> dict[str, object]:
    jobs = _workflow()["jobs"]
    assert isinstance(jobs, dict)
    job = jobs[name]
    assert isinstance(job, dict)
    return job


def _mapping(value: object) -> dict[str, object]:
    assert isinstance(value, dict)
    return value


def _steps(name: str) -> list[dict[str, object]]:
    steps = _job(name)["steps"]
    assert isinstance(steps, list)
    assert all(isinstance(step, dict) for step in steps)
    return steps


def _step_index(steps: list[dict[str, object]], step_id: str) -> int:
    return next(index for index, step in enumerate(steps) if step.get("id") == step_id)


def _uses_action(step: dict[str, object], action: str) -> bool:
    """step이 `action`을 쓰는지 본다. 판(ref)은 SHA 고정 검사가 따로 소유하므로 이름만 비교한다."""
    return str(step.get("uses", "")).split("@", 1)[0] == action


# 삭제 전용 legacy ledger 검사는 고정 기준 commit의 blob을 직접 읽는다. shallow clone에서는 그
# commit이 없어 `git rev-parse`가 죽는다.
LEDGER_READING_COMMANDS = ("pnpm architecture:check", "pnpm quality:check")


def test_ledger를_읽는_job은_전체_이력을_checkout한다() -> None:
    jobs = _mapping(_workflow()["jobs"])
    checked = []
    for name in jobs:
        steps = _steps(name)
        commands = " ".join(str(step.get("run", "")) for step in steps)
        if not any(command in commands for command in LEDGER_READING_COMMANDS):
            continue
        checked.append(name)
        checkout = next(
            step for step in steps if _uses_action(step, "actions/checkout")
        )
        assert _mapping(checkout["with"]) == {
            "ref": RELEASE_COMMIT,
            "fetch-depth": 0,
        }, name

    assert sorted(checked) == ["contract-portability", "test"]


def test_CI가_frozen_TypeScript와_Python_및_empty_database_gate를_실행한다() -> None:
    workflow = _workflow_text()
    root_package = yaml.safe_load((ROOT / "package.json").read_text(encoding="utf-8"))

    assert "postgres:16-alpine" in workflow
    assert "oven-sh/setup-bun@" in workflow
    assert 'bun-version: "1.2.22"' in workflow
    assert (
        "astral-sh/setup-uv@36300bab3f61b84e19f32b6bd26b7897f3c7e951 # v10.4.2"
        in workflow
    )
    assert 'version: "0.13.17"' in workflow
    assert "pnpm install --frozen-lockfile" in workflow
    assert "pnpm test" in workflow
    assert "pnpm build" in workflow
    assert "uv sync --frozen" in workflow
    assert "uv run pytest -q" in workflow
    assert "uv run ruff check src tests" in workflow
    assert "uv run pyright src" in workflow
    assert workflow.count("pnpm db:migrate") >= 2
    assert "pnpm db:generate" in workflow
    assert "git diff --exit-code" in workflow
    assert "git status --porcelain --untracked-files=all" in workflow
    assert root_package["scripts"]["db:check"] == "pnpm --filter @eatbid/db db:check"


def test_CI가_Windows에서_frozen_contract와_semantic_gate를_검증한다() -> None:
    job = _job("contract-portability")
    assert job["runs-on"] == "windows-latest"
    steps = _steps("contract-portability")
    commands = [str(step.get("run", "")) for step in steps]

    frozen_pnpm = next(index for index, command in enumerate(commands) if "pnpm install --frozen-lockfile" in command)
    frozen_uv = next(index for index, command in enumerate(commands) if "uv sync --frozen" in command)
    architecture = next(index for index, command in enumerate(commands) if "pnpm architecture:check" in command)
    mutations = next(index for index, command in enumerate(commands) if "pnpm test:quality" in command)

    assert frozen_pnpm < architecture
    assert frozen_uv < architecture
    assert architecture < mutations
    assert _job("build")["needs"] == ["preflight", "test", "contract-portability"]


def test_CI가_정확한_Argo와_Helm_render_계약을_엄격히_lint한다() -> None:
    steps = _steps("test")
    gate = next(step for step in steps if step.get("id") == "verify-argo-delivery")
    command = str(gate["run"])

    assert (
        "alpine/helm@sha256:a572075a78666ad6fb1f40cb477a9e2eabbc46f3739beeb81904a6121f6ef027"
        in command
    )
    assert "https://argoproj.github.io/argo-helm" in command
    assert "--version 1.0.23" in command
    assert "infra/verify_argo_platform.py" in command
    assert (
        "quay.io/argoproj/argocli@sha256:83e93aa9149a51da998c1df4abea7ae2c504e0b0a5892052dc092740f68323e8"
        in command
    )
    assert "lint --offline --strict" in command
    assert "infra/tests/fixtures/argo-workflows-extra-list.values.yaml" in command
    assert "adversarial-chart.yaml" in command
    assert "List-like Kubernetes documents are forbidden" in command
    assert "kubectl apply" not in command


def _triggers() -> dict[str, object]:
    """YAML 1.1은 `on:` key를 boolean True로 읽으므로 두 표현을 모두 받아준다."""
    parsed = _workflow()
    return _mapping(parsed["on"] if "on" in parsed else parsed[True])


def test_publication은_release_tag_push와_태그_ref_위의_dispatch에서만_시작한다() -> None:
    triggers = _triggers()

    # ADR 0081: 자동 릴리스는 GITHUB_TOKEN으로 태그를 만들어 tag push 이벤트가 생기지 않으므로 그 태그 ref에서
    # workflow_dispatch로 부른다. dispatch는 입력을 받지 않는다 — 무엇을 빌드할지는 ref(태그) 하나가 정한다.
    assert set(triggers) == {"push", "workflow_dispatch"}
    assert _mapping(triggers["push"]) == {"tags": ["release/v*"]}
    assert triggers["workflow_dispatch"] is None

    workflow = _workflow_text()
    assert "branches:" not in workflow
    assert "inputs:" not in workflow

    # publication을 시작할 수 있는 job은 preflight 하나뿐이고 나머지는 needs로만 열린다. preflight 밖의 `if`는 입구
    # job의 superseded 건너뛰기 하나뿐이다 — 상태 함수가 없는 `if`는 GitHub이 success()를 덧붙이므로 더 막기만 한다(#1226).
    jobs = _mapping(_workflow()["jobs"])
    guarded = {name: _mapping(job)["if"] for name, job in jobs.items() if "if" in _mapping(job)}
    assert set(guarded) == {"preflight", *ENTRY_JOBS}
    for name in ENTRY_JOBS:
        assert guarded[name] == SKIP_WHEN_SUPERSEDED, name
    for name, job in jobs.items():
        if name != "preflight":
            assert "preflight" in _mapping(job)["needs"], name


def test_context_preflight_실패가_모든_publication_job_전에_실행을_닫는다() -> None:
    guard = str(_job("preflight")["if"])
    assert guard.strip().startswith("${{")
    assert guard.strip().endswith("}}")
    assert guard.count("${{") == guard.count("}}") == 1
    for required_context in (
        "github.event_name",
        "github.ref",
        "github.repository",
        "github.server_url",
        "github.workflow_ref",
        "refs/tags/release/v",
        "Lamyzm/eat-bid-service",
        "https://github.com",
        ".github/workflows/build.yml",
        "push",
        "workflow_dispatch",
    ):
        assert required_context in guard
    # dispatch를 받더라도 ref는 언제나 release tag여야 한다. 두 이벤트 판정과 태그 판정이 &&로 묶인다.
    assert "startsWith(github.ref, 'refs/tags/release/v')" in guard
    for rejected_context in ("refs/heads/master", "refs/heads/main"):
        assert rejected_context not in guard

    test_steps = _steps("test")
    checkout_index = next(
        index
        for index, step in enumerate(test_steps)
        if _uses_action(step, "actions/checkout")
    )
    preflight_index = _step_index(test_steps, "provenance-preflight")
    assert preflight_index == checkout_index + 1
    preflight = test_steps[preflight_index]
    assert preflight["env"] == {
        "EATBID_JOB_WORKFLOW_REF": "${{ job.workflow_ref }}",
        "EATBID_RELEASE_COMMIT": RELEASE_COMMIT,
        "EATBID_RELEASE_TAG_OBJECT": RELEASE_TAG_OBJECT,
    }
    assert "infra/generate_slsa_provenance.py --check" in str(preflight["run"])

    build_job = _job("build")
    assert build_job["needs"] == ["preflight", "test", "contract-portability"]
    build_steps = _steps("build")
    provenance_index = _step_index(build_steps, "generate-provenance")
    login_index = _step_index(build_steps, "registry-login")
    publish_index = _step_index(build_steps, "publish")
    assert provenance_index < login_index < publish_index


def test_CI가_full_SHA로_모든_artifact를_빌드하고_digest를_승격한다() -> None:
    workflow = _workflow_text()
    parsed = _workflow()
    includes = parsed["jobs"]["build"]["strategy"]["matrix"]["include"]

    assert {item["app"] for item in includes} == {
        "web",
        "server",
        "dataplane",
        "dataplane-learn",
        "migration",
    }
    assert all(item["dockerfile"] for item in includes)
    assert all(item["context"] for item in includes)
    assert f"GIT_SHA={RELEASE_COMMIT}" in workflow
    assert f"org.opencontainers.image.revision={RELEASE_COMMIT}" in workflow
    assert "${{ github.sha }}" not in workflow
    assert "${{ steps.publish.outputs.digest }}" in workflow
    assert "infra/update_image_digest.py" in workflow
    assert "infra/envs/prod/kustomization.yaml" in workflow
    assert "infra/bump-image.py" not in workflow
    assert "git rev-parse --short" not in workflow


def test_build가_digest_출력_전에_scan_attest_sign_verify를_완료한다() -> None:
    job = _job("build")
    assert job["needs"] == ["preflight", "test", "contract-portability"]
    assert job["permissions"] == {
        "contents": "read",
        "packages": "write",
        "id-token": "write",
    }
    assert "artifact-metadata" not in job["permissions"]
    assert "attestations" not in job["permissions"]

    steps = _steps("build")
    order = [
        "generate-provenance",
        "build-local",
        "scan",
        "sbom",
        "registry-login",
        "publish",
        "setup-cosign",
        "sign",
        "attest-provenance",
        "attest-sbom",
        "verify-signature",
        "verify-provenance",
        "verify-sbom",
        "record",
        "upload-digest",
    ]
    indexes = [_step_index(steps, step_id) for step_id in order]
    assert indexes == sorted(indexes)

    by_id = {step["id"]: step for step in steps if "id" in step}
    build = by_id["build-local"]
    assert _uses_action(build, "docker/build-push-action")
    assert build["with"]["load"] is True
    assert build["with"]["push"] is False
    assert build["with"]["tags"] == (
        "${{ env.REGISTRY }}/eatbid-${{ matrix.app }}:" + RELEASE_COMMIT
    )

    scan = by_id["scan"]
    assert scan["uses"] == (
        "aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25"
    )
    assert scan["with"]["version"] == "v0.73.0"
    assert scan["with"]["image-ref"] == (
        "${{ env.REGISTRY }}/eatbid-${{ matrix.app }}:" + RELEASE_COMMIT
    )
    assert str(scan["with"]["exit-code"]) == "1"
    assert scan["with"]["severity"] == "HIGH,CRITICAL"
    assert scan["with"].get("ignore-unfixed") in (None, False)
    assert scan["with"]["trivyignores"] == ".trivyignore.yaml"

    sbom = by_id["sbom"]
    assert sbom["uses"] == scan["uses"]
    assert sbom["with"]["version"] == "v0.73.0"
    assert sbom["with"]["image-ref"] == scan["with"]["image-ref"]
    assert sbom["with"]["format"] == "spdx-json"
    assert sbom["with"]["skip-setup-trivy"] is True

    publish = str(by_id["publish"]["run"])
    assert "docker push \"$IMAGE_REF\"" in publish
    assert "docker buildx imagetools inspect" in publish
    assert "^sha256:[0-9a-f]{64}$" in publish

    assert not any(str(step.get("uses", "")).startswith("actions/attest@") for step in steps)

    cosign = by_id["setup-cosign"]
    assert cosign["uses"] == (
        "sigstore/cosign-installer@881c63bd87e38389154debd8331404ce7ca8a3ab"
    )
    assert cosign["with"]["cosign-release"] == "v3.1.7"
    provenance = str(by_id["generate-provenance"]["run"])
    assert "infra/generate_slsa_provenance.py" in provenance
    assert "provenance-${{ matrix.app }}.json" in provenance
    assert by_id["generate-provenance"]["env"] == {
        "EATBID_JOB_WORKFLOW_REF": "${{ job.workflow_ref }}",
        "EATBID_RELEASE_COMMIT": RELEASE_COMMIT,
        "EATBID_RELEASE_TAG_OBJECT": RELEASE_TAG_OBJECT,
    }
    assert "cosign sign --yes \"$IMAGE_NAME@$IMAGE_DIGEST\"" in str(
        by_id["sign"]["run"]
    )
    assert "cosign attest --yes --type slsaprovenance1" in str(
        by_id["attest-provenance"]["run"]
    )
    assert "--predicate \"provenance-${{ matrix.app }}.json\"" in str(
        by_id["attest-provenance"]["run"]
    )
    assert "cosign attest --yes --type spdxjson" in str(by_id["attest-sbom"]["run"])
    assert "--predicate \"sbom-${{ matrix.app }}.spdx.json\"" in str(
        by_id["attest-sbom"]["run"]
    )

    verification_steps = {
        "verify-signature": "cosign verify",
        "verify-provenance": "cosign verify-attestation --type slsaprovenance1",
        "verify-sbom": "cosign verify-attestation --type spdxjson",
    }
    for step_id, command in verification_steps.items():
        verify = str(by_id[step_id]["run"])
        assert command in verify
        assert "https://token.actions.githubusercontent.com" in verify
        assert COSIGN_IDENTITY_REGEXP in verify
        assert "certificate-identity-regexp" in verify
        assert "refs/heads/master" not in verify
        assert "refs/heads/main" not in verify
        assert "\"$IMAGE_NAME@$IMAGE_DIGEST\"" in verify

    record = str(by_id["record"]["run"])
    assert "${{ steps.publish.outputs.digest }}" in record
    assert "^sha256:[0-9a-f]{64}$" in record


def test_promotion이_migration을_포함한_모든_matrix_digest를_검증한다() -> None:
    job = _job("promote")
    assert job["needs"] == ["preflight", "build"]
    steps = _steps("promote")
    pin = next(step for step in steps if step.get("id") == "validate-and-pin")
    command = str(pin["run"])

    assert "for app in web server dataplane dataplane-learn migration" in command
    assert "^sha256:[0-9a-f]{64}$" in command
    assert "test -s digests/migration" not in command


def test_product_manifest는_소비할_product_image_다섯을_정확히_갖는다() -> None:
    manifest = yaml.safe_load(PRODUCT_KUSTOMIZATION.read_text(encoding="utf-8"))
    images = manifest["images"]

    # overlay는 base 하나만 참조한다. 여기에 resource를 더하면 그 조각이 한 환경에만 존재하게 되고,
    # 다른 환경에 같은 것을 손으로 복사하지 않으면 두 환경이 조용히 갈라진다.
    assert manifest["resources"] == ["../../base"]
    # db-provisioning의 SQL은 generator로만 실린다. 손으로 쓴 ConfigMap이 끼어들면 저장소 파일과
    # 클러스터 권한이 갈라진다. generator는 base가 소유한다 — 권한 집합은 환경 차이가 아니다.
    base = yaml.safe_load(
        (ROOT / "infra" / "base" / "kustomization.yaml").read_text(encoding="utf-8")
    )
    generators = {generator["name"]: generator for generator in base["configMapGenerator"]}
    assert generators["eatbid-db-provisioning"]["files"] == ["db-provisioning.sql"]
    assert "options" not in generators["eatbid-db-provisioning"]
    # Grafana 대시보드만 이름을 고정한다 — chart가 이름으로 마운트하므로 hash가 붙으면 못 찾는다(EAT-174).
    assert generators["eatbid-grafana-dashboards"]["options"] == {"disableNameSuffixHash": True}
    # postgres 접속 규칙은 이름에 hash가 붙어야 규칙이 바뀔 때 postgres가 다시 시작해 새 규칙을 읽는다(ADR 0154).
    assert generators["eatbid-postgres-hba"]["files"] == ["pg_hba.conf=postgres-hba.conf"]
    assert "options" not in generators["eatbid-postgres-hba"]
    assert set(generators) == {
        "eatbid-db-provisioning",
        "eatbid-grafana-dashboards",
        "eatbid-postgres-hba",
    }
    assert "configMapGenerator" not in manifest
    # dataplane-learn은 학습 맞춤 학습(learned-pick-train, #284)이 쓰는 같은 소스의 학습 꼴이다(ADR 0076 결정 5).
    assert {image["name"] for image in images} == {
        "eatbid-web",
        "eatbid-server",
        "eatbid-dataplane",
        "eatbid-dataplane-learn",
        "eatbid-migration",
    }
    for image in images:
        assert re.fullmatch(r"sha256:[0-9a-f]{64}", image["digest"])
        assert image["newName"] == f"ghcr.io/lamyzm/{image['name']}"
        assert "newTag" not in image


def test_product_render가_product_image에_declared_digest만_사용한다() -> None:
    result = subprocess.run(
        ["kubectl", "kustomize", str(PRODUCT_KUSTOMIZATION.parent)],
        capture_output=True,
        check=True,
        text=True,
        encoding="utf-8",
    )
    rendered = list(yaml.safe_load_all(result.stdout))

    def image_values(value: object) -> list[str]:
        if isinstance(value, dict):
            own = [str(value["image"])] if "image" in value else []
            return own + [
                image
                for child in value.values()
                for image in image_values(child)
            ]
        if isinstance(value, list):
            return [image for child in value for image in image_values(child)]
        return []

    product_images = [
        image
        for document in rendered
        for image in image_values(document)
        if image.startswith("ghcr.io/lamyzm/eatbid-")
    ]

    assert product_images
    assert {
        image.split("@", maxsplit=1)[0].removeprefix("ghcr.io/lamyzm/")
        for image in product_images
    } == {
        "eatbid-web",
        "eatbid-server",
        "eatbid-dataplane",
        "eatbid-dataplane-learn",
        "eatbid-migration",
    }
    assert all(
        re.fullmatch(r"ghcr\.io/lamyzm/eatbid-[a-z]+(?:-[a-z]+)?@sha256:[0-9a-f]{64}", image)
        for image in product_images
    )


def test_pnpm_이미지는_root_prepare_스크립트를_설치_전에_복사한다() -> None:
    # 루트 package의 prepare는 `tools/git/configure-hooks.mjs`를 실행한다. build context에 그 파일이
    # 없으면 `pnpm install` 자체가 모듈을 못 찾아 죽는다. dataplane은 uv를 쓰므로 대상이 아니다.
    for dockerfile in (
        ROOT / "Dockerfile.web",
        ROOT / "Dockerfile.server",
        ROOT / "packages" / "db" / "Dockerfile",
    ):
        lines = dockerfile.read_text(encoding="utf-8").splitlines()
        copy_index = next(
            index for index, line in enumerate(lines) if line.startswith("COPY tools/git ")
        )
        install_index = next(
            index
            for index, line in enumerate(lines)
            if line.startswith("RUN ") and "pnpm install" in line
        )
        assert copy_index < install_index, dockerfile


def test_Dockerfile_넷이_full_SHA_provenance를_포함하고_root를_제거한다() -> None:
    dockerfiles = [
        ROOT / "Dockerfile.web",
        ROOT / "Dockerfile.server",
        ROOT / "apps" / "dataplane" / "Dockerfile",
        ROOT / "packages" / "db" / "Dockerfile",
    ]

    for dockerfile in dockerfiles:
        text = dockerfile.read_text(encoding="utf-8")
        from_lines = [line for line in text.splitlines() if line.startswith("FROM ")]
        assert from_lines
        assert all(
            re.search(r"@sha256:[0-9a-f]{64}(?:\s+AS\s+\w+)?$", line)
            for line in from_lines
        ), dockerfile
        assert "ARG GIT_SHA" in text, dockerfile
        assert "org.opencontainers.image.revision=$GIT_SHA" in text, dockerfile
        assert "BUILD_SHA=$GIT_SHA" in text, dockerfile
        assert re.search(r"^USER\s+(?!root\b)\S+", text, re.MULTILINE), dockerfile

    assert "pnpm install --frozen-lockfile" in (ROOT / "Dockerfile.web").read_text(encoding="utf-8")
    assert "pnpm install --frozen-lockfile" in (ROOT / "Dockerfile.server").read_text(encoding="utf-8")
    server_dockerfile = (ROOT / "Dockerfile.server").read_text(encoding="utf-8")
    assert "COPY packages/contracts ./packages/contracts" in server_dockerfile
    assert "COPY packages/db ./packages/db" in server_dockerfile
    assert "uv sync --frozen" in (ROOT / "apps" / "dataplane" / "Dockerfile").read_text(encoding="utf-8")
    assert "uv sync --frozen --no-dev --no-editable" in (
        ROOT / "apps" / "dataplane" / "Dockerfile"
    ).read_text(encoding="utf-8")


def test_publication_preflight는_annotated_tag와_main이_품는_커밋을_요구한다() -> None:
    job = _job("preflight")
    steps = _steps("preflight")
    resolve = steps[_step_index(steps, "resolve-release-commit")]
    command = str(resolve["run"])

    assert _mapping(job["outputs"]) == {
        "release_commit": "${{ steps.resolve-release-commit.outputs.release_commit }}",
        "release_tag_object": "${{ steps.resolve-release-commit.outputs.release_tag_object }}",
        "superseded": "${{ steps.superseded.outputs.superseded }}",
        "deployed_release": "${{ steps.superseded.outputs.deployed_release }}",
        "validated_run": "${{ steps.validation-evidence.outputs.validated_run }}",
    }
    assert RELEASE_TAG_PATTERN in command
    # actions/checkout이 만드는 local tag ref는 lightweight이므로 annotated 판정에 쓸 수 없다.
    # 원격이 광고하는 ref만 권위이며, peel ref가 함께 오는 tag만 annotated다.
    assert 'git ls-remote origin "$GITHUB_REF" "${GITHUB_REF}^{}" refs/heads/main' in command
    assert 'git cat-file' not in command
    assert "git rev-parse" not in command
    assert "refs/remotes/origin" not in command
    assert 'if [[ -z "$release_commit" ]]; then' in command
    assert "Release tag must be an annotated tag object" in command
    # peel된 commit과 tag object를 둘 다 내야 GitHub의 ref SHA 규약에 의존하지 않는다.
    assert 'echo "release_commit=$release_commit" >> "$GITHUB_OUTPUT"' in command
    assert 'echo "release_tag_object=$release_tag_object" >> "$GITHUB_OUTPUT"' in command
    assert "^[0-9a-f]{40}$" in command
    # ADR 0081: main HEAD와 같을 필요는 없고 main이 품으면 된다. 판정은 원격 compare API로 한다.
    assert 'compare/${release_commit}...${main_commit}' in command
    assert '"$release_commit" != "$main_commit"' not in command


# validate.yml과 같은 검사라 같은 tree의 초록 증거가 있으면 건너뛰는 단계(ADR 0080). 이 목록 밖의 test 단계는
# 릴리스에만 있는 검사라 언제나 돌아야 한다.
VALIDATE_DUPLICATE_COMMANDS = (
    "pnpm architecture:check",
    "pnpm test",
    "uv run pytest -q",
    "uv run ruff check src tests",
    "uv run pyright src",
)
SKIP_WHEN_VALIDATED = "needs.preflight.outputs.validated_run == ''"


def test_검증_증거는_release_commit을_정한_뒤_같은_tree로_찾고_읽기_권한만_쓴다() -> None:
    steps = _steps("preflight")
    resolve = _step_index(steps, "resolve-release-commit")
    evidence = _step_index(steps, "validation-evidence")

    assert resolve < evidence
    command = str(steps[evidence]["run"])
    assert "tools/agent-workflow/validation-evidence.mjs" in command
    assert "steps.resolve-release-commit.outputs.release_commit" in command
    assert _job("preflight")["permissions"] == {"contents": "read", "actions": "read", "pull-requests": "read"}


def test_test_job은_validate와_겹치는_검사만_증거가_있을_때_건너뛴다() -> None:
    steps = _steps("test")
    runs = [(str(step.get("run", "")), step.get("if")) for step in steps]

    for command in VALIDATE_DUPLICATE_COMMANDS:
        matching = [condition for run, condition in runs if run.strip() == command]
        assert matching == [SKIP_WHEN_VALIDATED], command
    skipped = [run for run, condition in runs if condition == SKIP_WHEN_VALIDATED]
    assert sorted(run.strip() for run in skipped) == sorted(VALIDATE_DUPLICATE_COMMANDS)
    # 빌드·delivery 계약·Argo lint·migration은 validate에 없어 증거와 무관하게 돈다.
    for always in ("pnpm build", "pytest infra/tests -q", "pnpm db:migrate", "argocli"):
        assert any(always in run and condition is None for run, condition in runs), always


def test_Cosign_검증은_release_tag_workflow_identity에_anchor된다() -> None:
    steps = _steps("build")
    by_id = {step["id"]: step for step in steps if "id" in step}

    for step_id in ("verify-signature", "verify-provenance", "verify-sbom"):
        verify = str(by_id[step_id]["run"])
        assert "--certificate-identity-regexp" in verify
        assert COSIGN_IDENTITY_REGEXP in verify
        assert "--certificate-identity " not in verify
        assert "https://token.actions.githubusercontent.com" in verify

    identity = COSIGN_IDENTITY_REGEXP
    assert re.fullmatch(
        identity,
        "https://github.com/Lamyzm/eat-bid-service/"
        ".github/workflows/build.yml@refs/tags/release/v1.4.0",
    )
    for rejected in (
        (
            "https://github.com/Lamyzm/eat-bid-service/"
            ".github/workflows/build.yml@refs/heads/main"
        ),
        (
            "https://github.com/attacker/eat-bid-service/"
            ".github/workflows/build.yml@refs/tags/release/v1.4.0"
        ),
        (
            "https://github.com/Lamyzm/eat-bid-service/"
            ".github/workflows/release.yml@refs/tags/release/v1.4.0"
        ),
    ):
        assert re.fullmatch(identity, rejected) is None


def test_promotion은_main이_아니라_deploy_prod에_쓰고_guard를_먼저_통과한다() -> None:
    steps = _steps("promote")
    checkout = next(step for step in steps if _uses_action(step, "actions/checkout"))
    commands = [str(step.get("run", "")) for step in steps]
    joined = " ".join(commands)

    # ADR 0081: digest 커밋은 main HEAD가 아니라 릴리스 커밋 위에 얹는다. 빌드 중 main이 움직여도 소스가 같다.
    assert _mapping(checkout["with"])["ref"] == RELEASE_COMMIT
    guard = next(index for index, command in enumerate(commands) if "rev-parse HEAD" in command)
    guard_command = commands[guard]
    # main이 품는 커밋이고, deploy/prod가 가리키는 릴리스보다 옛것이 아니어야 한다(옛 태그 재실행이 운영을 되감지 않게).
    assert "refs/heads/main" in guard_command
    assert "commits/deploy/prod" in guard_command
    assert guard_command.count('!= "ahead" && ') == 2
    push = next(index for index, command in enumerate(commands) if "refs/heads/deploy/prod" in command)
    assert guard < push
    # main은 서버가 보호해 pull request만 받는다. 기계가 거기에 쓰는 경로가 남아 있으면 보호가 거짓이 된다.
    assert "HEAD:main" not in joined
    assert "origin main" not in joined
    # deploy/prod는 매 릴리스마다 그 릴리스 commit을 부모로 다시 서므로 fast-forward가 되지 않는다.
    # 기계가 소유한 파생 ref라 강제로 옮기며, 무엇을 옮기는지는 위 guard가 이미 증명했다.
    assert "git push --force origin HEAD:refs/heads/deploy/prod" in joined


def test_cosign_서명과_attest는_OIDC_일시_장애를_세_번까지_다시_시도한다() -> None:
    """v0.1.32 발행이 `fetching ambient OIDC credentials`로 죽었고 재시도가 없어 사람이 다시 돌렸다(EAT-233).
    세 단계 모두 같은 재시도 껍질을 가져야 하고, 마지막 시도 뒤에는 실패로 끝나야 한다."""
    steps = _steps("build")
    for step_id in ("sign", "attest-provenance", "attest-sbom"):
        step = next(step for step in steps if step.get("id") == step_id)
        script = str(step["run"])
        assert "for attempt in 1 2 3" in script, step_id
        assert "cosign" in script, step_id
        assert "sleep 20" in script, step_id
        assert script.rstrip().endswith("exit 1"), step_id

def test_web_Sentry_값_셋은_두_레인_모두_빌드_인자로_들어가고_Dockerfile이_받는다() -> None:
    """Sentry는 빌드 시점 값이라 manifest env로는 켜지지 않는다(EAT-232). 릴리스 레인과 dev 레인이 같은
    repository variables를 넘기고 Dockerfile.web이 그것을 ARG로 받아야 한다. 비어 있으면 꺼진 채 빌드된다."""
    dockerfile = (ROOT / "Dockerfile.web").read_text(encoding="utf-8")
    release = (ROOT / ".github" / "workflows" / "build.yml").read_text(encoding="utf-8")
    dev = (ROOT / ".github" / "workflows" / "dev-image.yml").read_text(encoding="utf-8")

    for name in ("NEXT_PUBLIC_SENTRY_ORG", "NEXT_PUBLIC_SENTRY_PROJECT", "NEXT_PUBLIC_SENTRY_DSN"):
        assert f'ARG {name}=""' in dockerfile, name
        assert f"{name}=${{{{ vars.{name} }}}}" in release, name
        assert f"{name}=${{{{ vars.{name} }}}}" in dev, name
    # 비밀이 아니라 공개 식별자다. secrets로 넘기면 로그에서 가려져 "왜 안 켜졌나"를 볼 수 없다.
    assert "secrets.NEXT_PUBLIC_SENTRY" not in release + dev


def test_Trivy_예외는_항목마다_이유와_31일_안의_만료일을_갖는다() -> None:
    # 예외는 고칠 판이 없는 취약점을 잠시 비켜 가는 장치일 뿐이다. 이유 없는 항목이나 먼 만료일은
    # 게이트를 영구히 끄는 것과 같으므로 계약으로 막는다. 이미 만료된 항목은 Trivy가 다시 막으니 허용한다.
    ignore = yaml.safe_load((ROOT / ".trivyignore.yaml").read_text(encoding="utf-8"))
    assert isinstance(ignore, dict)
    assert set(ignore) <= {"vulnerabilities"}
    entries = ignore["vulnerabilities"]
    assert isinstance(entries, list)
    limit = datetime.datetime.now(tz=datetime.UTC).date() + datetime.timedelta(days=31)
    for entry in entries:
        assert set(entry) == {"id", "statement", "expired_at"}, entry
        assert re.fullmatch(r"CVE-\d{4}-\d+|GHSA(-[0-9a-z]{4}){3}", entry["id"])
        assert len(str(entry["statement"]).strip()) >= 40
        expired_at = entry["expired_at"]
        if isinstance(expired_at, str):
            expired_at = datetime.date.fromisoformat(expired_at)
        assert isinstance(expired_at, datetime.date)
        assert expired_at <= limit, f"{entry['id']} 만료일이 31일을 넘는다"


def _matrix(workflow: Path) -> dict[str, dict[str, object]]:
    parsed = yaml.safe_load(workflow.read_text(encoding="utf-8"))
    includes = parsed["jobs"]["build"]["strategy"]["matrix"]["include"]
    return {str(item["app"]): item for item in includes}


def test_learn_꼴은_두_레인에서_같은_Dockerfile의_learn_단계로_만든다() -> None:
    """ADR 0076 결정 5: 같은 Dockerfile·같은 소스에서 `--target learn`만 다르다. 다른 꼴은 target이 없어 마지막 단계다.

    target을 build-push-action에 넘기지 않으면 learn 항목이 기본 꼴을 다시 만들어 이름만 다른 같은 이미지가 나간다.
    """
    for workflow in (WORKFLOW, ROOT / ".github" / "workflows" / "dev-image.yml"):
        matrix = _matrix(workflow)
        learn = matrix["dataplane-learn"]
        assert learn["target"] == "learn", workflow
        assert learn["context"] == matrix["dataplane"]["context"], workflow
        assert learn["dockerfile"] == matrix["dataplane"]["dockerfile"], workflow
        assert all("target" not in item for app, item in matrix.items() if app != "dataplane-learn")
        assert "target: ${{ matrix.target }}" in workflow.read_text(encoding="utf-8"), workflow


def test_dev_레인은_learn_꼴의_취약점을_재되_dev_배포를_막지_않는다() -> None:
    """learn 꼴 Trivy는 태그 전에 dev 레인에서 잰다(ADR 0076 결정 5). 릴리스 레인과 같은 판·심각도·예외 목록이다."""
    dev = yaml.safe_load(
        (ROOT / ".github" / "workflows" / "dev-image.yml").read_text(encoding="utf-8")
    )
    steps = dev["jobs"]["build"]["steps"]
    scan = next(step for step in steps if step.get("name") == "learn 꼴 취약점을 잰다")
    release_scan = next(step for step in _steps("build") if step.get("id") == "scan")
    assert scan["if"] == "${{ matrix.app == 'dataplane-learn' }}"
    assert scan["uses"] == release_scan["uses"]
    for key in ("severity", "version", "trivyignores"):
        assert scan["with"][key] == release_scan["with"][key], key
    assert scan["with"]["exit-code"] == "0"
    assert scan["with"]["image-ref"].endswith("@${{ steps.push.outputs.digest }}")
    # learn 꼴도 다른 넷과 같은 고리로 dev overlay에 고정된다(첫 소비자 learned-pick-train, #284).
    promote = str(dev["jobs"]["promote"]["steps"])
    assert "for app in web server dataplane dataplane-learn migration" in promote


def test_learn_꼴_Dockerfile은_셸_없는_glibc_바탕에_learn_그룹만_더한다() -> None:
    """Debian slim·distroless python 바탕은 고칠 판 없는 HIGH로 릴리스를 막았다(2026-12-06 실측, ADR 0076 보완)."""
    text = (ROOT / "apps" / "dataplane" / "Dockerfile").read_text(encoding="utf-8")
    stages = re.findall(r"^FROM (\S+) AS (\w+)$", text, re.MULTILINE)
    names = [name for _, name in stages]
    # 기본 빌드(target 없음)는 마지막 단계를 만든다. 기본 꼴이 맨 끝이어야 수집 파드가 learn 꼴을 받지 않는다.
    assert names[-1] == "runtime"
    learn_base = {name: image for image, name in stages}["learn"]
    assert learn_base.startswith("gcr.io/distroless/cc-debian13:nonroot@sha256:")
    assert "uv sync --frozen --no-dev --group learn --no-editable" in text
    assert "UV_PYTHON_PREFERENCE=only-managed" in text
    assert re.search(r"UV_PYTHON=\d+\.\d+\.\d+ ", text), "파이썬 판을 고정한다"
    assert "site-packages/pip" in text


def test_learn_꼴은_passwd에_없는_uid로도_torch_학습을_시작한다() -> None:
    """torch 옵티마이저가 `getpass.getuser()`로 캐시 폴더를 정하다 uid 1001에서 죽었다(#284, 2026-12-10 learn 이미지 실측).

    Windows 개발 환경과 CI(torch 없음)에서는 보이지 않고 운영 파드에서만 터지는 결함이라 이미지 계약으로 고정한다.
    """
    text = (ROOT / "apps" / "dataplane" / "Dockerfile").read_text(encoding="utf-8")
    learn = text.split(" AS learn\n", 1)[1].split("\nFROM ", 1)[0]
    assert "USER 1001:1001" in learn
    assert re.search(r"^\s+TORCHINDUCTOR_CACHE_DIR=/tmp/\S+", learn, re.MULTILINE)


def test_스토어_제출은_직전_릴리스_이후_확장이_바뀐_때만_한다() -> None:
    """ADR 0081로 병합마다 릴리스가 나가므로, 확장이 그대로인데 새 버전을 내면 매번 스토어 심사와 사용자 업데이트가 생긴다."""
    steps = _steps("extension-release")
    changed = _step_index(steps, "extension-changed")
    submit = next(index for index, step in enumerate(steps) if "wxt submit" in str(step.get("run", "")))

    assert changed < submit
    assert steps[submit]["if"] == "steps.extension-changed.outputs.changed == 'true'"
    command = str(steps[changed]["run"])
    for path in ("apps/extension", "packages/contracts", "packages/domain", "pnpm-lock.yaml"):
        assert path in command
    # 비교할 릴리스가 없으면 낸다 — 판단이 어긋날 때 제출을 빠뜨리는 쪽으로 닫히지 않게.
    assert 'if [[ -z "$previous" ]]; then\n  echo "changed=true"' in command
    # #1226: 더 높은 태그가 이미 이 job을 돌았으면 스토어 버전 역행이라 제출하지 않는다(changed=false). 비교는 semver다.
    assert "sort -V | tail -1)\" != \"$GITHUB_REF_NAME\" ]]" in command
    assert command.index("sort -V | tail -1)") < command.index("git diff --quiet")
    # GitHub Release 자산(zip)은 확장이 그대로여도 언제나 붙는다.
    assert not any("if" in step for step in steps[:submit] if "gh release upload" in str(step.get("run", "")))


VALIDATE = ROOT / ".github" / "workflows" / "validate.yml"


def _validate_job(name: str) -> dict[str, object]:
    parsed = yaml.safe_load(VALIDATE.read_text(encoding="utf-8"))
    return _mapping(_mapping(parsed["jobs"])[name])


def _by_name(steps: list[dict[str, object]], name: str) -> dict[str, object]:
    return next(step for step in steps if step.get("name") == name)


def test_PR의_delivery_검사는_릴리스와_같은_명령을_돌린다() -> None:
    """#349: 릴리스에서만 돌던 검사를 PR로 앞당겼다. 두 곳의 명령이 갈라지면 PR 초록이 릴리스 초록을 뜻하지 않는다."""
    release = _steps("test")
    pull_request = _validate_job("delivery-checks")["steps"]
    assert isinstance(pull_request, list)

    for name in (
        "Test delivery contracts",
        "Lint delivery code",
        "Verify backend strict-peer closure and immutable lockfile",
    ):
        assert _by_name(pull_request, name)["run"] == _by_name(release, name)["run"], name
    release_argo = release[_step_index(release, "verify-argo-delivery")]
    pr_argo = pull_request[_step_index(pull_request, "verify-argo-delivery")]
    assert pr_argo["run"] == release_argo["run"]
    # 경로로 건너뛰는 것은 무거운 두 단계뿐이다. 계약 시험과 lint는 PR마다 돈다.
    assert pr_argo["if"] == "needs.delivery-paths.outputs.argo == 'true'"
    assert "if" not in _by_name(pull_request, "Test delivery contracts")


def test_PR의_이미지_스캔은_릴리스와_같은_matrix와_Trivy_판정을_쓴다() -> None:
    release_job = _job("build")
    pr_job = _validate_job("image-scan")
    assert _mapping(pr_job["strategy"])["matrix"] == _mapping(release_job["strategy"])["matrix"]
    assert pr_job["if"] == "needs.delivery-paths.outputs.image == 'true'"

    release_scan = _mapping(_steps("build")[_step_index(_steps("build"), "scan")])
    pr_steps = pr_job["steps"]
    assert isinstance(pr_steps, list)
    pr_scan = _mapping(pr_steps[_step_index(pr_steps, "scan")])
    assert pr_scan["uses"] == release_scan["uses"]
    for key in ("format", "severity", "exit-code", "version", "trivyignores"):
        assert _mapping(pr_scan["with"])[key] == _mapping(release_scan["with"])[key], key
    # PR 회차는 레지스트리에 쓰지 않는다. 로컬에 만든 이미지만 잰다.
    build_local = _mapping(_mapping(pr_steps[_step_index(pr_steps, "build-local")])["with"])
    assert build_local["push"] is False and build_local["load"] is True
    assert "cache-to" not in build_local
    assert "packages: write" not in VALIDATE.read_text(encoding="utf-8")


def test_집계_job은_경로로_건너뛴_이미지_스캔만_성공으로_친다() -> None:
    aggregate = _validate_job("repository")
    assert aggregate["name"] == "아키텍처·테스트·빌드 검증"
    for job in ("delivery-paths", "delivery-checks", "image-scan"):
        assert job in aggregate["needs"], job
    command = str(_mapping(aggregate["steps"][0])["run"])
    assert '(.key == "image-scan" and .value.result == "skipped")' in command
    assert command.count("skipped") == 1


def test_배포_후_확인은_promote_뒤에_돌고_실패를_issue로만_남긴다() -> None:
    """#349: 자동으로 되돌리지 않는다. 그래서 이 job은 deploy/prod에 쓸 권한이 없다."""
    job = _job("verify-production")
    assert job["needs"] == ["preflight", "promote"]
    assert job["permissions"] == {"contents": "read", "issues": "write"}
    steps = _steps("verify-production")
    assert steps[0]["with"]["ref"] == RELEASE_COMMIT
    probe = steps[-1]
    assert probe["run"] == "node tools/agent-workflow/post-deploy-check.mjs"
    assert _mapping(probe["env"])["EATBID_RELEASE_COMMIT"] == RELEASE_COMMIT


def test_마이그레이션이_든_릴리스는_잠금_재시도를_기다릴_만큼_반영_마감을_늘린다() -> None:
    """ADR 0091: migration Job은 백업과 겹치면 55분까지 기다린다. 25분 마감이면 정상 반영을 실패 issue로 남긴다."""
    job = _job("verify-production")
    steps = _steps("verify-production")
    assert steps[0]["with"]["fetch-depth"] == 0
    rollout = next(step for step in steps if step.get("id") == "rollout")
    command = str(rollout["run"])
    assert "packages/db/drizzle" in command
    assert "minutes=25" in command and "minutes=85" in command
    # #1226: 비교 대상은 직전 태그가 아니라 이 승격 직전 운영 릴리스다. 연달아 나온 태그는 운영에 안 나간 채 지나갈 수 있다.
    assert _mapping(rollout["env"])["EATBID_DEPLOYED_RELEASE"] == "${{ needs.preflight.outputs.deployed_release }}"
    assert 'git diff --quiet "$previous" HEAD -- packages/db/drizzle' in command
    assert "git describe" not in command
    assert _mapping(_job("preflight")["outputs"])["deployed_release"] == "${{ steps.superseded.outputs.deployed_release }}"
    probe = steps[-1]
    assert _mapping(probe["env"])["EATBID_ROLLOUT_DEADLINE_MINUTES"] == "${{ steps.rollout.outputs.minutes }}"
    # 마감 85분을 기다린 뒤 화면을 잴 시간이 job 시한 안에 있어야 한다.
    assert int(str(job["timeout-minutes"])) >= 85 + 5


def test_운영에_더_새_릴리스가_있으면_preflight가_superseded로_판정해_나머지를_건너뛴다() -> None:
    """#1226: 2026-12-20 v0.1.340은 17:23에 불렸지만 회차가 늦게 시작해 17:42에 불린 341이 먼저 승격됐고, 340은 promote와 확장 게시에서 빨갛게 끝났다."""
    steps = _steps("preflight")
    resolve_index = _step_index(steps, "resolve-release-commit")
    superseded_index = _step_index(steps, "superseded")
    assert superseded_index == resolve_index + 1
    step = steps[superseded_index]
    command = str(step["run"])

    assert _mapping(step["env"])["EATBID_RELEASE_COMMIT"] == "${{ steps.resolve-release-commit.outputs.release_commit }}"
    # promote와 같은 판정: deploy/prod digest 커밋의 첫 부모가 운영 릴리스이고, 운영 릴리스가 이 릴리스보다 앞서 있으면(ahead)
    # 이 릴리스를 품은 더 새 릴리스다. 같은 커밋(identical) 재빌드는 건너뛰지 않는다.
    assert "commits/deploy/prod\" --jq '.parents[0].sha'" in command
    assert "compare/${EATBID_RELEASE_COMMIT}...${deployed}" in command
    assert '[[ "$order" == "ahead" ]]' in command
    assert "identical" not in command
    # 조회가 실패하면 건너뛰지 않고 promote의 거절에 맡긴다.
    assert command.count("|| true") == 2
    assert 'echo "superseded=$superseded" >> "$GITHUB_OUTPUT"' in command

    # 입구 job 밖의 모든 job은 needs 사슬로 입구 job에 매여 있어야 함께 건너뛴다.
    jobs = _mapping(_workflow()["jobs"])

    def reaches_entry(name: str) -> bool:
        needs = _mapping(jobs[name]).get("needs")
        listed = [needs] if isinstance(needs, str) else list(needs or [])
        return any(need in ENTRY_JOBS or (need != "preflight" and reaches_entry(need)) for need in listed)

    for name in jobs:
        if name not in ("preflight", *ENTRY_JOBS):
            assert reaches_entry(name), name


def test_image_push는_레지스트리_일시_오류에_세_번까지_다시_시도한다() -> None:
    """#1226: v0.1.342 web push가 ghcr.io의 `Head …/blobs/…: EOF`로 실패했다. 같은 tag의 같은 image라 다시 올려도 같다."""
    steps = _steps("build")
    publish = str(steps[_step_index(steps, "publish")]["run"])

    assert "for attempt in 1 2 3; do" in publish
    assert 'if docker push "$IMAGE_REF"; then break; fi' in publish
    assert 'if [ "$attempt" -eq 3 ]; then exit 1; fi' in publish
    assert publish.index("for attempt") < publish.index("docker buildx imagetools inspect")
