/**
 * @module 책임: 명단에 적힌 투찰 금액(`effective_amount`)을 고르는 SQL 조각 — 가장 낮은 투찰 줄의 금액과 낙찰 줄의 금액 — 과, 그것을 회차마다 한 번만 읽는 조각을 소유한다(#1604).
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
 * 명단을 훑지 않는 조회에서 낙찰 결정이 가리키는 명단 줄 하나의 금액을 `awarded_bid.effective_amount`로 붙인다. `round`는 개정본 번호와 개찰 시각을 갖는
 * 관계이고 `award`는 `core.award_decision`의 별칭이다. 결정이 없으면 순번이 null이라 색인을 읽지 않는다. limit 1은 답을 바꾸지 않는다(순번은 개정본 안에서
 * 하나다). planner가 표 전체를 훑는 계획을 고르지 못하게 한다. `sharesWithRoundFacts`도 같은 줄을 찾지만, 회차의 첫 업체 줄이 아니면 읽지 않는 조건이 더 있고
 * 그 꼴로 시간을 쟀으므로 합치지 않는다.
 */
export function awardedBidLateral(round: SQL, award: SQL): SQL {
  return sql`
      left join lateral (
        select awarded.effective_amount
          from core.bid_submission awarded
         where awarded.auction_revision_id = ${round}.auction_revision_id
           and awarded.opened_at = ${round}.opened_at
           and awarded.roster_ordinal = ${award}.awarded_roster_ordinal
         limit 1
      ) awarded_bid on true`;
}

/** 한 회차의 줄을 나누는 열이다. 업체 몫을 묶는 순서와 같아야 planner가 묶으며 세운 순서를 그대로 쓰고 다시 정렬하지 않는다. */
function ofRound(rows: SQL): SQL {
  return sql`partition by ${rows}.auction_attempt_id, ${rows}.auction_revision_id, ${rows}.opened_at`;
}

/** 회차 안에서 몇째 업체 줄인지 세는 칸이다. (공고, 개정본, 개찰 시각, 업체)로 묶는 CTE에 둔다. */
export function shareTurn(round: SQL, party: SQL): SQL {
  return sql`row_number() over (${ofRound(round)} order by ${party}.supplier_party_id) as share_turn`;
}

/**
 * 회차의 명단에서 읽는 것(낙찰 금액, 결정이 없는 회차의 하한 위 최저 투찰과 업체 수)을 (회차, 업체)마다 한 줄인 `shares`에 붙인다. `shares`는 `shareTurn`과
 * `floor_rate` 칸을 갖는 CTE의 별칭이고, `validBidColumns`는 명단 별칭 `bid`를 훑는 집계다.
 *
 * 회차의 첫 업체 줄에서만 읽고 그 회차의 다른 줄에 나눠 준다. 줄마다 읽으면 사업장 열 곳이 함께 넣은 공고에서 같은 명단을 열 번 훑는다. 지어낸 10만
 * 줄에서 1년 조회의 CPU 시간이 2.0초에서 1.3초로 줄었다. 회차마다 한 줄인 관계에 먼저 붙이는 꼴은 planner의 추정 비용이 두 배가 되어 JIT 최적화
 * 문턱(50만)을 넘는다.
 */
export function sharesWithRoundFacts(shares: SQL, validBidColumns: SQL): SQL {
  const shared = (column: SQL) => sql`max(${column}) over (${ofRound(shares)})`;
  return sql`
      select ${shares}.*, ${shared(sql`awarded_bid.effective_amount`)} as award_amount,
             ${shared(sql`roster.lowest_valid_rate`)} as round_lowest_rate, ${shared(sql`roster.lowest_valid_amount`)} as round_lowest_amount,
             ${shared(sql`roster.valid_supplier_count`)} as round_valid_suppliers
        from ${shares}
        -- 첫 줄이 아니면 조건이 바깥 줄만 보고 거짓이 되어 색인을 읽지 않는다. limit 1은 답을 바꾸지 않는다. planner가 이 조건을 바깥으로 빼거나
        -- 표 전체를 훑는 계획을 고르지 못하게 한다. 아래 셋이 같다(결정은 개정본마다 하나다).
        left join lateral (
          select decision.supplier_party_id, decision.awarded_rate, decision.awarded_roster_ordinal
            from core.award_decision decision
           where ${shares}.share_turn = 1
             and decision.auction_revision_id = ${shares}.auction_revision_id
           limit 1
        ) award on true
        left join lateral (
          select awarded.effective_amount
            from core.bid_submission awarded
           where ${shares}.share_turn = 1
             and awarded.auction_revision_id = ${shares}.auction_revision_id
             and awarded.opened_at = ${shares}.opened_at
             and awarded.roster_ordinal = award.awarded_roster_ordinal
           limit 1
        ) awarded_bid on true
        left join lateral (
          select ${validBidColumns}
            from core.bid_submission bid
           where ${shares}.share_turn = 1
             -- 결정이 판정에 쓰일 만큼 관측된 회차는 명단을 훑지 않는다. 행 매핑(awardDecisionOf)이 결정으로 읽는 조건과 같아야 한다.
             and not (award.supplier_party_id is not null and award.awarded_rate is not null)
             and bid.auction_revision_id = ${shares}.auction_revision_id
             and bid.opened_at = ${shares}.opened_at
        ) roster on true`;
}
