"""모듈 책임: 공고 하나의 입찰 시점 특징(요일·시·공고~마감 일수·예상 참여 수·격자 안 경쟁 수·지역 대비 기초금액·코드 지문)을
지난 자료만으로 연구 `learnkit.round_features`·`stage2-segment/shelf/features.py`와 같은 정의로 만든다.

예상 참여 수 같은 시장 집계는 특징을 만드는 달 m의 앞 석 달(m−3~m−1) 하한 90% 공고에서 만든다. 대상 공고 쪽은 관측 열만
읽고 그 공고의 예정가격·최종 참여 수·경쟁자를 읽지 않는다. 지난 공고(기억)에는 실현 참여 수를 함께 준다(지난 공고라 허용).
집계의 덧셈은 정수 참여 수의 합이라 순서와 무관하게 정확하고, 평균·중앙값은 연구와 같은 numpy 연산을 쓴다. 로그만은 C 라이브러리·CPU마다
마지막 자리가 달라 `exact_log`로 정확히 반올림한다(연구 `np.log`와는 1 ULP까지 다를 수 있다).
"""

from __future__ import annotations

import datetime as dt
import math
import zlib
from collections import defaultdict
from collections.abc import Iterable, Mapping

import numpy as np
import numpy.typing as npt

from eatbid.learned_pick.exact_log import correctly_rounded_log
from eatbid.learned_pick.grid import FLOOR_RATE_PERCENT, GRID_I8, WINDOW_MONTHS
from eatbid.learned_pick.market import PastMarket
from eatbid.learned_pick.observable import OBSERVABLE

# 앞 석 달 자료가 없는 달의 예상 참여 수 자리값이다. 연구 창고가 2025-03 첫 달에 쓴 값과 같다.
EXPECTED_PARTICIPANTS_FALLBACK = 40.0
MARKET_MIN_ROUNDS = 5

NUM_FEATURES = (
    "logbase",
    "weekday",
    "hour",
    "lead",
    "has_label",
    "width",
    "log_expn",
    "log_inrange",
    "base_ratio",
)
CAT_FEATURES = ("org", "area", "sgg", "award", "ppm", "item", "sido")

Columns = Mapping[str, npt.NDArray[np.generic]]
Features = dict[str, npt.NDArray[np.generic]]


def _parse(text: object) -> dt.datetime | None:
    # KST 벽시계 문자열이라 시간대 없는 값 그대로 요일·시·차이를 잰다(연구와 같다). 시각 경계를 넘지 않는다.
    return dt.datetime.fromisoformat(str(text)) if text else None


def deadline_slot(
    deadlines: Iterable[object],
) -> tuple[npt.NDArray[np.int64], npt.NDArray[np.int64]]:
    """마감 (요일 0=월…6=일, 시). 없으면 −1."""
    weekday, hour = [], []
    for text in deadlines:
        parsed = _parse(text)
        weekday.append(parsed.weekday() if parsed else -1)
        hour.append(parsed.hour if parsed else -1)
    return np.array(weekday, dtype=np.int64), np.array(hour, dtype=np.int64)


def lead_days(
    announced: Iterable[object], deadlines: Iterable[object]
) -> npt.NDArray[np.float64]:
    """공고~마감 일수. 공고 시각이 날짜만 오는 경우가 많아 하루 안쪽 오차가 있다(연구와 같다)."""
    out = []
    for a, d in zip(announced, deadlines, strict=True):
        start, end = _parse(a), _parse(d)
        out.append((end - start).total_seconds() / 86400 if (start and end) else np.nan)
    return np.array(out, dtype=np.float64)


def eligibility_width(areas: Iterable[object]) -> npt.NDArray[np.int64]:
    return np.array(
        [0 if not a else len(str(a).split(";")) for a in areas], dtype=np.int64
    )


def item_group(items: Iterable[object]) -> list[str]:
    """품목 원문을 '빈칸'·'여러품목'·품목 하나로 줄인다. 빈칸은 미확인이다."""
    return [
        "빈칸" if not x else ("여러품목" if ";" in str(x) else str(x)) for x in items
    ]


def _crc(values: Iterable[object]) -> npt.NDArray[np.int64]:
    return np.array(
        [zlib.crc32(str(v if v is not None else "").encode("utf-8")) for v in values],
        dtype=np.int64,
    )


def _sgg_keys(sido: Iterable[object], sigungu: Iterable[object]) -> list[str]:
    # 연구가 f-string으로 이어 비어 있는 값이 'None' 글자가 된다. 같은 묶음이 되려면 같은 글자여야 한다.
    return [f"{a}|{b}" for a, b in zip(sido, sigungu, strict=True)]


