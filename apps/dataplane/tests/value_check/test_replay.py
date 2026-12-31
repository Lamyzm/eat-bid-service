"""확인 대상 재생의 낙찰 판정·기대·운 구간·B0 대조·대기 줄 판정을 본다(ADR 0090 결정 6·8)."""

from __future__ import annotations

import json
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import numpy as np
import pytest

from eatbid.learned_pick.grid import cumulative
from eatbid.learned_pick.market import AuctionInput, BidInput, PastMarket
from eatbid.learned_pick.model_import import model_row
from eatbid.value_check.job import (
    in_sample,
    month_chunks,
    replay_month_range,
    score_calc_version,
    score_firm,
)
from eatbid.value_check.model_archive import archived_models
from eatbid.value_check.pending import (
    CheckState,
    CheckTarget,
    LastRun,
    ScoreTargetRow,
    first_month_of,
    pending_work,
)
from eatbid.value_check.replay import (
    REPLAY_RULE_VERSION,
    ReplayRound,
    actual_score,
    b0_pick,
    compare,
    eat_bid,
    outcome_of,
    replay_rounds,
)

PARITY = (
    Path(__file__).resolve().parents[4] / "tools" / "value-check" / "b0-parity.json"
)


def _round(competitors: list[float], firm: float, planned: str) -> ReplayRound:
    return ReplayRound(
        attempt_id=1,
        competitors=np.array(competitors, dtype=np.float64),
        firm_value=firm,
        planned_ratio=Decimal(planned),
        base_amount=Decimal(10000000),
    )


def _f(value: float) -> float:
    return float(cumulative(np.array([value]))[0])


def test_아래_경쟁_최댓값과_값_사이에_예정가격이_뽑히면_낙찰이다() -> None:
    round_ = _round([0.995, 1.002], firm=0.999, planned="0.997")
    won = outcome_of(round_, 0.999)
    assert won.won and won.lower == 0.995
    assert won.probability == pytest.approx(_f(0.999) - _f(0.995))
    # 예정가격이 아래 경쟁보다 낮으면 그 경쟁이 하한 이상 최저가다.
    assert not outcome_of(_round([0.995], 0.999, "0.994"), 0.999).won
    # 예정가격이 값보다 높으면 하한 미달이다.
    assert not outcome_of(_round([0.995], 0.999, "1.0"), 0.999).won
    # 금액은 기초 × 하한율 × 값이다. 값은 실수의 이진 값 그대로 Decimal로 옮긴다.
    value = won.value
    assert won.amount == Decimal(10000000) * Decimal("0.9") * Decimal(value)


def test_모델_값은_eaT에_들어갈_올림_금액으로_견준다() -> None:
    # 기초 1,234,567원 × 0.9 × 0.9913 = 1,101,443.64…원 → eaT 칸에는 1,101,444원이 들어간다.
    base = Decimal(1234567)
    amount, exact = eat_bid(base, 9913 / 10000)
    assert amount == Decimal(1101444)
    assert exact == amount / (base * Decimal("0.9"))
    assert exact > Decimal("0.9913")
    # 하한가가 배수 그대로와 올림 금액 사이(1원 미만 틈)에 걸린 공고다: 배수 그대로면 하한 미달, eaT 금액이면 낙찰이다.
    planned = (Decimal("0.9913") + exact) / 2
    round_ = ReplayRound(
        attempt_id=1,
        competitors=np.array([0.98], dtype=np.float64),
        firm_value=0.97,
        planned_ratio=planned,
        base_amount=base,
    )
    assert not outcome_of(round_, 0.9913).won
    model = outcome_of(round_, 0.9913, eat_amount=True)
    assert model.won and model.amount == Decimal(1101444)
    # 비교 숫자의 모델 쪽은 eaT 금액 판정이다.
    assert compare([round_], [0.9913]).replay_wins == 1


