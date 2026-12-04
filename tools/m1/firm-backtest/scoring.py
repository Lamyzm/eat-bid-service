"""모듈 책임: 공고·투찰 행으로 업체(또는 같은 집 두 업체)마다 달마다 "직전 창으로 고른 맞춤 값을 그달에 넣었다면"의 결과·운 기대·안 된 이유를 계산한다.

채점은 표본 밖이다. 값은 채점하는 달 앞의 창으로만 고르고 그달 공고로만 센다. 업체 하나를 채점할 때는 그 업체만 등록한
계정으로 본다(한 장). 같은 집 두 업체는 서버처럼 두 장을 고르고 어느 한 장이라도 최저 유효면 집의 낙찰로 센다.
"""
from __future__ import annotations

import csv
from dataclasses import dataclass, field
from pathlib import Path
from statistics import median

from market_pick import Distribution, Method, multiple_text, pick

KINDS = ("딴다", "밀림", "미달")
NEIGHBOR_BAND_PP = 0.3  # "바로 아래 자리"로 볼 기초 대비 %p 폭


@dataclass
class Round:
    attempt_id: int
    month: str  # 개찰 KST 연월
    planned_ratio: float  # 예정가격 ÷ 기초금액
    bids: list[tuple[int, float]] = field(default_factory=list)  # (업체, 하한 기준 배수)


def load_rows(path: Path) -> tuple[list[Round], dict[int, str]]:
    rounds: dict[int, Round] = {}
    labels: dict[int, str] = {}
    with path.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            attempt = int(row["auction_attempt_id"])
            item = rounds.get(attempt) or rounds.setdefault(
                attempt, Round(attempt, row["month"], float(row["planned_ratio"])))
            party = int(row["supplier_party_id"])
            item.bids.append((party, float(row["floor_relative"])))
            if row.get("supplier_label"):
                labels[party] = row["supplier_label"]
    return [rounds[key] for key in sorted(rounds)], labels


def shift_month(month: str, delta: int) -> str:
    year, mon = map(int, month.split("-"))
    index = year * 12 + (mon - 1) + delta
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def month_range(first: str, last: str) -> list[str]:
    months, current = [], first
    while current <= last:
        months.append(current)
        current = shift_month(current, 1)
    return months


def market(rounds: list[Round], parties: set[int], months: set[str]) -> list[Round]:
    """서버 `marketRoundQuery`처럼 창 안에서 우리 업체가 넣은 공고만 고른다(입력은 공고 번호 순)."""
    return [r for r in rounds if r.month in months and any(p in parties for p, _ in r.bids)]


def competitors(round_: Round, excluded: set[int]) -> list[tuple[int, float]]:
    return [(p, x) for p, x in round_.bids if p not in excluded]


def outcome(value: float, planned_ratio: float, others: list[tuple[int, float]], floor: float) -> tuple[str, float, int | None]:
    """(결과, 기초 대비 %p 거리, 이긴 업체). 미달 거리는 하한선까지, 밀림 차이는 최저 유효 경쟁까지다."""
    if value < planned_ratio:
        return "미달", (planned_ratio - value) * floor, None
    valid = [(x, p) for p, x in others if x >= planned_ratio]
    if not valid or value < min(valid)[0]:
        return "딴다", 0.0, None
    lowest, winner = min(valid)
    return "밀림", (value - lowest) * floor, winner


def seat_width(value: float, others: list[tuple[int, float]], distribution: Distribution) -> float:
    """예정가격 추첨만 운에 맡겼을 때 그 값의 낙찰 확률 F(x) − F(바로 아래 경쟁)."""
    below = [x for _, x in others if x < value]
    return distribution.cumulative_at(value) - (distribution.cumulative_at(max(below)) if below else 0.0)


def neighbors(value: float, others: list[tuple[int, float]], floor: float) -> list[int]:
    band = NEIGHBOR_BAND_PP / floor
    return [p for p, x in others if value - band <= x < value]


def _summary(values: list[float]) -> float | None:
    return round(median(values), 3) if values else None


