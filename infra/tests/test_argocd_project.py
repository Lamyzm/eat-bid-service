"""eatbid Argo CD 프로젝트와 sync window가 운영 렌더·예약과 어긋나지 않는지 본다(#362, ADR 0087)."""

from __future__ import annotations

from collections.abc import Mapping
from pathlib import Path

import yaml
from conftest import ManifestSet

ROOT = Path(__file__).parents[2]
PROJECT = ROOT / "infra" / "argocd" / "eatbid.appproject.yaml"
APPLICATION = ROOT / "infra" / "argocd" / "prod.application.yaml"
# 백업 한 회차가 모든 표에 ACCESS SHARE를 쥐는 시간이다(2026-12-08 실측 29분 55초). 창은 이보다 길어야 한다.
BACKUP_OBSERVED_MINUTES = 30


def _load(path: Path) -> dict[str, object]:
    document = yaml.safe_load(path.read_text(encoding="utf-8"))
    assert isinstance(document, dict)
    return document


def _spec(document: Mapping[str, object]) -> Mapping[str, object]:
    spec = document["spec"]
    assert isinstance(spec, Mapping)
    return spec


def _windows() -> list[Mapping[str, object]]:
    windows = _spec(_load(PROJECT))["syncWindows"]
    assert isinstance(windows, list)
    return windows


def _minutes(duration: object) -> int:
    assert isinstance(duration, str) and duration.endswith("m"), duration
    return int(duration.removesuffix("m"))


def _cron_schedules(manifests: ManifestSet, name: str) -> list[str]:
    schedules = _spec(manifests.named("CronWorkflow", name))["schedules"]
    assert isinstance(schedules, list)
    return [str(schedule) for schedule in schedules]


def test_운영_Application은_전용_프로젝트에_있고_Git이_예약_멈춤을_소유한다() -> None:
    """`default`에 창을 걸면 같은 Argo CD의 다른 앱까지 묶인다. ignoreDifferences로 suspend를 빼면 kubectl로 멈춘
    예약이 Git 밖에 조용히 남는다. 수집이 멈춘 채 아무도 모른다. 멈춤은 suspend를 바꾸는 PR로만 한다(ADR 0084)."""
    application = _load(APPLICATION)
    spec = _spec(application)
    assert spec["project"] == "eatbid"
    assert "ignoreDifferences" not in spec
    assert "RespectIgnoreDifferences=true" not in spec["syncPolicy"].get(
        "syncOptions", []
    )

    project = _load(PROJECT)
    assert project["metadata"] == {"name": "eatbid", "namespace": "argocd"}
    assert _spec(project)["sourceRepos"] == [spec["source"]["repoURL"]]


def test_프로젝트_허용_범위가_운영_렌더를_모두_덮는다(manifests: ManifestSet) -> None:
    """허용 목록이 렌더보다 좁으면 운영 sync가 "not permitted in project"로 멈춘다. 그 실패를 PR에서 먼저 본다."""
    project = _spec(_load(PROJECT))
    destinations = {
        (item["server"], item["namespace"]) for item in project["destinations"]
    }
    cluster_kinds = {
        (item["group"], item["kind"]) for item in project["clusterResourceWhitelist"]
    }
    for document in manifests.documents:
        metadata = document["metadata"]
        assert isinstance(metadata, Mapping)
        api_version = str(document["apiVersion"])
        group = api_version.split("/")[0] if "/" in api_version else ""
        namespace = metadata.get("namespace")
        if namespace is None:
            assert (group, document["kind"]) in cluster_kinds, (
                document["kind"],
                metadata["name"],
            )
        else:
            assert ("https://kubernetes.default.svc", namespace) in destinations, (
                document["kind"],
                metadata["name"],
                namespace,
            )


def test_백업_창은_백업_시작_전에_열려_백업이_끝난_뒤에_닫힌다(
    manifests: ManifestSet,
) -> None:
    """백업 시각을 옮기는 커밋이 창을 함께 옮기지 않으면 여기서 깨진다."""
    (backup_schedule,) = _cron_schedules(manifests, "eatbid-db-backup")
    backup_minute, *rest = backup_schedule.split()
    assert rest == ["*", "*", "*", "*"]
    hourly = [
        window for window in _windows() if str(window["schedule"]).split()[1] == "*"
    ]
    assert len(hourly) == 1
    (window,) = hourly
    start_minute = int(str(window["schedule"]).split()[0])
    assert window["kind"] == "deny"
    assert (
        window["timeZone"]
        == _spec(manifests.named("CronWorkflow", "eatbid-db-backup"))["timezone"]
    )
    # 동기화가 migration에 닿고 끝날 몇 분을 남긴다.
    assert int(backup_minute) - start_minute >= 5
    assert (
        start_minute + _minutes(window["duration"])
        >= int(backup_minute) + BACKUP_OBSERVED_MINUTES
    )


def test_과거_기록_mart_창은_mart_예약과_같은_시각에_선다(
    manifests: ManifestSet,
) -> None:
    (mart_schedule,) = _cron_schedules(manifests, "eatbid-history-marts")
    mart_minute, mart_hours, *_ = mart_schedule.split()
    windows = [
        window for window in _windows() if str(window["schedule"]).split()[1] != "*"
    ]
    assert len(windows) == 1
    (window,) = windows
    minute, hours, *_ = str(window["schedule"]).split()
    assert hours == mart_hours
    assert int(minute) < int(mart_minute)


def test_모든_창은_eatbid_앱에만_걸리고_사람의_장애_동기화와_진행_중_동기화를_막지_않는다() -> (
    None
):
    for window in _windows():
        assert window["kind"] == "deny"
        assert window["applications"] == ["eatbid"]
        assert "namespaces" not in window and "clusters" not in window
        assert window["timeZone"] == "Asia/Seoul"
        # 장애 복구는 사람이 창 안에서도 동기화한다. 마이그레이션 릴리스를 창 안에서 손으로 내지 않는 것은 runbook이 맡는다.
        assert window["manualSync"] is True
        # 창이 열릴 때 도는 동기화를 끊으면 migration만 지나고 server·web이 창 끝까지 밀린다.
        assert window["syncOverrun"] is True