def test_모델_값과_실제_값이_같으면_차이와_운_구간이_0이다() -> None:
    rounds = [
        _round([0.995, 1.002], 0.999, "0.997"),
        _round([0.990], 0.998, "0.9995"),
    ]
    score = compare(rounds, [0.999, 0.998])
    assert score.expected_wins == pytest.approx(score.actual_expected_wins)
    assert score.replay_wins == score.actual_replay_wins == 1
    assert score.wins_difference_low == pytest.approx(0.0, abs=1e-9)
    assert score.wins_difference_high == pytest.approx(0.0, abs=1e-9)
    assert abs(score.amount_difference_high) < Decimal("0.001")


def test_두_값의_낙찰_구간이_겹치지_않으면_차이의_분산은_두_확률의_합에서_차이_제곱을_뺀_값이다() -> (
    None
):
    # 경쟁 0.996 하나: 모델 0.995는 (−∞, 0.995], 실제 0.999는 (0.996, 0.999]에서 이긴다. 겹침이 없다.
    round_ = _round([0.996], 0.999, "0.997")
    score = compare([round_], [0.995])
    q_m = _f(0.995)
    q_a = _f(0.999) - _f(0.996)
    half = 1.959963984540054 * np.sqrt(q_m + q_a - (q_m - q_a) ** 2)
    assert score.wins_difference_high - score.wins_difference_low == pytest.approx(
        2 * half
    )
    assert score.replay_wins == 0 and score.actual_replay_wins == 1


def test_공고가_없는_달은_모든_숫자가_0이다() -> None:
    actual = actual_score([])
    assert actual.auction_count == 0 and actual.replay_wins == 0
    score = compare([], [])
    assert score.wins_difference_low == score.wins_difference_high == 0.0


def _auction(attempt: int, month: int) -> AuctionInput:
    return AuctionInput(
        attempt,
        attempt,
        month,
        90,
        Decimal(10000000),
        -1,
        None,
        None,
        None,
        {},
        False,
    )


def test_재생_재료는_업체_줄을_경쟁에서_빼고_가장_낮은_자기_값을_실제_값으로_든다() -> (
    None
):
    market = PastMarket(
        [_auction(7, 100)],
        [
            BidInput(7, 1, Decimal("0.99900000")),
            BidInput(7, 1, Decimal("0.99700000")),
            BidInput(7, 2, Decimal("0.99500000")),
            BidInput(7, None, Decimal("1.00100000")),
        ],
    )
    rows = market.firm_rounds(1, [100])
    (round_,) = replay_rounds(
        market, 1, rows, {7: Decimal("0.998")}, {7: Decimal(1000)}
    )
    assert round_.firm_value == pytest.approx(0.997)
    assert sorted(round_.competitors.tolist()) == pytest.approx([0.995, 1.001])
    with pytest.raises(ValueError):
        replay_rounds(market, 1, rows, {}, {})


def test_재생_B0는_서버_B0와_같은_대조_공고에서_같은_배수를_고른다() -> None:
    parity = json.loads(PARITY.read_text(encoding="utf-8"))
    firm = int(parity["firm"])
    auctions = []
    bids = []
    for attempt, round_ in enumerate(parity["rounds"], start=1):
        auctions.append(_auction(attempt, int(round_["month_index"])))
        bids.append(BidInput(attempt, firm, Decimal(round_["firm"])))
        for party, text in enumerate(round_["competitors"], start=firm + 1):
            bids.append(BidInput(attempt, party, Decimal(text)))
    multiple = b0_pick(
        PastMarket(auctions, bids), firm, int(parity["award_month_index"])
    )
    assert multiple is not None
    assert (
        f"{multiple // 10000}.{multiple % 10000:04d}" == parity["expected"]["multiple"]
    )


def test_기억이_70건보다_적으면_B0_값이_없다() -> None:
    market = PastMarket(
        [_auction(i, 99) for i in range(1, 11)],
        [BidInput(i, 1, Decimal("0.99900000")) for i in range(1, 11)],
    )
    assert b0_pick(market, 1, 100) is None


