"""모듈 책임: 업체 하나가 실제로 넣은 지난 공고들에서 모델 값과 실제 값의 기대 낙찰·재생 낙찰·금액과 그 차이의 95% 운 구간을 계산한다.

재생은 "다른 업체 투찰을 그대로 두고 그 업체 자리에 다른 값을 넣어 본 과거"다(ADR 0090 결정 6). 공고 하나에서 값 x(하한 기준 배수, 예정 ÷
기초와 같은 축)가 낙찰하는 것은 예정가격 비율 p가 (x보다 엄격히 낮은 경쟁 투찰 중 가장 높은 값, x] 안에 뽑힐 때다 — 하한 이상 최저가가
낙찰한다는 규칙을 이 축으로 옮긴 것이고, 서버 `market-position-pick.ts`·연구 채점대와 같은 정의다.

- 기대 낙찰: 예정가격 분포 F 위의 낙찰 확률 F(x) − F(아래 경쟁 최댓값)의 합이다.
- 재생 낙찰: 실제 개찰된 예정가격 비율 p 하나로 다시 굴린 낙찰 수다.
- 금액: 값 x로 낸 투찰 금액에 낙찰 확률(또는 재생 낙찰)을 곱한 합이다.
- 모델 값은 eaT 칸에 실제로 들어가는 금액으로 견준다(#1061): 서버처럼 `올림(기초 × 하한율 × 배수)` 원을 내고, 그 금액을 다시 이 축으로
  옮긴 값이 낙찰 판정·확률·금액의 x다. 올림 폭은 1원 미만이라 예정가격이나 경쟁 금액이 그 틈에 걸릴 때만 판정이 갈린다. 업체 실제 값은
  이미 eaT에 들어간 투찰에서 왔으므로 그대로 쓴다.
- 운 구간: 모델 값과 실제 값은 같은 예정가격 추첨 아래 함께 움직이므로 공고마다 (모델 낙찰 − 실제 낙찰)의 분산을 두 구간의 겹침으로
  정확히 잰다. 공고끼리는 서로 다른 추첨이라 분산을 더하고, 차이 ± 1.96 × 표준편차를 95% 구간으로 둔다(#465 Q6의 "운 구간").

업체가 한 공고에 투찰을 둘 이상 냈으면 가장 낮은 값을 그 업체의 실제 값으로 본다 — 둘째 줄은 같은 업체의 자리라 경쟁에서는 빠진다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from decimal import ROUND_CEILING, Decimal

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.curves import pair_curves_for_firm
from eatbid.learned_pick.grid import (
    FLOOR_RATE_PERCENT,
    GRID,
    MINIMUM_ROUNDS,
    WINDOW_MONTHS,
    cumulative,
)
from eatbid.learned_pick.market import PastMarket
from eatbid.learned_pick.tickets import TICKET_RULE_VERSION

# 정규분포 양쪽 2.5% 점이다.
Z_95 = 1.959963984540054
_Z_95_DECIMAL = Decimal("1.959963984540054")
_FLOOR_SHARE = Decimal(FLOOR_RATE_PERCENT) / 100
# 재생 규칙의 판이다. 재생·구간·금액 계산이나 모델 목록을 바꾸면 올린다(vcr2: V6 추가, 업체 키 / vcr3: 모델 값을 eaT 올림 금액으로 견줌, #1061
# / vcr4: 공고마다의 재생 값을 함께 씀, ADR 0128). 성적 줄마다 계산한 판이 남고, 판이 다른 업체는 다시 매긴다(`pending._due`) — 판을 올리면
# 옛 판의 업체 성적이 배포 뒤 예약 회차마다 한 업체씩 다시 계산된다.
# vcr5: K2 공고 줄에 값 목록을 함께 씀, ADR 0148 결정 9. 목록 규칙의 버전을 뒤에 붙인다. 앞으로 넣을 공고의 목록 규칙이 바뀌었는데 지난 공고의
# 목록이 옛 규칙으로 남는 일이 없게 하려는 것이다.
REPLAY_RULE_VERSION = f"vcr5{TICKET_RULE_VERSION}"
_ZERO = Decimal(0)


@dataclass(frozen=True, slots=True)
class RoundOutcome:
    """공고 하나에서 값 하나의 낙찰 확률·재생 낙찰·투찰 금액이다.

    확률은 예정가격 분포 F의 근사 적분이라 실수다. 금액은 원 단위 Decimal이다(적재할 때 소수 둘째 자리로 고정한다).
    """

    probability: float
    won: bool
    amount: Decimal
    # 이 값 아래의 가장 높은 경쟁 투찰(없으면 None)이다. 두 값의 낙찰이 함께 일어날 확률을 잴 때 쓴다.
    lower: float | None
    value: float


@dataclass(frozen=True, slots=True)
class ReplayRound:
    """재생할 공고 하나의 재료다. 경쟁 투찰은 그 업체 줄을 뺀 나머지다.

    투찰 배수는 연구·서버 계산과 같은 하한 기준 배수 실수다. 예정 ÷ 기초는 core의 두 금액으로 만든 Decimal이고 실수 배수와
    정확히 견준다(Python의 Decimal·float 비교는 반올림 없이 값으로 비교한다).
    """

    attempt_id: int
    competitors: npt.NDArray[np.float64]
    firm_value: float
    planned_ratio: Decimal
    base_amount: Decimal


@dataclass(frozen=True, slots=True)
class ComparisonScore:
    """한 달 한 모델의 숫자다. 실제 값 숫자는 같은 공고 집합에서 낸 것이다."""

    auction_count: int
    expected_wins: float
    replay_wins: int
    expected_amount: Decimal
    replay_amount: Decimal
    actual_expected_wins: float
    actual_replay_wins: int
    actual_expected_amount: Decimal
    actual_replay_amount: Decimal
    wins_difference_low: float
    wins_difference_high: float
    amount_difference_low: Decimal
    amount_difference_high: Decimal


@dataclass(frozen=True, slots=True)
class ActualScore:
    """모델 값이 없는 달에도 남기는 실제 값의 숫자다."""

    auction_count: int
    expected_wins: float
    replay_wins: int
    expected_amount: Decimal
    replay_amount: Decimal


def _cdf(value: float) -> float:
    return float(cumulative(np.array([value], dtype=np.float64))[0])


def _share(probability: float) -> Decimal:
    """확률을 금액에 곱하려고 Decimal로 옮긴다. 실수의 이진 값을 그대로 옮기므로 반올림이 끼지 않는다."""
    return Decimal(probability)


def bid_amount(base_amount: Decimal, value: float) -> Decimal:
    """하한 기준 배수 값으로 낸 투찰 금액(원)이다. 기초금액 × 하한율 × 값."""
    return base_amount * _FLOOR_SHARE * Decimal(value)


def eat_bid(base_amount: Decimal, value: float) -> tuple[Decimal, Decimal]:
    """모델 값(0.0001 단위 배수)으로 eaT 칸에 들어갈 금액과 그 금액의 이 축 값이다.

    금액은 서버 `positionBaseRelativeRate`·금액 계산처럼 `올림(기초 × 하한율 × 배수)` 원이다. 실수 값은 배수 ÷ 10000이므로 정수 배수로
    되돌린 뒤 Decimal로 곱한다 — 실수를 그대로 Decimal로 옮기면 이진 오차가 올림 경계를 넘겨 1원이 틀어진다.
    """
    multiple = Decimal(round(value * 10000))
    share = base_amount * _FLOOR_SHARE
    amount = (share * multiple / 10000).to_integral_value(rounding=ROUND_CEILING)
    return amount, amount / share


def outcome_of(
    round_: ReplayRound, value: float, *, eat_amount: bool = False
) -> RoundOutcome:
    """값 하나의 결과다. `eat_amount`면 모델 값을 eaT에 들어갈 올림 금액으로 바꿔 견준다(#1061). 업체 실제 값은 바꾸지 않는다."""
    if eat_amount:
        amount, exact = eat_bid(round_.base_amount, value)
        point = float(exact)
    else:
        amount, exact, point = (
            bid_amount(round_.base_amount, value),
            Decimal(value),
            value,
        )
    competitors = round_.competitors
    below = competitors[competitors < point]
    lower = float(below.max()) if len(below) else None
    floor_cdf = 0.0 if lower is None else _cdf(lower)
    probability = _cdf(point) - floor_cdf
    p = round_.planned_ratio
    won = p <= exact and (lower is None or lower < p)
    return RoundOutcome(
        probability=probability,
        won=won,
        amount=amount,
        lower=lower,
        value=point,
    )


def joint_probability(left: RoundOutcome, right: RoundOutcome) -> float:
    """같은 추첨에서 두 값이 모두 낙찰하는 확률이다. 두 낙찰 구간 (아래, 값]의 겹침을 F로 잰다."""
    top = min(left.value, right.value)
    bottoms = [b for b in (left.lower, right.lower) if b is not None]
    bottom_cdf = _cdf(max(bottoms)) if bottoms else 0.0
    return max(0.0, _cdf(top) - bottom_cdf)


def actual_score(rounds: Sequence[ReplayRound]) -> ActualScore:
    outcomes = [outcome_of(r, r.firm_value) for r in rounds]
    return ActualScore(
        auction_count=len(rounds),
        expected_wins=sum(o.probability for o in outcomes),
        replay_wins=sum(1 for o in outcomes if o.won),
        expected_amount=sum(
            (_share(o.probability) * o.amount for o in outcomes), _ZERO
        ),
        replay_amount=sum((o.amount for o in outcomes if o.won), _ZERO),
    )


def compare(rounds: Sequence[ReplayRound], values: Sequence[float]) -> ComparisonScore:
    """공고마다 모델 값 `values[i]`를 실제 값과 견준다."""
    if len(rounds) != len(values):
        raise ValueError("공고 수와 모델 값 수가 다르다")
    expected = actual_expected = wins_variance = 0.0
    replay = actual_replay = 0
    expected_amount = replay_amount = _ZERO
    actual_amount = actual_replay_amount = amount_variance = _ZERO
    for round_, value in zip(rounds, values, strict=True):
        model = outcome_of(round_, value, eat_amount=True)
        actual = outcome_of(round_, round_.firm_value)
        both = joint_probability(model, actual)
        q_model, q_actual, q_both = (
            _share(model.probability),
            _share(actual.probability),
            _share(both),
        )
        expected += model.probability
        replay += 1 if model.won else 0
        expected_amount += q_model * model.amount
        replay_amount += model.amount if model.won else _ZERO
        actual_expected += actual.probability
        actual_replay += 1 if actual.won else 0
        actual_amount += q_actual * actual.amount
        actual_replay_amount += actual.amount if actual.won else _ZERO
        # (W_m − W_a)의 분산 = E[(W_m − W_a)²] − (q_m − q_a)², E[…] = q_m + q_a − 2·겹침.
        difference = model.probability - actual.probability
        wins_variance += max(
            0.0, model.probability + actual.probability - 2 * both - difference**2
        )
        # 금액도 같다: E[(A_m W_m − A_a W_a)²] = A_m² q_m + A_a² q_a − 2 A_m A_a 겹침.
        second = (
            model.amount**2 * q_model
            + actual.amount**2 * q_actual
            - 2 * model.amount * actual.amount * q_both
        )
        mean = model.amount * q_model - actual.amount * q_actual
        amount_variance += max(_ZERO, second - mean**2)
    wins_half = Z_95 * float(np.sqrt(wins_variance))
    amount_half = _Z_95_DECIMAL * amount_variance.sqrt()
    wins_difference = expected - actual_expected
    amount_difference = expected_amount - actual_amount
    return ComparisonScore(
        auction_count=len(rounds),
        expected_wins=expected,
        replay_wins=replay,
        expected_amount=expected_amount,
        replay_amount=replay_amount,
        actual_expected_wins=actual_expected,
        actual_replay_wins=actual_replay,
        actual_expected_amount=actual_amount,
        actual_replay_amount=actual_replay_amount,
        wins_difference_low=wins_difference - wins_half,
        wins_difference_high=wins_difference + wins_half,
        amount_difference_low=amount_difference - amount_half,
        amount_difference_high=amount_difference + amount_half,
    )


def b0_memory_rows(
    market: PastMarket, firm: int, month_index: int
) -> npt.NDArray[np.int64]:
    """B0 기억: 개찰 달 M의 앞 석 달에 업체가 넣은 하한 90% 공고다(서버 `marketPickWindowOf`와 같은 창)."""
    return market.firm_rounds(firm, range(month_index - WINDOW_MONTHS, month_index))


def b0_multiple(curves: npt.NDArray[np.float64]) -> int | None:
    """업체를 뺀 자리 곡선들의 합이 가장 큰 칸(같으면 낮은 배수)이다. 서버 `pickMarketMultiples`의 한 장과 같은 규칙이다.

    공고 수가 문턱(70)보다 적으면 None이다(서버 `market-rounds-below-minimum`). 합은 공고 순서대로 더한다 — 서버가 공고마다 차례로
    더하므로 numpy의 짝 합산을 쓰면 거의 같은 두 칸에서 마지막 비트가 갈릴 수 있다.
    """
    if len(curves) < MINIMUM_ROUNDS:
        return None
    total = np.zeros(curves.shape[1], dtype=np.float64)
    for row in curves:
        total = total + row
    return int(GRID[int(np.argmax(total))])


def b0_pick(market: PastMarket, firm: int, month_index: int) -> int | None:
    rows = b0_memory_rows(market, firm, month_index)
    return b0_multiple(pair_curves_for_firm(market, firm, rows))


def replay_rounds(
    market: PastMarket,
    firm: int,
    rows: npt.NDArray[np.int64],
    planned_ratios: dict[int, Decimal],
    base_amounts: dict[int, Decimal],
) -> list[ReplayRound]:
    """시장 칸 번호들을 재생 재료로 바꾼다. 업체 줄이 없는 공고나 예정가격 비율을 모르는 공고는 재생할 수 없어 멈춘다."""
    attempts = market.int_column("attempt_id")
    starts = market.int_column("bid_start")
    ends = market.int_column("bid_end")
    party = np.asarray(market.bids["party"], dtype=np.int64)
    values = np.asarray(market.bids["value"], dtype=np.float64)
    out: list[ReplayRound] = []
    for row in rows.tolist():
        span = slice(int(starts[row]), int(ends[row]))
        own = party[span] == firm
        if not own.any():
            raise ValueError(f"공고 {attempts[row]}에 업체 {firm}의 투찰이 없다")
        attempt = int(attempts[row])
        if attempt not in planned_ratios or attempt not in base_amounts:
            raise ValueError(f"공고 {attempt}의 예정가격 비율 또는 기초금액을 모른다")
        out.append(
            ReplayRound(
                attempt_id=attempt,
                competitors=values[span][~own],
                firm_value=float(values[span][own].min()),
                planned_ratio=planned_ratios[attempt],
                base_amount=base_amounts[attempt],
            )
        )
    return out
