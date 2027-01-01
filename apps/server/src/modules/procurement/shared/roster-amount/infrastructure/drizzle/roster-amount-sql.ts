/**
 * @module 책임: 명단에 적힌 투찰 금액(`effective_amount`)을 고르는 SQL 조각 — 가장 낮은 투찰 줄의 금액과 낙찰 줄의 금액 — 을 소유한다(#1604).
 *
 * 장부, 결과 기간, 홈, 개찰일, 값 배정이 같은 투찰에 같은 금액을 보이려면 어느 줄의 어느 열을 읽을지가 한 곳에 있어야 한다. `amount`(원천 계산값)와
 * 낙찰 결정 표의 `awarded_amount`는 쓰지 않는다. 둘은 같은 원천 칸이고 무효 투찰에 1e13대 자리표시자가 들어 있다(ADR 0041).
 */
import { sql, type SQL } from "drizzle-orm";

/**
 * 같은 투찰률의 줄이 여럿일 때 고르는 순서다. 투찰률은 소수 셋째 자리에서 버린 값이라 금액이 달라도 같을 수 있다. 그때는 금액이 낮은 줄이 더 낮은
 * 투찰이다. 금액이 없는 줄은 뒤로 간다.
 */
export function lowestBidOrder(bid: SQL): SQL {
  return sql`${bid}.bid_rate, ${bid}.effective_amount`;
}

/**
 * 조건에 맞는 투찰 가운데 가장 낮은 줄의 금액이다. 같은 조건의 `min(bid_rate)`와 같은 줄을 가리킨다. 명단에 금액이 없으면 null이다. 배열은 앞 칸부터
 * 견주고 null을 가장 뒤에 세우므로 `lowestBidOrder`와 같은 순서이면서, 회차마다 명단을 정렬하지 않고 한 번 훑어 고른다.
 */
export function lowestBidAmount(bid: SQL, condition: SQL): SQL {
  return sql`(min(array[${bid}.bid_rate, ${bid}.effective_amount]) filter (where ${condition}))[2]`;
}

/**
 * 낙찰 결정이 가리키는 명단 줄의 금액이다. 회차의 명단을 이미 훑는 집계 안에서 고른다. `award`는 `core.award_decision`의 별칭이다. 명단 순번은 개정본
 * 안에서 하나라 `max`는 그 한 줄의 금액이다.
 */
export function awardedBidAmount(bid: SQL, award: SQL): SQL {
  return sql`max(${bid}.effective_amount) filter (where ${bid}.roster_ordinal = ${award}.awarded_roster_ordinal)`;
}

/**
 * 같은 금액을 명단을 훑지 않는 조회에 `awarded_bid.effective_amount`로 붙인다. `round`는 회차마다 한 줄인 관계의 별칭이고 `auction_revision_id`와
 * `opened_at`을 갖는다. 업체 줄에 붙이면 같은 회차를 사업장 수만큼 다시 찾는다(사업장 열 곳, 지어낸 10만 줄의 전체 기간 조회가 7초에서 11초가 됐다).
 * 명단을 훑는 조회에 쓰면 회차마다 색인을 한 번 더 읽어 읽기 상한을 넘긴다(`operation-budgets.ts`).
 *
 * `limit 1`은 답을 바꾸지 않는다. 회차마다 색인 한 번으로 고정해 planner가 명단 표 전체를 훑는 계획을 고르지 못하게 한다.
 */
export function awardedBidLateral(round: SQL): SQL {
  return sql`
        left join lateral (
          select awarded.effective_amount
            from core.award_decision decision
            join core.bid_submission awarded
              on awarded.auction_revision_id = decision.auction_revision_id
             and awarded.roster_ordinal = decision.awarded_roster_ordinal
           where decision.auction_revision_id = ${round}.auction_revision_id
             and awarded.opened_at = ${round}.opened_at
           limit 1
        ) awarded_bid on true`;
}