def _window_rows(market: PastMarket, month_index: int) -> npt.NDArray[np.int64]:
    months = market.int_column("month_index")
    floors = np.asarray(market.rounds["floor_rate"])
    window = (months >= month_index - WINDOW_MONTHS) & (months < month_index)
    return np.flatnonzero(window & (floors == FLOOR_RATE_PERCENT))


class _MarketTables:
    """달 m의 앞 석 달 하한 90% 공고로 만든 기관·참가제한지역·공고지역 시군구별 참여 수 합과 공고 수."""

    def __init__(self, market: PastMarket, month_index: int) -> None:
        rows = _window_rows(market, month_index)
        n_bids = market.int_column("n_bids")[rows].astype(np.float64)
        self.rows = rows
        self.tables: dict[str, tuple[dict[object, float], dict[object, int]]] = {}
        keys = {
            "org": market.int_column("purchaser_organization_id")[rows].tolist(),
            "area": [a or "" for a in market.column("eligibility_area")[rows]],
            "sgg": _sgg_keys(
                market.column("location_sido")[rows],
                market.column("location_sigungu")[rows],
            ),
        }
        for name, values in keys.items():
            sums: dict[object, float] = defaultdict(float)
            counts: dict[object, int] = defaultdict(int)
            for key, value in zip(values, n_bids.tolist(), strict=True):
                sums[key] += value
                counts[key] += 1
            self.tables[name] = (sums, counts)
        self.global_mean = float(n_bids.mean()) if len(n_bids) else float("nan")


def _tables(market: PastMarket, month_index: int) -> _MarketTables:
    key = ("market", month_index)
    cached = market.memo.get(key)
    if not isinstance(cached, _MarketTables):
        cached = _MarketTables(market, month_index)
        market.memo[key] = cached
    return cached


def expected_participants(
    market: PastMarket, month_index: int, columns: Columns
) -> npt.NDArray[np.float64]:
    """예상 참여 수: 같은 기관 지난 공고가 5건 이상이면 기관 평균, 아니면 참가제한지역, 시군구, 전체 평균 순."""
    tab = _tables(market, month_index)
    orgs = np.asarray(columns["purchaser_organization_id"], dtype=np.int64).tolist()
    areas = [a or "" for a in columns["eligibility_area"]]
    sggs = _sgg_keys(columns["location_sido"], columns["location_sigungu"])
    value = np.full(len(orgs), tab.global_mean)
    for name, keys in (("sgg", sggs), ("area", areas), ("org", orgs)):
        sums, counts = tab.tables[name]
        for i, key in enumerate(keys):
            if counts.get(key, 0) >= MARKET_MIN_ROUNDS:
                value[i] = sums[key] / counts[key]
    return value


def expected_in_range(
    market: PastMarket, month_index: int, columns: Columns
) -> npt.NDArray[np.float64]:
    """격자 범위(배수 0.98~1.004) 안 경쟁 투찰 수의 예상값: 같은 참가제한지역 지난 창 평균, 표본이 적으면 전체 평균."""
    key = ("inrange", month_index)
    cached = market.memo.get(key)
    if cached is None:
        rows = _tables(market, month_index).rows
        value_i = np.asarray(market.bids["value_i"], dtype=np.int64)
        starts = market.int_column("bid_start")
        ends = market.int_column("bid_end")
        inside = (value_i >= int(GRID_I8[0])) & (value_i <= int(GRID_I8[-1]))
        # 공고마다 격자 안 투찰 수(정수). 덧셈 순서와 무관하게 정확하다.
        cumulative = np.r_[0, np.cumsum(inside.astype(np.int64))]
        n_in = (cumulative[ends[rows]] - cumulative[starts[rows]]).astype(np.float64)
        sums: dict[str, float] = defaultdict(float)
        counts: dict[str, int] = defaultdict(int)
        total = 0.0
        for area, value in zip(
            [a or "" for a in market.column("eligibility_area")[rows]],
            n_in.tolist(),
            strict=True,
        ):
            sums[area] += value
            counts[area] += 1
            total += value
        cached = (sums, counts, total / max(len(rows), 1))
        market.memo[key] = cached
    sums, counts, glob = cached  # type: ignore[misc]
    return np.array(
        [
            sums[a] / counts[a] if counts.get(a, 0) >= MARKET_MIN_ROUNDS else glob
            for a in [x or "" for x in columns["eligibility_area"]]
        ],
        dtype=np.float64,
    )


