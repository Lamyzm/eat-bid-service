from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np

from eatbid.learned_pick import planned_ratio_distribution as distribution
from eatbid.learned_pick.grid import (
    GRID,
    GRID_FIRST,
    GRID_LAST,
    MINIMUM_ROUNDS,
    WINDOW_MONTHS,
    cumulative,
)
from eatbid.learned_pick.observable import CODE_COLUMNS, OBSERVABLE, TIME_COLUMNS
from eatbid.learned_pick.tickets import TICKET_COUNT, TICKET_GRID, TICKET_LAST

REPOSITORY = Path(__file__).resolve().parents[4]
SERVER_DOMAIN = (
    REPOSITORY / "apps" / "server" / "src" / "modules" / "procurement" / "domain"
)


def _server_text(name: str) -> str:
    return (SERVER_DOMAIN / name).read_text(encoding="utf-8")


def test_예정가_분포는_서버_표와_판_매듭_누적값이_모두_같다() -> None:
    text = _server_text("planned-ratio-distribution-table.ts")
    assert f'version: "{distribution.VERSION}"' in text
    assert f"sourceRounds: {distribution.SOURCE_ROUNDS}," in text
    assert (
        f"firstKnotTenThousandths: {distribution.FIRST_KNOT_TEN_THOUSANDTHS}," in text
    )
    assert f"lastKnotTenThousandths: {distribution.LAST_KNOT_TEN_THOUSANDTHS}," in text
    body = text.split("cumulativePartsPerMillion: [", 1)[1].split("]", 1)[0]
    server_parts = tuple(int(x) for x in re.findall(r"\d+", body))
    assert server_parts == distribution.CUMULATIVE_PARTS_PER_MILLION


def test_후보_배수_격자와_창_최소_공고_수는_서버_시장_맞춤_표와_같다() -> None:
    text = _server_text("market-position-pick-table.ts")
    assert f"windowMonths: {WINDOW_MONTHS}," in text
    assert f"minimumRounds: {MINIMUM_ROUNDS}," in text
    assert (
        f"candidates: {{ fromTenThousandths: {GRID_FIRST}, toTenThousandths: {GRID_LAST}, stepTenThousandths: 1 }}"
        in text
    )
    assert GRID.tolist() == list(range(GRID_FIRST, GRID_LAST + 1))


def test_값_목록의_길이와_칸은_데이터베이스_스키마와_같다() -> None:
    # 스키마의 CHECK가 같은 숫자로 막는다. 한쪽만 넓히면 운영에서 값 build가 회차마다 실패한다.
    text = (REPOSITORY / "packages/db/src/schema/mart/learned-pick-value.ts").read_text(
        encoding="utf-8"
    )
    assert (
        f"learnedPickTickets = {{ count: {TICKET_COUNT}, fromTenThousandths: {GRID_FIRST}, toTenThousandths: {TICKET_LAST} }}"
        in text
    )
    assert TICKET_GRID.tolist() == list(range(GRID_FIRST, TICKET_LAST + 1))


def test_누적_분포는_매듭_밖에서_끝값이고_매듭_사이는_선형이다() -> None:
    parts = np.array(distribution.CUMULATIVE_PARTS_PER_MILLION, dtype=np.float64)
    below = cumulative(np.array([0.9, distribution.FIRST_KNOT_TEN_THOUSANDTHS / 10000]))
    above = cumulative(np.array([1.1, distribution.LAST_KNOT_TEN_THOUSANDTHS / 10000]))
    assert below.tolist() == [parts[0] / 1e6, parts[0] / 1e6]
    assert above.tolist() == [parts[-1] / 1e6, parts[-1] / 1e6]
    knot = 100
    halfway = (distribution.FIRST_KNOT_TEN_THOUSANDTHS + knot + 0.5) / 10000
    expected = (parts[knot] + 0.5 * (parts[knot + 1] - parts[knot])) / 1e6
    assert abs(float(cumulative(np.array([halfway]))[0]) - expected) < 1e-12


def test_입력_열_목록은_서버와_나눠_쓰는_공유_목록과_순서까지_같다() -> None:
    shared = json.loads(
        (REPOSITORY / "tools" / "learned-pick" / "observable-inputs.json").read_text(
            encoding="utf-8"
        )
    )
    assert OBSERVABLE[0] == "attempt_id"
    assert list(OBSERVABLE[1:]) == shared["inputs"]
    assert set(CODE_COLUMNS) | set(TIME_COLUMNS) <= set(shared["inputs"])
