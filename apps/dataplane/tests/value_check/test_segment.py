"""재생 성적의 V6가 서버 V6와 같은 실험실 fixture에서 같은 배수를 고르는지 본다(ADR 0122·0123)."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path
from typing import Any

import numpy as np

from eatbid.learned_pick.market import AuctionInput, BidInput, PastMarket
from eatbid.value_check.segment import (
    UNKNOWN_BASE_BAND,
    base_bands,
    competitor_curves,
    participant_bands,
    segment_multiples,
)

LAB = (
    Path(__file__).resolve().parents[4]
    / "apps/server/src/modules/procurement/domain/__fixtures__/segment-position-pick-lab.json"
)
FIRM = 1


def _auction(attempt: int) -> AuctionInput:
    return AuctionInput(
        attempt_id=attempt,
        revision_id=attempt,
        month_index=0,
        floor_rate_percent=90,
        base_amount=None,
        purchaser_organization_id=1,
        announced_kst=None,
        deadline_kst=None,
        opened_kst=None,
        codes={},
        has_category_label=False,
    )


def _expected(traits: dict[str, Any], tables: dict[str, Any]) -> float:
    """서버 `expectedParticipantsOf`·실험실 표와 같은 차례(기관 → 참가제한지역 → 공고지역 → 전체, 5건)."""
    for name in ("organization", "eligibilityArea", "location"):
        group = tables[name].get(traits[name])
        if group is not None and group[1] >= 5:
            return float(group[0] / group[1])
    bids, rounds = tables["global"]
    return float(bids / rounds)


def _amounts(rows: list[dict[str, Any]]) -> np.ndarray:
    return np.array(
        [np.nan if r["baseAmount"] is None else float(r["baseAmount"]) for r in rows]
    )


def test_실험실_동결본과_해들_도란_403공고의_배수가_모두_같다() -> None:
    lab = json.loads(LAB.read_text(encoding="utf-8"))
    assert lab["source"]["code_hash"] == "203321d8d98053f8"
    tables: dict[str, Any] = {
        name: {key: (bids, rounds) for key, bids, rounds in lab["participation"][name]}
        for name in ("organization", "eligibilityArea", "location")
    }
    tables["global"] = tuple(lab["participation"]["global"])
    targets = lab["targets"]
    target_base = base_bands(_amounts(targets))
    target_participants = participant_bands([_expected(t, tables) for t in targets])
    compared = 0
    for firm in lab["firms"]:
        rounds = firm["rounds"]
        auctions = [_auction(i) for i in range(1, len(rounds) + 1)]
        # 업체 자기 투찰도 한 줄씩 넣는다. V6 곡선은 업체 줄을 지운 뒤 더하므로 결과가 달라지면 안 된다.
        bids = [
            BidInput(attempt_id=i, supplier_party_id=None, floor_relative=Decimal(v))
            for i, r in enumerate(rounds, start=1)
            for v in r["competitorRatios"]
        ] + [
            BidInput(
                attempt_id=i, supplier_party_id=FIRM, floor_relative=Decimal("0.99")
            )
            for i in range(1, len(rounds) + 1)
        ]
        market = PastMarket(auctions, bids)
        curves = competitor_curves(market, FIRM, np.arange(len(rounds), dtype=np.int64))
        picked = segment_multiples(
            curves,
            base_bands(_amounts(rounds)),
            participant_bands([_expected(r, tables) for r in rounds]),
            target_base,
            target_participants,
        )
        assert [int(v) for v in picked] == firm["multiples"]
        compared += len(picked)
    assert compared == 806


def test_기초금액_경계_값은_위_대역이고_모르는_금액은_따로_모인다() -> None:
    bands = base_bands([1_999_999.99, 2_000_000.0, 20_000_000.0, np.nan])
    assert bands.tolist() == [0, 1, 5, UNKNOWN_BASE_BAND]
    assert participant_bands([4.99, 5.0, 100.0]).tolist() == [0, 1, 5]


def test_칸에_공고가_없으면_대역_평균_대역에도_없으면_업체_평균을_따른다() -> None:
    size = 241
    low = np.zeros(size)
    low[10] = 1.0
    high = np.zeros(size)
    high[200] = 1.0
    curves = np.vstack([low] * 40 + [high] * 60)
    past_base = np.array([0] * 40 + [3] * 60)
    past_participants = np.zeros(100, dtype=np.int64)
    picked = segment_multiples(
        curves,
        past_base,
        past_participants,
        np.array([0, 3, 5]),
        np.array([0, 0, 0]),
    )
    # 대역 0은 자기 공고(칸 10)가, 대역 3은 칸 200이, 공고가 없는 대역 5는 업체 평균(60건인 칸 200)이 이긴다.
    assert picked.tolist() == [9810, 10000, 10000]