def base_relative_to_area(
    market: PastMarket, month_index: int, columns: Columns
) -> npt.NDArray[np.float64]:
    """기초금액 ÷ 같은 참가제한지역 지난 창 기초금액 중앙값. 표본이 적으면 전체 중앙값."""
    key = ("base_median", month_index)
    cached = market.memo.get(key)
    if cached is None:
        rows = _tables(market, month_index).rows
        by_area: dict[str, list[float]] = defaultdict(list)
        bases = np.asarray(market.rounds["base_amount"], dtype=np.float64)[
            rows
        ].tolist()
        for area, base in zip(
            [a or "" for a in market.column("eligibility_area")[rows]],
            bases,
            strict=True,
        ):
            if (
                not math.isnan(base) and base > 0
            ):  # 연구의 `base == base`(NaN 거르기)와 같다
                by_area[area].append(base)
        everything = [x for values in by_area.values() for x in values]
        glob = float(np.median(everything)) if by_area else float("nan")
        medians = {a: (float(np.median(v)), len(v)) for a, v in by_area.items()}
        cached = (medians, glob)
        market.memo[key] = cached
    medians, glob = cached  # type: ignore[misc]
    out = []
    bases = np.asarray(columns["base_amount"], dtype=np.float64).tolist()
    for area, base in zip(
        [a or "" for a in columns["eligibility_area"]], bases, strict=True
    ):
        median, count = medians.get(area, (glob, 0))
        out.append(base / (median if count >= MARKET_MIN_ROUNDS else glob))
    return np.array(out, dtype=np.float64)


def round_features(market: PastMarket, month_index: int, columns: Columns) -> Features:
    """같은 개찰 달 m 공고 묶음의 입찰 시점 특징. columns는 OBSERVABLE 열(대상 공고 또는 지난 공고)이다."""
    missing = set(OBSERVABLE) - set(columns)
    if missing:
        raise KeyError(f"관측 열이 빠졌다: {sorted(missing)}")
    weekday, hour = deadline_slot(columns["deadline_kst"])
    lead = lead_days(columns["announced_kst"], columns["deadline_kst"])
    expn = expected_participants(market, month_index, columns)
    inrange = expected_in_range(market, month_index, columns)
    relative_base = base_relative_to_area(market, month_index, columns)
    base = np.asarray(columns["base_amount"], dtype=np.float64)
    with np.errstate(invalid="ignore"):
        positive = np.isfinite(base) & (base > 0)
    return {
        "logbase": correctly_rounded_log(np.where(positive, base, 1e6)),
        "weekday": weekday.astype(np.float64),
        "hour": hour.astype(np.float64),
        "lead": np.nan_to_num(lead, nan=-1.0),
        "has_label": np.asarray(columns["has_category_label"], dtype=np.float64),
        "width": eligibility_width(columns["eligibility_area"]).astype(np.float64),
        "log_expn": correctly_rounded_log(
            np.maximum(np.nan_to_num(expn, nan=EXPECTED_PARTICIPANTS_FALLBACK), 1.0)
        ),
        "log_inrange": correctly_rounded_log(np.maximum(inrange, 0.5)),
        "base_ratio": correctly_rounded_log(
            np.clip(np.nan_to_num(relative_base, nan=1.0), 0.05, 50)
        ),
        "org": np.asarray(columns["purchaser_organization_id"], dtype=np.int64),
        "area": _crc(columns["eligibility_area"]),
        "sgg": _crc(_sgg_keys(columns["location_sido"], columns["location_sigungu"])),
        "award": _crc(columns["award_method"]),
        "ppm": _crc(columns["planned_price_method"]),
        "item": _crc(item_group(columns["item"])),
        "sido": _crc(columns["location_sido"]),
    }


def target_features(market: PastMarket, month_index: int, columns: Columns) -> Features:
    features = round_features(market, month_index, columns)
    n = len(np.asarray(columns["attempt_id"]))
    features["month"] = np.full(n, month_index, dtype=np.int64)
    return features


def past_round_features(market: PastMarket, rows: npt.NDArray[np.int64]) -> Features:
    """지난 공고 칸들의 특징. 공고마다 자기 개찰 달의 앞 석 달로 집계한다. 실현 참여 수도 붙인다."""
    months = market.int_column("month_index")[rows]
    out: Features = {k: np.zeros(len(rows), dtype=np.float64) for k in NUM_FEATURES}
    out.update({k: np.zeros(len(rows), dtype=np.int64) for k in CAT_FEATURES})
    for m in np.unique(months).tolist():
        selected = np.flatnonzero(months == m)
        columns = {k: market.rounds[k][rows[selected]] for k in OBSERVABLE}
        features = round_features(market, int(m), columns)
        for k in out:
            out[k][selected] = features[k]
    out["month"] = months.astype(np.int64)
    out["log_nbids"] = correctly_rounded_log(
        np.maximum(market.int_column("n_bids")[rows], 1).astype(np.float64)
    )
    return out
