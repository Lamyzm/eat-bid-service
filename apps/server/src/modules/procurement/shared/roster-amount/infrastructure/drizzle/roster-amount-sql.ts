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
 * 같은 금액을 명단을 훑지 않는 조회에 붙이는 세 조각이다. 바깥은 (회차, 업체)마다 한 줄이라 그대로 붙이면 같은 낙찰 줄을 사업장 수만큼 다시 찾는다.
 * 회차의 첫 업체 줄에서만 찾고 그 회차의 다른 줄에 나눠 준다.
 *
 * 회차마다 한 줄인 관계에 먼저 붙이면 읽는 수는 같지만 planner가 회차 수를 크게 보아 추정 비용이 두 배가 되고, JIT 최적화 문턱(50만)을 넘는다.
 * 명단을 훑는 조회에는 `awardedBidAmount`를 쓴다. 이 조각을 쓰면 색인을 한 번 더 읽어 읽기 상한을 넘긴다(`operation-budgets.ts`).
 */
export const awardedBidOnce = {
  /** (회차, 업체)로 묶는 CTE의 칸이다. 회차 안에서 몇째 업체 줄인지 센다. */
  turnColumn: (round: SQL, party: SQL): SQL =>
    sql`row_number() over (partition by ${round}.auction_revision_id order by ${party}.supplier_party_id) as round_turn`,
  /**
   * 그 CTE(`own`)와 낙찰 결정(`award`) 뒤에 붙인다. 첫 줄이 아니면 조건이 바깥 줄만 보고 거짓이 되어 색인을 읽지 않는다. `limit 1`은 답을 바꾸지
   * 않고, planner가 명단 표 전체를 훑는 계획을 고르지 못하게 한다.
   */
  join: (own: SQL, award: SQL): SQL => sql`
      left join lateral (
        select awarded.effective_amount
          from core.bid_submission awarded
         where ${own}.round_turn = 1
           and awarded.auction_revision_id = ${award}.auction_revision_id
           and awarded.roster_ordinal = ${award}.awarded_roster_ordinal
           and awarded.opened_at = ${own}.opened_at
         limit 1
      ) awarded_bid on true`,
  amount: (own: SQL): SQL => sql`max(awarded_bid.effective_amount) over (partition by ${own}.auction_revision_id)`,
} as const;
