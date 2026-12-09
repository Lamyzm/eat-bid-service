"""모듈 책임: Argo 위생 셋 — 끝난 Workflow를 phase와 무관하게 거두는 TTL, entrypoint를 빠뜨린 제출이 아무것도
잡지 않고 실패하는 기본 진입점, 예약과 문서의 제출 예시가 진입점을 적는 것 — 이 운영 manifest와 문서에서
어긋나지 않는지 고정한다(ADR 0084 결정 5, #360)."""

from __future__ import annotations

import re
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from conftest import ManifestSet

ROOT = Path(__file__).parents[2]
TEMPLATE = "eatbid-dataplane"
GUARD_ENTRYPOINT = "entrypoint-required"


def _name(document: Mapping[str, Any]) -> str:
    return str(document["metadata"]["name"])


def _templates(manifests: ManifestSet) -> dict[str, Mapping[str, Any]]:
    spec = manifests.workflow_template(TEMPLATE)["spec"]
    return {str(item["name"]): item for item in spec["templates"]}  # type: ignore[index]


def test_끝난_Workflow는_Error_단계여도_TTL이_거둔다(manifests: ManifestSet) -> None:
    """왜: Argo v4.0.8 TTL은 Failed에 secondsAfterFailure, Succeeded에 secondsAfterSuccess만 쓰고 phase Error는
    secondsAfterCompletion만 본다. 이 값이 없던 2026-10-14 백필 회차가 Error로 끝나 파드와 함께 54일 남았다.
    예약은 템플릿 TTL을 물려받거나 자기 TTL을 가지므로 둘 다 본다."""
    template_ttl = manifests.workflow_template(TEMPLATE)["spec"]["ttlStrategy"]  # type: ignore[index]
    assert "secondsAfterCompletion" in template_ttl

    missing: list[str] = []
    for cron in manifests.of_kind("CronWorkflow"):
        workflow_spec = cron["spec"]["workflowSpec"]  # type: ignore[index]
        own_ttl = workflow_spec.get("ttlStrategy")
        if own_ttl is None:
            if workflow_spec.get("workflowTemplateRef", {}).get("name") != TEMPLATE:
                missing.append(_name(cron))
            continue
        if "secondsAfterCompletion" not in own_ttl:
            missing.append(_name(cron))

    assert missing == []


def test_entrypoint를_빠뜨린_제출은_아무것도_잡지_않고_실패한다(manifests: ManifestSet) -> None:
    """왜: 예전 기본 진입점은 scheduled-pipeline이었다. entrypoint를 빠뜨린 수동 백필이 정시 수집과 같은 source
    semaphore를 잡고 조용히 돌았다. 기본값은 semaphore·mutex·DB·비밀에 닿지 않고 바로 실패해야 한다."""
    spec = manifests.workflow_template(TEMPLATE)["spec"]  # type: ignore[index]
    assert spec["entrypoint"] == GUARD_ENTRYPOINT

    guard = _templates(manifests)[GUARD_ENTRYPOINT]
    assert "synchronization" not in guard
    container = guard["container"]
    assert "env" not in container and "envFrom" not in container
    script = " ".join(container["args"])
    assert "--entrypoint" in script
    assert re.search(r"exit [1-9]\d*\s*$", script), script
    # 어떤 DAG도 이 안내 단계를 task로 부르지 않는다.
    for name, template in _templates(manifests).items():
        tasks = (template.get("dag") or {}).get("tasks") or ()
        assert all(task.get("template") != GUARD_ENTRYPOINT for task in tasks), name


def test_템플릿을_쓰는_예약은_모두_진입점을_적는다(manifests: ManifestSet) -> None:
    """왜: 기본 진입점이 실패하므로 진입점을 빠뜨린 예약은 매 회차 실패한다. 진입점은 실제 template이어야 한다."""
    templates = _templates(manifests)
    for cron in manifests.of_kind("CronWorkflow"):
        workflow_spec = cron["spec"]["workflowSpec"]  # type: ignore[index]
        if workflow_spec.get("workflowTemplateRef", {}).get("name") != TEMPLATE:
            continue
        entrypoint = workflow_spec.get("entrypoint")
        assert entrypoint in templates, (_name(cron), entrypoint)
        assert entrypoint != GUARD_ENTRYPOINT, _name(cron)


def _documents() -> list[Path]:
    return [
        *sorted((ROOT / "docs" / "operations").rglob("*.md")),
        ROOT / "docs" / "architecture" / "runtime-and-deployment.md",
    ]


def test_운영_문서의_템플릿_제출_예시는_진입점을_적는다() -> None:
    """왜: 사람은 문서의 명령을 복사해 제출한다. 진입점 없는 예시는 이제 실패하는 명령이다."""
    missing: list[str] = []
    for path in _documents():
        lines = path.read_text(encoding="utf-8").splitlines()
        for index, line in enumerate(lines):
            if "--from workflowtemplate/eatbid-dataplane" not in line:
                continue
            # PowerShell 백틱·셸 역슬래시로 이어 쓴 명령까지 한 덩어리로 본다.
            command = line
            cursor = index
            while command.rstrip().endswith(("`", "\\")) and cursor + 1 < len(lines):
                cursor += 1
                command += lines[cursor]
            if "--entrypoint" not in command:
                missing.append(f"{path.relative_to(ROOT)}:{index + 1}")

    assert missing == []


def test_운영_문서는_예약_멈춤을_kubectl로_안내하지_않는다() -> None:
    """왜: 운영 Application은 selfHeal이라 kubectl로 바꾼 suspend는 다음 동기화가 git 값으로 되돌린다. 예약 멈춤은
    `suspend: true` 커밋으로만 한다(ADR 0084 결정 5). 자동 sync를 먼저 끊은 클러스터를 내리는 절차만 예외다."""
    pattern = re.compile(r"patch\s+(cronwf|cronworkflow)\S*\s.*suspend|argo\s+cron\s+suspend")
    found: list[str] = []
    for path in _documents():
        text = path.read_text(encoding="utf-8")
        for match in pattern.finditer(text):
            line_number = text.count("\n", 0, match.start()) + 1
            found.append(f"{path.relative_to(ROOT)}:{line_number}")

    allowed_prefix = "docs/operations/k3s-hyperv-vm.md:"
    assert [item for item in found if not item.replace("\\", "/").startswith(allowed_prefix)] == []


def test_예약_멈춤_예외_절차는_자동_sync를_먼저_끊는다() -> None:
    """왜: 옛 클러스터를 내리는 절차만 kubectl로 멈춘다. 그 앞에서 자동 sync를 끊지 않으면 멈춤이 되돌려진다."""
    text = (ROOT / "docs" / "operations" / "k3s-hyperv-vm.md").read_text(encoding="utf-8")
    sync_off = text.index('patch application eatbid --type merge -p \'{"spec":{"syncPolicy":null}}\'')
    first_suspend = text.index("patch cronwf")
    assert sync_off < first_suspend
