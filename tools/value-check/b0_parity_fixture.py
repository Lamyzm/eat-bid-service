"""모듈 책임: dataplane B0(`value_check.replay.b0_pick`)와 서버 B0(`pickMarketMultiples` 한 장)가 같은 칸을 고르는지 볼 합성 시장과 정답을 만든다.

업체 하나(1번)가 석 달 동안 80건에 넣은 합성 공고다. 정답은 dataplane 계산으로 내고, 서버 시험과 dataplane 시험이 각자 같은 정답을 내는지
본다 — 둘 중 하나라도 계산식이 바뀌면 둘 중 한 시험이 깨진다. 격자 칸과 정확히 같은 투찰은 넣지 않는다(같은 값의 처리는 이 대조의 몫이
아니다). 손으로 고치지 않고 이 도구로 다시 만든다:

  uv run --project apps/dataplane python tools/value-check/b0_parity_fixture.py
"""

from __future__ import annotations

import json
import sys
from decimal import Decimal
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "apps" / "dataplane" / "src"))

from eatbid.learned_pick.market import AuctionInput, BidInput, PastMarket
from eatbid.value_check.replay import b0_pick

FIRM = 1
AWARD_MONTH = 2026 * 12 + 9  # 2026-10. 기억은 2026-07~09다.
OUT = Path(__file__).resolve().parent / "b0-parity.json"


def auction(attempt: int, month: int) -> AuctionInput:
    return AuctionInput(
        attempt_id=attempt,
        revision_id=attempt,
        month_index=month,
        floor_rate_percent=90,
        base_amount=Decimal(10000000),
        purchaser_organization_id=-1,
        announced_kst=None,
        deadline_kst=None,
        opened_kst=None,
        codes={},
        has_category_label=False,
    )


def value_text(rng: np.random.Generator) -> str:
    while True:
        value = round(float(rng.normal(0.9990, 0.0045)), 8)
        if round(value * 10000) / 10000 != value:
            return f"{value:.8f}"


def main() -> None:
    rng = np.random.default_rng(20261210)
    rounds: list[dict[str, object]] = []
    inputs: list[AuctionInput] = []
    bids: list[BidInput] = []
    for attempt in range(1, 81):
        month = AWARD_MONTH - 3 + (attempt - 1) % 3
        competitors = [value_text(rng) for _ in range(int(rng.integers(6, 20)))]
        own = value_text(rng)
        rounds.append({"month_index": month, "firm": own, "competitors": competitors})
        inputs.append(auction(attempt, month))
        bids.append(BidInput(attempt, FIRM, Decimal(own)))
        for party, text in enumerate(competitors, start=2):
            bids.append(BidInput(attempt, party, Decimal(text)))
    market = PastMarket(inputs, bids)
    multiple = b0_pick(market, FIRM, AWARD_MONTH)
    if multiple is None:
        raise SystemExit("합성 시장이 문턱(70건)보다 작다")
    document = {
        "note": "손으로 고치지 않는다. tools/value-check/b0_parity_fixture.py가 dataplane B0로 정답을 함께 낸 합성 공고다.",
        "firm": FIRM,
        "award_month_index": AWARD_MONTH,
        "rounds": rounds,
        "expected": {"multiple": f"{multiple // 10000}.{multiple % 10000:04d}"},
    }
    OUT.write_text(
        json.dumps(document, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(document["expected"])


if __name__ == "__main__":
    main()