NOVEMBER = date(2026, 11, 1)
OCTOBER = date(2026, 10, 1)
_AT = datetime(2026, 12, 10, tzinfo=UTC)


def _state(
    targets: list[int],
    active: dict[int, date],
    last: dict[int, tuple[str, date]],
    last_since: datetime = _AT,
) -> CheckState:
    return CheckState(
        targets=tuple(CheckTarget(t, _AT, last_since) for t in targets),
        active_build_id=5 if active else None,
        active_rows=tuple(ScoreTargetRow(t, 5, month) for t, month in active.items()),
        last_runs={
            t: LastRun(
                status=status, to_month=month, started_at=_AT + timedelta(minutes=1)
            )
            for t, (status, month) in last.items()
        },
    )


def test_대기_줄은_성적에_없고_같은_달로_실패하지_않은_가장_먼저_들어온_업체_하나다() -> (
    None
):
    work = pending_work(
        _state([1, 2, 3], active={1: NOVEMBER}, last={2: ("failed", NOVEMBER)}),
        NOVEMBER,
    )
    assert work.compute is not None and work.compute.supplier_party_id == 3
    assert [row.supplier_party_id for row in work.keep] == [1]
    assert work.dropped == ()


def test_뺀_업체는_성적에서_빠지고_계산하다_죽은_업체는_다시_집는다() -> None:
    work = pending_work(
        _state([2], active={1: NOVEMBER}, last={2: ("building", NOVEMBER)}), NOVEMBER
    )
    assert work.compute is not None and work.compute.supplier_party_id == 2
    assert work.dropped == (1,)


def test_모두_지난_달까지_성적에_있으면_할_일이_없다() -> None:
    assert pending_work(
        _state([1, 2], active={1: NOVEMBER, 2: NOVEMBER}, last={}), NOVEMBER
    ).is_empty


def _failed(category: str, starts: list[datetime]) -> LastRun:
    """지난 달까지 계산하다 실패한 마지막 실행이다. `starts`는 이어진 일시 오류 실행들의 시작 시각이다."""
    return LastRun(
        status="failed",
        to_month=NOVEMBER,
        started_at=starts[-1] if starts else _AT + timedelta(minutes=1),
        failure_category=category,
        transient_failures=tuple(starts),
    )


@pytest.mark.parametrize(("attempts", "again"), [(1, True), (2, True), (3, False)])
def test_일시_오류로_실패한_업체는_모두_세_번까지만_다시_집는다(
    attempts: int, again: bool
) -> None:
    starts = [_AT + timedelta(minutes=5 * n) for n in range(1, attempts + 1)]
    state = replace(
        _state([2], active={}, last={}),
        last_runs={2: _failed("TRANSIENT_NETWORK", starts)},
    )
    assert (pending_work(state, NOVEMBER).compute is not None) is again


def test_계산_오류로_실패한_업체는_한_번도_다시_집지_않는다() -> None:
    state = replace(
        _state([2], active={}, last={}), last_runs={2: _failed("CONFIGURATION", [])}
    )
    assert pending_work(state, NOVEMBER).compute is None


def test_운영자가_다시_넣으면_그_앞의_일시_오류는_세지_않는다() -> None:
    starts = [_AT + timedelta(minutes=5 * n) for n in range(1, 5)]
    state = replace(
        _state([2], active={}, last={}, last_since=starts[2]),
        last_runs={2: _failed("TRANSIENT_NETWORK", starts)},
    )
    # 다시 넣은 시각부터 두 번 실패했다. 앞의 두 번까지 세면 이미 네 번이라 멈췄을 것이다.
    assert pending_work(state, NOVEMBER).compute is not None


