"""연구 동결 K2를 합성 시장에 돌린 정답(`tools/learned-pick/fixture.py`가 만든다)과 운영 numpy 계산을 단계마다 견준다(ADR 0076 결정 10).

비트까지 같아야 하는 것: 업체 기억 공고, 기억 곡선, 기억·대상 특징(log에서 나온 다섯은 빼고), 겹침 특징, 짝 특징, 고른 배수.
모형 예측 곡선과 고른 칸의 값만 허용 오차로 견준다 — 연구는 torch float32 BLAS로, 운영은 float64로 계산하므로 마지막 자리(1e-7 안팎)가
다를 수 있다.

log에서 나온 특징 다섯은 연구와 1 ULP까지 허용한다. 연구 정답은 Windows `np.log`(UCRT)로 만들었는데, log의 마지막 자리는 C 라이브러리와
CPU마다 다르다 — 2026-12-06 CI(ubuntu, glibc)는 기억 공고 `base_ratio`에서, 운영 이미지(Alpine, musl)는 업체 7의 `logbase`에서
연구와 어긋났다. 그래서 운영은 정확히 반올림한 log(`exact_log`)를 쓰고, UCRT·glibc·musl의 log는 모두 참값에서 1 ULP 안이라(같은 날
0.05~50 입력 60,000개 실측, 최대 1 ULP) 연구와의 차이도 1 ULP를 넘지 않는다. 대신 운영 특징 자체는 아래 지문으로 어느 플랫폼에서나
비트까지 같아야 한다.
"""

from __future__ import annotations

import hashlib
import json
from decimal import Decimal
from functools import cache
from pathlib import Path
from typing import Any

import numpy as np
import pytest

from eatbid.learned_pick.engine import LearnedPickEngine
from eatbid.learned_pick.features import target_features
from eatbid.learned_pick.market import (
    AuctionInput,
    BidInput,
    PastMarket,
    month_index_of,
    observable_columns,
)
from eatbid.learned_pick.model import (
    attention_weights,
    load_weights,
    pair_features,
    predict_curves,
)
from eatbid.learned_pick.model_import import frozen_model

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "learned_pick"
# 연구 채점대의 달 번호 0(2025-03)이다. 특징의 `month`는 차이로만 쓰이므로 견줄 때 이만큼 옮긴다.
RESEARCH_MONTH_ZERO = month_index_of("2025-03")
# torch float32 대 numpy float64. 연구 대조 도구가 실자료에서 잰 차이는 3e-7 이하였다.
CURVE_TOLERANCE = 1e-6
LOG_FEATURES = frozenset(
    {"logbase", "log_expn", "log_inrange", "base_ratio", "log_nbids"}
)
LOG_FEATURE_ULP = 1
# 운영 특징(정확히 반올림한 log 포함)의 지문이다. Windows·Alpine(musl)·CI(ubuntu)에서 같아야 한다. 특징 정의나 합성 시장을 바꾸면
# 이 값을 다시 잰다 — 연구 대조(위 시험들)가 먼저 통과해야 한다.
OUR_FEATURE_SHA256 = {
    "firm7.memory": "996791ade995a86361fd7b97de5acd9b00e0abd505de81d4feaeb112564bd5d9",
    "firm8.memory": "ffb4cff81faac6cc4d527e9b140889fde29336f254787733c6ddcc3830c680ae",
    "target": "1dbda0bc47c664d00c015a192720239a79832261974275bfb5111c835aba03ec",
}


def _auction(row: dict[str, Any]) -> AuctionInput:
    return AuctionInput(
        attempt_id=row["attempt_id"],
        revision_id=row["revision_id"],
        month_index=month_index_of(row["month"]),
        floor_rate_percent=row["floor_rate_percent"],
        base_amount=Decimal(row["base_amount"]),
        purchaser_organization_id=row["purchaser_organization_id"],
        announced_kst=row["announced_kst"],
        deadline_kst=row["deadline_kst"],
        opened_kst=row["opened_kst"],
        codes=row["codes"],
        has_category_label=row["has_category_label"],
    )


@cache
def _fixture() -> tuple[dict[str, Any], dict[str, np.ndarray]]:
    document = json.loads(
        (FIXTURE / "synthetic-market.json").read_text(encoding="utf-8")
    )
    with np.load(FIXTURE / "research-k2-expected.npz") as archive:
        arrays = {key: archive[key] for key in archive.files}
    return document, arrays


@cache
def _engine() -> tuple[LearnedPickEngine, list[AuctionInput]]:
    document, _ = _fixture()
    rounds = [_auction(row) for row in document["rounds"]]
    bids = [
        BidInput(
            attempt_id=attempt, supplier_party_id=party, floor_relative=Decimal(value)
        )
        for attempt, party, value in document["bids"]
    ]
    weights = load_weights(frozen_model("2026-12").weights)
    engine = LearnedPickEngine(
        PastMarket(rounds, bids), month_index_of(document["month"]), weights
    )
    return engine, [_auction(row) for row in document["targets"]]


def _digest(array: np.ndarray, dtype: type) -> str:
    return hashlib.sha256(
        np.ascontiguousarray(np.asarray(array, dtype=dtype)).tobytes()
    ).hexdigest()


def _features_digest(features: dict[str, np.ndarray]) -> str:
    digest = hashlib.sha256()
    for key in sorted(features):
        digest.update(key.encode("utf-8"))
        digest.update(np.ascontiguousarray(features[key]).tobytes())
    return digest.hexdigest()


