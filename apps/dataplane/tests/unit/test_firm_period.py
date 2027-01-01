"""업체 12달 합계의 기간 경계를 DB 없이 확인한다(ADR 0157)."""

from __future__ import annotations

from datetime import UTC, date, datetime

import pytest

from eatbid.mart.firm_period import summary_period


@pytest.mark.parametrize(
    ("as_of", "expected"),
    [
        # 1월에는 지난해 한 해 전체다.
        (datetime(2027, 1, 1, 12, 36, tzinfo=UTC), (date(2026, 1, 1), date(2026, 12, 31))),
        (datetime(2027, 1, 31, 14, 59, tzinfo=UTC), (date(2026, 1, 1), date(2026, 12, 31))),
        # 달은 한국 시각으로 바뀐다. UTC로는 아직 1월 31일이다.
        (datetime(2027, 1, 31, 15, 0, tzinfo=UTC), (date(2026, 2, 1), date(2027, 1, 31))),
        # 윤년 2월이 끝날이면 29일이다.
        (datetime(2028, 3, 10, tzinfo=UTC), (date(2027, 3, 1), date(2028, 2, 29))),
    ],
)
def test_기간은_build_시각이_든_달의_앞_12달이고_같은_달_안에서는_바뀌지_않는다(
    as_of: datetime, expected: tuple[date, date]
) -> None:
    assert summary_period(as_of) == expected