def score_firm(rounds: list[Round], firm: int, target: str, method: Method, distribution: Distribution) -> dict:
    floor = float(method.floor_rate)
    window = {shift_month(target, -k) for k in range(1, method.window_months + 1)}
    basis = market(rounds, {firm}, window)
    bids = [r for r in rounds if r.month == target and any(p == firm for p, _ in r.bids)]
    record: dict = {"month": target, "basis_rounds": len(basis), "bids": len(bids),
                    "actual": dict.fromkeys(KINDS, 0), "luck": round(sum(1 / len(r.bids) for r in bids), 2)}
    for r in bids:
        mine = next(x for p, x in r.bids if p == firm)
        record["actual"][outcome(mine, r.planned_ratio, competitors(r, {firm}), floor)[0]] += 1
    if len(basis) < method.minimum_rounds:
        record.update(value_pct=None, closed="market-rounds-below-minimum")
        return record
    chosen = pick([[x for _, x in competitors(r, {firm})] for r in basis], 1, method, distribution)
    value = float(chosen.multiples[0])
    model, miss, push, seat_target, crowd = dict.fromkeys(KINDS, 0), [], [], 0.0, {}
    for r in bids:
        others = competitors(r, {firm})
        kind, gap, _ = outcome(value, r.planned_ratio, others, floor)
        model[kind] += 1
        (miss if kind == "미달" else push if kind == "밀림" else []).append(gap)
        seat_target += seat_width(value, others, distribution)
        for party in neighbors(value, others, floor):
            crowd[party] = crowd.get(party, 0) + 1
    basis_crowd = sum(len(neighbors(value, competitors(r, {firm}), floor)) for r in basis)
    record.update(
        multiple=chosen.multiples[0], value_pct=round(value * floor, 3), model=model,
        in_sample_expected_per_month=round(chosen.in_sample_expected_wins / method.window_months, 2),
        realized_expected=round(seat_target, 2),
        miss_gap_median_pp=_summary(miss), push_gap_median_pp=_summary(push),
        neighbors_per_round_target=round(sum(crowd.values()) / len(bids), 2) if bids else None,
        neighbors_per_round_basis=round(basis_crowd / len(basis), 2),
        neighbors_top=sorted(crowd.items(), key=lambda item: -item[1])[:3],
    )
    return record


def _household_win(tickets: dict[int, float], others: list[tuple[int, float]], planned_ratio: float) -> bool:
    valid = [(x, p) for p, x in others if x >= planned_ratio] + [(x, p) for p, x in tickets.items() if x >= planned_ratio]
    return bool(valid) and min(valid)[1] in tickets


def score_household(rounds: list[Round], firms: tuple[int, int], target: str, method: Method, distribution: Distribution) -> dict:
    """firms의 앞 업체가 낮은 쪽(1번), 뒤 업체가 높은 쪽(2번)을 쓴다 — 웹이 1번 사업장에 1번 값을 주는 것과 같다."""
    party = set(firms)
    window = {shift_month(target, -k) for k in range(1, method.window_months + 1)}
    basis = market(rounds, party, window)
    auctions = [r for r in rounds if r.month == target and any(p in party for p, _ in r.bids)]
    record: dict = {"month": target, "basis_rounds": len(basis), "auctions": len(auctions),
                    "luck": round(sum(sum(p in party for p, _ in r.bids) / len(r.bids) for r in auctions), 2)}
    record["actual_wins"] = sum(
        _household_win({p: x for p, x in r.bids if p in party}, competitors(r, party), r.planned_ratio) for r in auctions)
    if len(basis) < method.minimum_rounds:
        record.update(closed="market-rounds-below-minimum")
        return record
    market_rounds = [[x for _, x in competitors(r, party)] for r in basis]
    two = pick(market_rounds, 2, method, distribution)
    one = pick(market_rounds, 1, method, distribution)
    low, high, single = float(two.multiples[0]), float(two.multiples[1]), float(one.multiples[0])
    wins, expected = 0, 0.0
    for r in auctions:
        others = competitors(r, party)
        present = [f for f in firms if any(p == f for p, _ in r.bids)]
        if len(present) == 2:
            tickets = {firms[0]: low, firms[1]: high}
            below_high = [x for _, x in others if x < high]
            floor_high = distribution.cumulative_at(max(below_high)) if below_high else 0.0
            expected += seat_width(low, others, distribution) + max(
                0.0, distribution.cumulative_at(high) - max(floor_high, distribution.cumulative_at(low)))
        else:
            tickets = {present[0]: single}
            expected += seat_width(single, others, distribution)
        wins += _household_win(tickets, others, r.planned_ratio)
    floor = float(method.floor_rate)
    record.update(
        multiples=[*two.multiples, one.multiples[0]],
        low_pct=round(low * floor, 3), high_pct=round(high * floor, 3), single_pct=round(single * floor, 3),
        model_wins=wins, realized_expected=round(expected, 2),
        in_sample_expected_per_month=round(two.in_sample_expected_wins / method.window_months, 2),
    )
    return record