def _ulp_distance(ours: np.ndarray, research: np.ndarray) -> int:
    """두 float64 배열의 칸마다 ULP 거리 중 가장 큰 값. NaN 자리와 부호가 같아야 한다."""
    a = np.asarray(ours, dtype=np.float64)
    b = np.asarray(research, dtype=np.float64)
    assert np.array_equal(np.isnan(a), np.isnan(b))
    a, b = a[~np.isnan(a)], b[~np.isnan(b)]
    assert np.array_equal(np.signbit(a), np.signbit(b))
    return int(np.abs(a.view(np.int64) - b.view(np.int64)).max(initial=0))


def _same_feature(key: str, ours: np.ndarray, research: np.ndarray) -> None:
    if key == "month":
        ours = np.asarray(ours) - RESEARCH_MONTH_ZERO
    assert (
        np.asarray(ours).dtype.kind == np.asarray(research).dtype.kind or key == "month"
    ), key
    if key in LOG_FEATURES:
        distance = _ulp_distance(ours, research)
        assert distance <= LOG_FEATURE_ULP, f"{key}: {distance} ULP"
        return
    assert np.array_equal(np.asarray(ours), np.asarray(research)), key


def test_합성_시장의_정답은_기억_70건_넘는_업체_둘과_못_넘는_업체_하나를_담는다() -> (
    None
):
    document, _ = _fixture()
    firms = document["expected"]["firms"]
    assert firms["9"]["memory"] is None
    assert firms["7"]["memory"] >= 70 and firms["8"]["memory"] >= 70
    # 고른 칸이 실수 오차로 갈릴 만큼 가까운 공고가 정답에 없어야 배수 비교가 뜻을 갖는다.
    assert (
        min(firms["7"]["smallest_margin"], firms["8"]["smallest_margin"])
        > 10 * CURVE_TOLERANCE
    )


@pytest.mark.parametrize("firm", [7, 8])
def test_업체_기억_공고와_기억_곡선은_연구와_비트까지_같다(firm: int) -> None:
    document, arrays = _fixture()
    engine, _ = _engine()
    memory = engine.firm_memory(firm)
    assert memory is not None
    attempts = np.asarray(engine.market.rounds["attempt_id"])[memory.rows]
    assert attempts.tolist() == arrays[f"firm{firm}.memory_attempt_id"].tolist()
    assert (
        _digest(memory.curves, np.float64)
        == document["expected"]["sha256"][f"firm{firm}.curves"]
    )
    for key, value in memory.features.items():
        _same_feature(key, value, arrays[f"firm{firm}.memory.{key}"])


def test_운영_특징은_CPU와_C_라이브러리에_상관없이_비트까지_같다() -> None:
    engine, targets = _engine()
    digests = {
        f"firm{firm}.memory": _features_digest(memory.features)
        for firm in (7, 8)
        if (memory := engine.firm_memory(firm)) is not None
    }
    digests["target"] = _features_digest(
        target_features(engine.market, engine.month_index, observable_columns(targets))
    )
    assert digests == OUR_FEATURE_SHA256


def test_기억_70건_미만_업체는_값을_내지_않는다() -> None:
    engine, targets = _engine()
    assert engine.pick(9, targets) is None


def test_대상_공고_특징은_연구와_같다() -> None:
    _, arrays = _fixture()
    engine, targets = _engine()
    features = target_features(
        engine.market, engine.month_index, observable_columns(targets)
    )
    expected_keys = {
        key.split(".", 1)[1] for key in arrays if key.startswith("target.")
    }
    assert set(features) == expected_keys
    for key, value in features.items():
        _same_feature(key, value, arrays[f"target.{key}"])


@pytest.mark.parametrize("firm", [7, 8])
def test_겹침_특징_짝_특징은_비트까지_같고_예측_곡선은_허용_오차_안이다(
    firm: int,
) -> None:
    document, arrays = _fixture()
    engine, targets = _engine()
    memory = engine.firm_memory(firm)
    assert memory is not None
    target = target_features(
        engine.market, engine.month_index, observable_columns(targets)
    )
    extra = engine.overlap_index().features(
        firm,
        np.asarray(target["org"], dtype=np.int64),
        np.asarray(target["area"], dtype=np.int64),
        memory.rows,
    )
    digests = document["expected"]["sha256"]
    assert _digest(extra, np.float32) == digests[f"firm{firm}.overlap"]
    pairs = pair_features(target, memory.features, len(memory.curves), extra)
    assert pairs.dtype == np.float32
    assert _digest(pairs, np.float32) == digests[f"firm{firm}.pairs"]
    predicted = predict_curves(attention_weights(engine.weights, pairs), memory.curves)
    assert np.max(np.abs(predicted - arrays[f"firm{firm}.predicted"])) < CURVE_TOLERANCE


@pytest.mark.parametrize("firm", [7, 8])
def test_고른_배수는_연구와_공고마다_같다(firm: int) -> None:
    _, arrays = _fixture()
    engine, targets = _engine()
    picks = engine.pick(firm, targets)
    assert picks is not None
    assert [pick.attempt_id for pick in picks] == [
        target.attempt_id for target in targets
    ]
    assert [pick.multiple for pick in picks] == arrays[f"firm{firm}.multiples"].tolist()
    seat_values = np.array([pick.seat_value for pick in picks])
    assert (
        np.max(np.abs(seat_values - arrays[f"firm{firm}.seat_values"]))
        < CURVE_TOLERANCE
    )


def test_대상_공고를_나눠_계산해도_같은_배수가_나온다() -> None:
    engine, targets = _engine()
    whole = engine.pick(7, targets)
    halves = (engine.pick(7, targets[:13]) or []) + (engine.pick(7, targets[13:]) or [])
    reversed_order = engine.pick(7, list(reversed(targets))) or []
    assert whole is not None
    assert [pick.multiple for pick in whole] == [pick.multiple for pick in halves]
    assert [pick.multiple for pick in whole] == [
        pick.multiple for pick in reversed(reversed_order)
    ]