@pytest.mark.parametrize(
    ("failures", "empty"),
    [
        ((), False),
        (("TRANSIENT_NETWORK",) * 2, False),
        (("TRANSIENT_NETWORK",) * 3, True),
        (("CONFIGURATION",), True),
    ],
)
def test_빼기만_하는_회차도_일시_오류만_세_번까지_다시_한다(
    failures: tuple[str, ...], empty: bool
) -> None:
    state = replace(_state([], active={1: NOVEMBER}, last={}), drop_failures=failures)
    work = pending_work(state, NOVEMBER)
    assert work.dropped == (1,) and work.is_empty is empty


def test_빼기가_막혀_있어도_새로_계산할_업체가_있으면_그_회차가_함께_뺀다() -> None:
    state = replace(
        _state([2], active={1: NOVEMBER}, last={}), drop_failures=("CONFIGURATION",)
    )
    work = pending_work(state, NOVEMBER)
    assert work.compute is not None and work.dropped == (1,) and not work.is_empty


def test_달이_넘어가면_성적에_있는_업체도_다시_계산하고_그_업체_줄은_옮기지_않는다() -> (
    None
):
    work = pending_work(
        _state([1, 2], active={1: OCTOBER, 2: NOVEMBER}, last={}), NOVEMBER
    )
    assert work.compute is not None and work.compute.supplier_party_id == 1
    assert [row.supplier_party_id for row in work.keep] == [2]


def test_K2_모형이_없던_달에_보관_모형이_들어오면_이번_달_성적이_있어도_다시_매긴다() -> (
    None
):
    state = _state([1, 2], active={1: NOVEMBER, 2: NOVEMBER}, last={})
    rescored = CheckState(
        targets=state.targets,
        active_build_id=state.active_build_id,
        active_rows=state.active_rows,
        last_runs=state.last_runs,
        newly_modeled={2: frozenset({OCTOBER})},
    )
    work = pending_work(rescored, NOVEMBER)
    assert work.compute is not None and work.compute.supplier_party_id == 2
    assert [row.supplier_party_id for row in work.keep] == [1]


def test_다른_재생_규칙_판으로_계산한_업체는_이번_달_성적이_있어도_다시_매긴다() -> (
    None
):
    state = _state([1, 2], active={1: NOVEMBER, 2: NOVEMBER}, last={})
    rows = (
        ScoreTargetRow(1, 5, NOVEMBER, rule_version=REPLAY_RULE_VERSION),
        ScoreTargetRow(2, 5, NOVEMBER, rule_version="vcr2"),
    )
    work = pending_work(
        CheckState(
            targets=state.targets,
            active_build_id=state.active_build_id,
            active_rows=rows,
            last_runs={},
        ),
        NOVEMBER,
    )
    assert work.compute is not None and work.compute.supplier_party_id == 2
    assert [row.supplier_party_id for row in work.keep] == [1]


def test_지금_판으로_계산했어도_값_목록이_빠진_K2_줄이_있는_업체는_다시_매긴다() -> (
    None
):
    """왜: 앞 버전으로 롤백한 동안 다른 업체를 계산한 회차가 이 업체의 줄을 목록 없이 옮긴다. 계산한 build의 판은 지금 판 그대로다."""
    state = _state([1, 2], active={1: NOVEMBER, 2: NOVEMBER}, last={})
    work = pending_work(replace(state, without_tickets=frozenset({2})), NOVEMBER)
    assert work.compute is not None and work.compute.supplier_party_id == 2
    assert [row.supplier_party_id for row in work.keep] == [1]


def test_앞_달에_실패한_업체는_달이_넘어가면_다시_집고_실패_뒤에_다시_넣어도_다시_집는다() -> (
    None
):
    assert (
        pending_work(
            _state([1], active={}, last={1: ("failed", OCTOBER)}), NOVEMBER
        ).compute
        is not None
    )
    later = _AT + timedelta(hours=1)
    work = pending_work(
        _state([1], active={}, last={1: ("failed", NOVEMBER)}, last_since=later),
        NOVEMBER,
    )
    assert work.compute is not None


