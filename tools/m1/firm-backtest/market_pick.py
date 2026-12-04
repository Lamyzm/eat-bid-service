"""모듈 책임: 서버 맞춤 값 계산(`market-position-pick.ts`의 `pickMarketMultiples`)과 그 방법 상수·예정가격 분포표를 서버 파일에서 읽어 같은 부동소수 순서로 재현해, 분석이 화면에 나간 값과 같은 값을 고르게 한다.

상수를 이 파일에 베끼지 않고 서버 TS 파일을 정규식으로 읽는다. 서버가 격자·창·분포를 바꾸면 분석이 따로 놀지 않고 같이 바뀐다.
덧셈 순서까지 서버와 맞추는 이유는, 분포가 평평한 구간에서는 후보 점수가 정확히 같아지고 그때 "같으면 낮은 값" 규칙이
합의 마지막 비트에 따라 갈리기 때문이다. numpy로 벡터화하면 합 순서가 달라져 화면 값과 어긋날 수 있다.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from pathlib import Path

REPOSITORY_ROOT = Path(__file__).resolve().parents[3]
DOMAIN_DIR = REPOSITORY_ROOT / "apps" / "server" / "src" / "modules" / "procurement" / "domain"
DISTRIBUTION_TABLE = DOMAIN_DIR / "planned-ratio-distribution-table.ts"
METHOD_TABLE = DOMAIN_DIR / "market-position-pick-table.ts"


@dataclass(frozen=True)
class Distribution:
    """예정가격 ÷ 기초금액의 누적분포. 매듭 간격 0.0001, 매듭 사이는 선형."""

    version: str
    source_rounds: int
    first_knot: int
    parts: tuple[int, ...]

    def cumulative_at(self, value: float) -> float:
        # 서버 `cumulativeAt`과 같은 식·같은 연산 순서다.
        position = value * 10000 - self.first_knot
        last = len(self.parts) - 1
        if position <= 0:
            return self.parts[0] / 1e6
        if position >= last:
            return self.parts[last] / 1e6
        knot = math.floor(position)
        fraction = position - knot
        return (self.parts[knot] + fraction * (self.parts[knot + 1] - self.parts[knot])) / 1e6


@dataclass(frozen=True)
class Method:
    """서버 `MARKET_POSITION_PICK` 상수 중 계산에 쓰는 것."""

    version: str
    window_months: int
    minimum_rounds: int
    floor_rate: str
    grid: tuple[int, ...]  # 후보 배수, 단위 0.0001


@dataclass(frozen=True)
class Pick:
    multiples: tuple[str, ...]  # 낮은 배수부터, 소수 넷째 자리 문자열
    in_sample_expected_wins: float


def _field(source: str, name: str, pattern: str = r"(\d+)") -> str:
    match = re.search(rf"{name}:\s*{pattern}", source, re.S)
    if match is None:
        raise ValueError(f"서버 표에서 {name}을 찾지 못했다 — 표 형식이 바뀌었으면 이 파서를 같이 고친다")
    return match.group(1)


def load_distribution(path: Path = DISTRIBUTION_TABLE) -> Distribution:
    source = path.read_text(encoding="utf-8")
    first = int(_field(source, "firstKnotTenThousandths"))
    last = int(_field(source, "lastKnotTenThousandths"))
    body = _field(source, "cumulativePartsPerMillion", r"\[(.*?)\]")
    parts = tuple(int(value) for value in re.findall(r"\d+", body))
    if len(parts) != last - first + 1:
        raise ValueError(f"분포 매듭 수 {len(parts)}가 {first}~{last} 범위와 맞지 않는다")
    return Distribution(
        version=_field(source, "version", r'"([^"]+)"'),
        source_rounds=int(_field(source, "sourceRounds")),
        first_knot=first,
        parts=parts,
    )


def load_method(path: Path = METHOD_TABLE) -> Method:
    source = path.read_text(encoding="utf-8")
    start = int(_field(source, "fromTenThousandths"))
    stop = int(_field(source, "toTenThousandths"))
    step = int(_field(source, "stepTenThousandths"))
    return Method(
        version=_field(source, "version", r'"([^"]+)"'),
        window_months=int(_field(source, "windowMonths")),
        minimum_rounds=int(_field(source, "minimumRounds")),
        floor_rate=_field(source, "floorRate", r'"([^"]+)"'),
        grid=tuple(range(start, stop + 1, step)),
    )


def multiple_text(ten_thousandths: int) -> str:
    return f"{ten_thousandths // 10000}.{ten_thousandths % 10000:04d}"


def _below_cdf(competitors: list[float], grid: tuple[int, ...], distribution: Distribution) -> list[float]:
    """후보마다 '그보다 엄격히 낮은 경쟁 중 가장 높은 값'의 누적확률. 없으면 0."""
    ordered = sorted(competitors)
    below = [0.0] * len(grid)
    index = 0
    for g, value in enumerate(grid):
        candidate = value / 10000
        while index < len(ordered) and ordered[index] < candidate:
            index += 1
        below[g] = 0 if index == 0 else distribution.cumulative_at(ordered[index - 1])
    return below


def pick(rounds: list[list[float]], tickets: int, method: Method, distribution: Distribution) -> Pick:
    """한 장이면 기대 낙찰 합이 가장 큰 배수, 두 장이면 두 금액의 합이 가장 큰 쌍. 같으면 낮은 배수가 먼저다."""
    grid = method.grid
    size = len(grid)
    grid_cdf = [distribution.cumulative_at(value / 10000) for value in grid]
    if tickets == 1:
        scores = [0.0] * size
        for competitors in rounds:
            below = _below_cdf(competitors, grid, distribution)
            for g in range(size):
                scores[g] = scores[g] + grid_cdf[g] - below[g]
        best = 0
        for g in range(1, size):
            if scores[g] > scores[best]:
                best = g
        return Pick((multiple_text(grid[best]),), scores[best])
    if tickets != 2:
        raise ValueError("서버가 검증한 장수는 한 장과 두 장뿐이다")
    pair = [0.0] * (size * size)
    for competitors in rounds:
        below = _below_cdf(competitors, grid, distribution)
        own = [grid_cdf[g] - below[g] for g in range(size)]
        for low in range(size):
            own_low = own[low]
            cdf_low = grid_cdf[low]
            row = low * size
            for high in range(low + 1, size):
                floor_high = below[high] if below[high] > cdf_low else cdf_low
                extra = grid_cdf[high] - floor_high
                pair[row + high] = pair[row + high] + own_low + (extra if extra > 0 else 0)
    best_low, best_high = 0, 1
    for low in range(size):
        row = low * size
        for high in range(low + 1, size):
            if pair[row + high] > pair[best_low * size + best_high]:
                best_low, best_high = low, high
    return Pick(
        (multiple_text(grid[best_low]), multiple_text(grid[best_high])),
        pair[best_low * size + best_high],
    )
