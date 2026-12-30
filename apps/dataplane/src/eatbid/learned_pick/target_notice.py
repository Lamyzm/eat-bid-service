"""모듈 책임: K2 값을 만들 공고의 조건을 SQL 한 곳에 적어, 값을 계산하는 쪽과 값이 빠진 공고를 찾는 감시가 같은 정의를 읽게 한다.

두 곳이 따로 적으면 계산하지 않는 공고를 감시가 "값이 없다"고 알린다(ADR 0115 결정 1). 마감 시각과 개찰 달은 읽는 쪽마다 견주는 시각이
달라 넣지 않는다. 감시 회차도 읽으므로 numpy를 쓰는 모듈을 들이지 않는다.
"""

from __future__ import annotations

TARGET_FLOOR_RATE = "90.000"
_CANCELLED_STATUS = "공고취소"


def target_notice_predicate(alias: str) -> str:
    """`alias`가 공고의 최신 개정본일 때, 그 공고가 값을 만들 공고인지 묻는 조건이다."""
    return (
        f"{alias}.base_amount > 0 and {alias}.floor_rate = {TARGET_FLOOR_RATE} "
        f"and {alias}.opened_at is not null "
        f"and {alias}.source_status is distinct from '{_CANCELLED_STATUS}'"
    )