def test_재생_달은_기준_시각이_든_KST_달을_뺀_끝난_12달이다() -> None:
    # 2026-12-01 00:30 KST는 UTC로 11-30이지만 KST 12월이다. 재생은 2025-12~2026-11이다.
    first, last = replay_month_range(datetime(2026, 11, 30, 15, 30, tzinfo=UTC))
    assert (first, last) == (2025 * 12 + 11, 2026 * 12 + 10)


def test_더_긴_기간을_고른_업체는_성적_첫_달이_그_기간보다_늦으면_다시_계산하고_짧은_기간은_그대로_둔다() -> (
    None
):
    one_year = date(2025, 12, 1)
    state = CheckState(
        targets=(CheckTarget(1, _AT, _AT, 36), CheckTarget(2, _AT, _AT, 12)),
        active_build_id=5,
        active_rows=(
            ScoreTargetRow(1, 5, NOVEMBER, one_year),
            ScoreTargetRow(2, 5, NOVEMBER, date(2023, 12, 1)),
        ),
        last_runs={},
    )
    work = pending_work(state, NOVEMBER)
    assert work.compute is not None and work.compute.supplier_party_id == 1
    assert work.compute.months == 36
    assert [row.supplier_party_id for row in work.keep] == [2]
    assert first_month_of(NOVEMBER, 36) == date(2023, 12, 1)


def test_긴_기간으로_같은_끝_달에_실패했으면_다시_집지_않지만_짧게_실패한_것은_긴_기간을_막지_않는다() -> (
    None
):
    def state(failed_from: date) -> CheckState:
        return CheckState(
            targets=(CheckTarget(1, _AT, _AT, 36),),
            active_build_id=None,
            active_rows=(),
            last_runs={
                1: LastRun(
                    status="failed",
                    to_month=NOVEMBER,
                    started_at=_AT + timedelta(minutes=1),
                    from_month=failed_from,
                )
            },
        )

    assert pending_work(state(date(2023, 12, 1)), NOVEMBER).compute is None
    assert pending_work(state(date(2025, 12, 1)), NOVEMBER).compute is not None


def test_재생_기간은_끝에서부터_12달씩_끊고_이른_덩이부터_낸다() -> None:
    last = 2026 * 12 + 10
    assert month_chunks(last - 11, last) == [(last - 11, last)]
    assert month_chunks(last - 35, last) == [
        (last - 35, last - 24),
        (last - 23, last - 12),
        (last - 11, last),
    ]
    assert month_chunks(last - 13, last) == [(last - 13, last - 12), (last - 11, last)]
    first, end = replay_month_range(datetime(2026, 12, 10, tzinfo=UTC), 24)
    assert (first, end) == (last - 23, last)


def test_성적_build_키는_대상_묶음과_직전_build와_재생_달마다_다르고_32자_안이다() -> (
    None
):
    base = score_calc_version(3, [1, 2], [], 5, 100)
    assert len(base) <= 32
    assert base == score_calc_version(3, [2, 1], [], 5, 100)
    assert base != score_calc_version(3, [1, 2], [], 6, 100)
    assert base != score_calc_version(3, [1, 2], [], 5, 101)
    assert base != score_calc_version(None, [1, 2], [3], 5, 100)


def test_실패한_build가_없으면_키는_전과_같고_실패할_때마다_다른_키가_된다() -> None:
    # 실패 번호를 싣기 전 코드가 낸 값이다. 정상 회차의 키가 바뀌면 배포 전에 죽은 build를 이어받지 못한다.
    fingerprint = score_calc_version(3, [1, 2], [], 5, 100).split("-")[1]
    assert fingerprint == "c146cd33b5450bf1"
    keys = {
        score_calc_version(None, [1, 2], [3], 5, 100, failed) for failed in (None, 6, 7)
    }
    assert len(keys) == 3 and all(len(key) <= 32 for key in keys)


