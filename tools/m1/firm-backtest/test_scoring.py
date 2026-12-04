"""모듈 책임: 업체별 채점이 미달·밀림·같은 집 두 장·표본 밖 창을 서버 판정과 같은 규칙으로 세는지 합성 공고로 고정한다."""
from dataclasses import replace

from market_pick import load_distribution, load_method, pick
from scoring import Round, market, month_range, outcome, score_firm, score_household, shift_month

FLOOR = 90.0


def test_하한선_아래면_미달이고_거리는_하한선까지의_기초_대비_퍼센트포인트다():
    kind, gap, winner = outcome(0.9849, 0.9900, [(2, 0.9950)], FLOOR)
    assert kind == "미달" and winner is None
    assert round(gap, 3) == round((0.9900 - 0.9849) * FLOOR, 3)


def test_하한_이상인_더_낮은_경쟁이_있으면_밀림이고_이긴_업체를_돌려준다():
    kind, gap, winner = outcome(0.9950, 0.9900, [(2, 0.9920), (3, 0.9800)], FLOOR)
    assert (kind, winner) == ("밀림", 2)
    assert round(gap, 4) == round((0.9950 - 0.9920) * FLOOR, 4)


def test_하한_아래_경쟁은_막지_못하고_같은_값이면_낙찰이_아니다():
    assert outcome(0.9950, 0.9900, [(2, 0.9850)], FLOOR)[0] == "딴다"
    assert outcome(0.9950, 0.9900, [(2, 0.9950)], FLOOR)[0] == "밀림"


def test_달_이동과_범위가_해를_넘어도_맞다():
    assert shift_month("2026-01", -3) == "2025-10"
    assert month_range("2025-11", "2026-02") == ["2025-11", "2025-12", "2026-01", "2026-02"]


def test_시장은_창_안에서_우리_업체가_넣은_공고만이다():
    rounds = [Round(1, "2026-07", 1.0, [(9, 1.0), (2, 1.0)]), Round(2, "2026-07", 1.0, [(2, 1.0)]),
              Round(3, "2026-08", 1.0, [(9, 1.0)])]
    assert [r.attempt_id for r in market(rounds, {9}, {"2026-07"})] == [1]


def _rounds(count, month, ours):
    """경쟁 업체 2·3이 늘 같은 자리에 넣는 합성 공고. ours는 {업체: 배수}."""
    return [Round(i + (0 if month == "2026-08" else 1000), month, 0.9900,
                  [(2, 0.9990), (3, 1.0010), *ours.items()]) for i in range(count)]


def test_기준_공고가_최소보다_적으면_값을_내지_않고_실제_결과만_센다():
    method = replace(load_method(), minimum_rounds=70)
    rounds = _rounds(5, "2026-07", {9: 1.0000}) + _rounds(3, "2026-08", {9: 1.0000})
    record = score_firm(rounds, 9, "2026-08", method, load_distribution())
    assert record["value_pct"] is None and record["closed"] == "market-rounds-below-minimum"
    assert record["bids"] == 3 and sum(record["actual"].values()) == 3


def test_채점_달_공고는_값을_고르는_데_쓰지_않는다():
    method = replace(load_method(), minimum_rounds=1)
    distribution = load_distribution()
    basis = _rounds(4, "2026-07", {9: 1.0000})
    alone = score_firm(basis + _rounds(2, "2026-08", {9: 1.0000}), 9, "2026-08", method, distribution)
    # 그달에만 고른 자리 바로 밑으로 들어온 경쟁 4가 있다.
    noisy = score_firm(basis + _rounds(2, "2026-08", {9: 1.0000, 4: 0.99899}), 9, "2026-08", method, distribution)
    assert alone["multiple"] == noisy["multiple"] == "0.9990" and alone["basis_rounds"] == 4
    # 그달 공고가 창에 섞였다면 값이 달라졌을 것이다 — 위 단언이 빈 확인이 아님을 보인다.
    leaked = pick([[0.9990, 1.0010]] * 4 + [[0.9990, 1.0010, 0.99899]] * 2, 1, method, distribution)
    assert leaked.multiples != ("0.9990",)


def test_같은_집_두_장은_어느_한_장이라도_최저_유효면_집의_낙찰이다():
    method = replace(load_method(), minimum_rounds=1)
    rounds = _rounds(4, "2026-07", {8: 0.9995, 9: 1.0005}) + [
        Round(2000, "2026-08", 0.9900, [(2, 0.9990), (3, 1.0010), (8, 1.0040), (9, 0.9980)])]
    record = score_household(rounds, (8, 9), "2026-08", method, load_distribution())
    assert record["actual_wins"] == 1  # 9가 0.9980으로 최저 유효
    assert record["auctions"] == 1 and record["model_wins"] in (0, 1)
    assert float(record["multiples"][0]) < float(record["multiples"][1])
