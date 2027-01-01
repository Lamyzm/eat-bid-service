"""모듈 책임: 화면 속도 점검의 결과 파일이 알림이 되는 조건과 문구를 R2 없이 고정한다."""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

from eatbid.monitoring.notify import format_message
from eatbid.monitoring.screen_speed import evaluate_screen_speed, judge_screen_speed

# 재는 쪽의 시험이 이 파일을 자기 판정 결과와 비교한다. 한쪽만 꼴을 바꾸면 둘 중 하나가 실패한다.
_예시 = (
    Path(__file__).parents[4] / "infra/base/workflows/speed-probe/history.example.json"
)


def _기록() -> dict[str, Any]:
    return json.loads(_예시.read_text(encoding="utf-8"))


def test_두_번_다_느렸던_화면만_위반이고_화면마다_key가_다르다() -> None:
    기록 = _기록()
    느린_화면 = 기록["rounds"][-1]["measures"][0]
    기록["rounds"][-1]["measures"] += [
        {**느린_화면, "screen": "work", "verdict": "suspect"},
        {**느린_화면, "screen": "results", "verdict": "steady"},
        {**느린_화면, "kind": "tile"},
    ]

    기록["rounds"][-1]["unmeasured"] = []

    위반 = judge_screen_speed(기록)

    assert [v.key for v in 위반] == [
        "screen-speed:home-first",
        "screen-speed:home-tile",
    ]
    # 풀림 알림에는 제목만 실린다. 같은 화면의 두 줄이 같은 글이면 무엇이 풀렸는지 모른다.
    assert [v.title.rpartition(" — ")[2] for v in 위반] == ["홈 첫 접속", "홈 칸 펼치기"]


def test_재지_못한_화면은_느린_화면과_다른_key와_문구로_알린다() -> None:
    기록 = _기록()
    기록["rounds"][-1]["measures"] = []
    [공고_상세] = 기록["rounds"][-1]["unmeasured"]
    기록["rounds"][-1]["unmeasured"] += [
        {"screen": "home", "label": "홈", "reason": "no-tile"},
        {"screen": "work", "label": "넣을 공고", "reason": "no-recheck"},
    ]

    위반 = judge_screen_speed(기록)

    assert 공고_상세 == {
        "screen": "auction",
        "label": "공고 상세",
        "reason": "no-sample",
    }
    assert [v.key for v in 위반] == [
        "screen-speed:unmeasured-auction",
        "screen-speed:unmeasured-home",
        "screen-speed:unmeasured-work",
    ]
    문구 = format_message("prod", 위반)
    assert "새 버전의 공고 상세 화면 속도를 재지 못했습니다" in 문구
    assert "새 버전의 홈 화면에서 칸을 펼치는 속도를 재지 못했습니다" in 문구
    assert "고객 화면이 느리다는 뜻은 아닙니다" in 문구
    assert "걸립니다" not in 문구


def test_알림에는_화면과_이번_값과_기준과_느린_API와_두_버전이_있다() -> None:
    문구 = format_message("prod", judge_screen_speed(_기록()))

    assert "새 버전에서 홈 화면을 처음 여는 데 1.8초 걸립니다" in 문구
    assert "느려지기 전 다섯 버전은 1.0초였습니다" in 문구
    assert "버전 build-9 → feedbee" in 문구
    assert "느린 API=/api/v1/me/home 420ms" in 문구
    assert "대응: docs/operations/speed-probe.md" in 문구


def test_비교할_기준이_없어도_예산을_넘은_화면은_알린다() -> None:
    기록 = _기록()
    기록["rounds"][-1]["measures"][0]["baselineMilliseconds"] = None
    기록["rounds"][-1]["unmeasured"] = []

    [위반] = judge_screen_speed(기록)

    assert 위반.explanation is not None
    assert "다섯 버전" not in 위반.explanation.what


def test_기록만_하는_회차는_느리거나_재지_못했어도_알리지_않는다() -> None:
    기록 = _기록()
    기록["rounds"][-1]["recordOnly"] = True

    assert judge_screen_speed(기록) == []


def test_다음_버전이_느리지_않고_모두_쟀으면_위반이_사라진다() -> None:
    기록 = _기록()
    다음 = copy.deepcopy(기록["rounds"][-1])
    다음["measures"][0]["verdict"] = "steady"
    다음["unmeasured"] = []
    기록["rounds"].append(다음)

    assert judge_screen_speed(기록) == []


def test_의심한_화면을_아직_다시_재지_않은_회차는_건너뛰고_그_앞_회차의_위반을_유지한다() -> None:
    # 새 버전의 첫 측정이 끝난 뒤 다시 잴 때까지 감시가 여러 번 돈다. 그사이 위반을 지우면 느린 화면이 풀렸다가 다시 알려진다.
    기록 = _기록()
    앞선_위반 = judge_screen_speed(기록)
    for _ in range(2):
        다음 = copy.deepcopy(기록["rounds"][-1])
        다음["build"] = "c0ffee0"
        다음["measures"][0]["verdict"] = "suspect"
        다음["measures"][0].pop("recheck", None)
        다음["unmeasured"] = []
        기록["rounds"].append(다음)

        assert judge_screen_speed(기록) == 앞선_위반


def test_의심한_화면을_아직_다시_재지_않은_회차뿐이면_위반이_없다() -> None:
    기록 = _기록()
    기록["rounds"] = 기록["rounds"][-1:]
    기록["rounds"][0]["measures"][0]["verdict"] = "suspect"
    del 기록["rounds"][0]["measures"][0]["recheck"]

    assert judge_screen_speed(기록) == []


def test_아직_잰_적이_없으면_위반이_없다() -> None:
    assert evaluate_screen_speed(lambda: None) == []


def test_결과_파일을_읽지_못하거나_판이_다르면_평가하지_못했다고_알린다() -> None:
    def 깨지는_읽기() -> dict[str, Any]:
        raise PermissionError("403")

    for 읽기 in (깨지는_읽기, lambda: {**_기록(), "schemaVersion": 2}, dict):
        [위반] = evaluate_screen_speed(읽기)
        assert 위반.key == "screen-speed:check-failed"
        assert 위반.explanation is not None