def test_이미지에_실린_달별_모형은_모두_메타와_맞고_달이_이어진다() -> None:
    models = archived_models()
    months = [str(model.meta["opening_month"]) for model in models]
    assert months[0] == "2025-09" and months[-1] == "2026-11"
    assert len(months) == 15
    for model in models:
        row = model_row(model)
        assert row.trained_by == "research-freeze"
        assert row.validation_month_kst < row.award_month_kst


def _parity_market_with_month(
    month_rounds: list[tuple[str, list[str], str]],
) -> tuple[PastMarket, int, int, dict[int, Decimal], dict[int, Decimal]]:
    """대조 공고(기억 석 달)에 재생할 달의 공고(업체 값, 경쟁 값, 예정 ÷ 기초)를 더한 시장이다."""
    parity = json.loads(PARITY.read_text(encoding="utf-8"))
    firm = int(parity["firm"])
    month = int(parity["award_month_index"])
    auctions: list[AuctionInput] = []
    bids: list[BidInput] = []
    attempt = 0
    for round_ in parity["rounds"]:
        attempt += 1
        auctions.append(_auction(attempt, int(round_["month_index"])))
        bids.append(BidInput(attempt, firm, Decimal(round_["firm"])))
        for party, text in enumerate(round_["competitors"], start=firm + 1):
            bids.append(BidInput(attempt, party, Decimal(text)))
    planned: dict[int, Decimal] = {}
    bases: dict[int, Decimal] = {}
    for own, competitors, ratio in month_rounds:
        attempt += 1
        auctions.append(_auction(attempt, month))
        bids.append(BidInput(attempt, firm, Decimal(own)))
        for party, text in enumerate(competitors, start=firm + 1):
            bids.append(BidInput(attempt, party, Decimal(text)))
        planned[attempt] = Decimal(ratio)
        bases[attempt] = Decimal(10000000)
    return PastMarket(auctions, bids), firm, month, planned, bases


def test_공고_줄은_달_성적과_같은_판정으로_세어_재생_낙찰_합이_달_성적과_같다() -> None:
    """왜: 화면의 `eatbid 값이었다면`은 공고 줄을 세고 선정은 달 성적을 센다. 둘이 다르면 같은 달이 두 숫자로 보인다(ADR 0128)."""
    market, firm, month, planned, bases = _parity_market_with_month(
        [
            # 예정 0.990이 B0 배수 0.9925 아래이고 그 사이에 경쟁이 없어 B0 값이면 딴다.
            ("1.00100000", ["1.00500000"], "0.990"),
            # 예정 1.000이 B0 배수보다 높아 하한 아래라 못 딴다.
            ("1.00100000", ["1.00500000"], "1.000"),
            # 경쟁 0.9910이 예정 0.990과 값 사이에 있어 그 경쟁이 딴다.
            ("1.00100000", ["0.99100000", "1.00200000"], "0.990"),
        ]
    )
    scored = score_firm(market, firm, [month], {}, {}, planned, bases)

    b0 = next(row for row in scored.rows if row.model_id == "b0")
    b0_rounds = [r for r in scored.rounds if r.model_id == "b0"]
    assert b0.outcome == "computed" and len(b0_rounds) == b0.auction_count == 3
    assert [r.replay_awarded for r in b0_rounds] == [True, False, False]
    assert sum(1 for r in b0_rounds if r.replay_awarded) == b0.replay_wins == 1
    assert {r.multiple_ten_thousandths for r in b0_rounds} == {9925}
    # K2는 그 달 모형이 없어 공고 줄도 없다. 달 성적에는 `no-model`이 남는다.
    assert not [r for r in scored.rounds if r.model_id == "k2"]
    assert all(r.auction_revision_id == r.auction_attempt_id for r in scored.rounds)


def test_모델을_고를_때_본_개발_달까지는_표본_안이고_B0와_확인_달은_표본_밖이다() -> (
    None
):
    april = 2026 * 12 + 3
    assert in_sample("k2", april) and in_sample("v6", april)
    assert not in_sample("k2", april + 1) and not in_sample("v6", april + 1)
    assert not in_sample("b0", april - 6)
