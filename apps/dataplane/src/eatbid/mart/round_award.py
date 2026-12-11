"""모듈 책임: 공고 시도마다 최신 개정본을 고르고 그 개정본의 낙찰 판정을 붙이는 SQL 조각을 회차 요약과 업체 이력이 함께 쓰도록 한곳에 둔다.

두 mart가 같은 공고에 다른 낙찰자를 내면 공고 상세·학교 페이지와 업체 상세가 서로 다른 사실을 말한다(ADR 0099 결정 2). 조각이 둘이면
어느 날 한쪽만 고쳐진다. 그래서 두 빌더는 이 문자열을 그대로 끼워 쓰고, 통합 시험이 두 mart의 낙찰자가 같은지 맞대어 본다.
"""

from __future__ import annotations

from eatbid.mart.latest_revision import latest_revision_order

# `latest` CTE다. 공고 시도마다 최신 개정본 한 줄이다(ADR 0065). 열은 두 빌더가 쓰는 것의 합집합이다 — 한쪽이 열을 더 원하면 여기에
# 더한다. 고르는 규칙(어느 개정본이 최신인가)은 열 목록과 무관하게 한 줄이다.
LATEST_REVISION_CTE = f"""
latest as (
  select distinct on (revision.auction_attempt_id)
         revision.auction_revision_id,
         revision.auction_attempt_id,
         revision.announced_at,
         revision.opened_at,
         revision.floor_rate,
         revision.base_amount,
         revision.planned_amount,
         revision.currency,
         revision.source_category_label,
         revision.lineage_observed
    from core.auction_revision as revision
   order by revision.auction_attempt_id, {latest_revision_order("revision")}
)"""

# 최신 개정본의 낙찰 판정이다. 판정 행은 개정본당 0 또는 1이고(`award_decision_auction_revision_key`), eaT 결과 상태 낙찰(`BID_STT` 002)
# 행에서만 생긴다(`source/eat/roster.py`). 이 조인 밖에서 낙찰자를 계산으로 정하지 않는다 — 웹의 대체 규칙(`winnerOrdinal`)이나 장부의
# `하한 위 최저`는 이 조각이 아니다.
LATEST_AWARD_JOIN = """
left join core.award_decision as award
  on award.auction_revision_id = latest.auction_revision_id"""
