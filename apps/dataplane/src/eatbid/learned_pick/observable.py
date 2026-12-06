"""모듈 책임: 학습 맞춤(K2)이 대상 공고에서 읽는 입찰 시점 관측 열 목록을 dataplane의 한 곳에 둔다.

연구 채점대 `OBSERVABLE`과 같은 목록·같은 순서다. 대상 공고의 예정가격·투찰 수·경쟁자는 여기 없고 특징 코드도 그 값을
읽지 않는다(ADR 0062 결정 2, ADR 0076 Context). 서버는 값 줄이 쓴 개정본과 지금 최신 개정본의 이 열들이 모두 같을 때만
학습 맞춤 값을 쓴다(ADR 0076 결정 6) — 목록이 서버와 갈리면 바뀐 공고에 옛 값을 내므로 양쪽 테스트가 같은 목록을 지킨다.
"""

from __future__ import annotations

CODE_COLUMNS: tuple[str, ...] = (
    "eligibility_area",
    "location_sido",
    "location_sigungu",
    "award_method",
    "planned_price_method",
    "solo_bid_method",
    "item",
    "main_item_restriction",
    "certification_kind",
    "announcement_change_kind",
)
TIME_COLUMNS: tuple[str, ...] = ("announced_kst", "deadline_kst", "opened_kst")

OBSERVABLE: tuple[str, ...] = (
    "attempt_id",
    "floor_rate",
    "base_amount",
    "announced_kst",
    "deadline_kst",
    "opened_kst",
    "purchaser_organization_id",
    *CODE_COLUMNS,
    "has_category_label",
)
