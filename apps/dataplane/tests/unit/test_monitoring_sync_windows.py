"""모듈 책임: deny sync window가 막는 앱을 가르는 경계와, 그동안의 OutOfSync를 감시가 사고로 읽지 않는 규칙을 고정한다."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pytest
import yaml

from eatbid.monitoring.cluster import (
    APPLICATIONS_PATH,
    APPPROJECTS_PATH,
    NODES_PATH,
    WORKFLOWS_PATH,
    evaluate_cluster,
    judge_applications,
)
from eatbid.monitoring.sync_windows import applications_held_by_deny_window

ROOT = Path(__file__).parents[4]
PROJECT = ROOT / "infra" / "argocd" / "eatbid.appproject.yaml"


def _kst(hour: int, minute: int) -> datetime:
    return datetime(2026, 12, 9, hour, minute, tzinfo=ZoneInfo("Asia/Seoul"))


def _운영_프로젝트() -> dict[str, Any]:
    return yaml.safe_load(PROJECT.read_text(encoding="utf-8"))


def _앱(
    *, name: str = "eatbid", project: str = "eatbid", sync: str = "OutOfSync"
) -> dict[str, Any]:
    return {
        "metadata": {"name": name},
        "spec": {"project": project},
        "status": {"sync": {"status": sync}, "health": {"status": "Healthy"}},
    }


@pytest.mark.parametrize(
    ("hour", "minute", "held"),
    [
        (10, 0, True),  # 백업 창 시작
        (10, 5, True),  # 백업 시작
        (10, 36, True),  # 창 마지막 분
        (10, 37, False),  # 창이 닫힘
        (10, 59, False),
        (12, 34, True),  # 백업 창
        (12, 50, True),  # mart 창(12:35~13:05)
        (13, 3, True),  # mart 창과 백업 창이 이어진다
        (13, 37, False),
    ],
)
def test_운영_창은_백업과_mart_시간에만_eatbid를_막는다(
    hour: int, minute: int, held: bool
) -> None:
    결과 = applications_held_by_deny_window(
        [_운영_프로젝트()], [_앱()], now=_kst(hour, minute)
    )
    assert (결과 == frozenset({"eatbid"})) is held


def test_다른_프로젝트의_앱은_창이_막지_않는다() -> None:
    결과 = applications_held_by_deny_window(
        [_운영_프로젝트()],
        [_앱(name="argo-workflows", project="default")],
        now=_kst(10, 10),
    )
    assert 결과 == frozenset()


def test_해석하지_못한_창은_막지_않는_쪽으로_읽는다() -> None:
    프로젝트 = {
        "metadata": {"name": "eatbid"},
        "spec": {
            "syncWindows": [
                {
                    "kind": "deny",
                    "schedule": "@hourly",
                    "duration": "1h",
                    "applications": ["eatbid"],
                },
                {
                    "kind": "deny",
                    "schedule": "* * * * *",
                    "duration": "1h",
                    "namespaces": ["eatbid"],
                },
                {
                    "kind": "deny",
                    "schedule": "* * * * *",
                    "duration": "한시간",
                    "applications": ["eatbid"],
                },
            ]
        },
    }
    assert (
        applications_held_by_deny_window([프로젝트], [_앱()], now=_kst(10, 10))
        == frozenset()
    )


def test_allow_창이_있는_프로젝트는_판정하지_않는다() -> None:
    프로젝트 = _운영_프로젝트()
    프로젝트["spec"]["syncWindows"].append(
        {
            "kind": "allow",
            "schedule": "0 1 * * *",
            "duration": "1h",
            "applications": ["eatbid"],
        }
    )
    assert (
        applications_held_by_deny_window([프로젝트], [_앱()], now=_kst(10, 10))
        == frozenset()
    )


def test_창이_미루는_동안의_OutOfSync는_위반이_아니지만_망가진_앱은_여전히_알린다() -> (
    None
):
    assert judge_applications([_앱()], held_by_window=frozenset({"eatbid"})) == []
    망가짐 = _앱()
    망가짐["status"]["health"]["status"] = "Degraded"
    assert [
        v.key
        for v in judge_applications([망가짐], held_by_window=frozenset({"eatbid"}))
    ] == ["argocd-application:eatbid"]
    assert [v.key for v in judge_applications([_앱()])] == ["argocd-application:eatbid"]


def test_감시는_프로젝트를_읽어_창_안의_대기를_넘기고_못_읽으면_알린다() -> None:
    def 조회(path: str) -> list[dict[str, Any]]:
        if path == NODES_PATH:
            return [
                {
                    "metadata": {"name": "n"},
                    "spec": {},
                    "status": {"conditions": [{"type": "Ready", "status": "True"}]},
                }
            ]
        if path == APPLICATIONS_PATH:
            return [_앱()]
        if path == APPPROJECTS_PATH:
            return [_운영_프로젝트()]
        assert path == WORKFLOWS_PATH
        return []

    assert evaluate_cluster(조회, now=_kst(10, 10)) == []
    assert [v.key for v in evaluate_cluster(조회, now=_kst(10, 40))] == [
        "argocd-application:eatbid"
    ]

    def 프로젝트_막힘(path: str) -> list[dict[str, Any]]:
        if path == APPPROJECTS_PATH:
            raise PermissionError("appprojects is forbidden")
        return 조회(path)

    assert [v.key for v in evaluate_cluster(프로젝트_막힘, now=_kst(10, 10))] == [
        "argocd-application:eatbid"
    ]
