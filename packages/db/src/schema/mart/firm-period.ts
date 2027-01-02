/**
 * @module 책임: 지난달까지 12달을 업체마다 한 줄로 미리 센 mart(`mart.firm_period_summary`)의 표 모양을 소유한다(ADR 0157).
 *
 * 같은 build의 `mart.firm_round_entry` 줄을 세어 만든다. 전국 업체를 한 화면에 세우는 목록이 열 때마다 수백만 줄을 세지 않게 하려는 표이고, 업체
 * 한 곳의 12달 합계가 필요한 다른 화면도 이 줄을 읽는다. 두 곳이 따로 세면 같은 업체의 수가 화면마다 달라진다.
 *
 * 세는 공고는 낙찰과 하한 위아래가 정해진 것(`awarded`, `above-floor`, `below-floor`)뿐이다. 유찰과 결과를 모르는 공고는 낙찰을 견줄 수 없어 투찰 수에도
 * 넣지 않는다.
 */
import { sql } from "drizzle-orm";
import { bigint, char, check, date, integer, numeric, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";
import { martMoney } from "./values.js";

/** 공고마다 `1 ÷ 참여 업체 수`를 더한 값이다. 소수 첫째 자리 반올림은 응답을 만들 때 한 번만 하므로 여기서는 끝자리를 넉넉히 둔다. */
const averageAwards = (name: string) => numeric(name, { precision: 18, scale: 12 });

export const firmPeriodSummary = martSchema.table(
  "firm_period_summary",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    // 개찰 시각(KST) 기준 기간의 첫날과 끝날이다. 둘 다 포함하고, build 시각이 든 달의 앞 12달이다.
    periodFromKst: date("period_from_kst").notNull(),
    periodThroughKst: date("period_through_kst").notNull(),
    // 이 기간에 가장 최근에 넣은 공고의 명단에 적힌 상호 원문이다. 이름은 관측일 뿐 조인에 쓰지 않는다(AGENTS 2).
    supplierLabel: text("supplier_label"),
    bidCount: integer("bid_count").notNull(),
    awardedCount: integer("awarded_count").notNull(),
    averageAwardCount: averageAwards("average_award_count").notNull(),
    // 낙찰 업체 바로 다음 값으로 넣어 놓친 공고다. 같은 값이 여럿이면 모두 센다.
    nextRankCount: integer("next_rank_count").notNull(),
    belowFloorCount: integer("below_floor_count").notNull(),
    // 낙찰한 공고의 투찰 금액 합이다. 금액을 관측하지 못한 낙찰이 하나라도 있으면 합을 모르는 것이라 null이다.
    awardedAmount: martMoney("awarded_amount"),
    currency: char("currency", { length: 3 }),
    lastOpenedAt: timestamp("last_opened_at", { withTimezone: true }).notNull(),
    // 하한율에 이 배수를 곱한 값보다 높게 넣은 투찰을 따로 센다. 배수는 운영자가 정하고(`app.operator_firm_list_rule_change`) build가 센 값을 줄에 함께
    // 남긴다. 정하지 않았으면 네 열이 모두 null이고 0이 아니다.
    highBidFloorMultiplier: numeric("high_bid_floor_multiplier", { precision: 6, scale: 4 }),
    highBidCount: integer("high_bid_count"),
    highBidAwardedCount: integer("high_bid_awarded_count"),
    highBidAverageAwardCount: averageAwards("high_bid_average_award_count"),
    // eatbid가 값을 내는 하한율의 공고에 넣은 투찰 수다. 하한율을 모르는 공고는 어느 쪽인지 말할 수 없어 따로 센다. 이 열이 생기기 전의 build는 둘 다
    // null이고 0건이 아니다.
    recommendableBidCount: integer("recommendable_bid_count"),
    unknownFloorBidCount: integer("unknown_floor_bid_count"),
    // 넣은 공고가 열리는 자리 지역이다(ADR 0152 결정 4, 체계 `eat:eligibility-area`). 도 `전체`로만 열린 공고는 자리 하나가 아니라서 들지 않는다.
    seatAreaCodeValueIds: bigint("seat_area_code_value_ids", { mode: "bigint" }).array().notNull(),
    // 그 가운데 가장 많이 넣은 지역과 그 수다. 같으면 코드가 앞선 지역이다.
    mainAreaCodeValueId: bigint("main_area_code_value_id", { mode: "bigint" }),
    mainAreaBidCount: integer("main_area_bid_count"),
    // 품목이 하나인 공고와 둘 이상인 공고의 수다. 나머지는 품목을 모르는 공고다.
    singleItemBidCount: integer("single_item_bid_count").notNull(),
    severalItemBidCount: integer("several_item_bid_count").notNull(),
    // 품목이 하나인 공고에서 많이 나온 품목 둘이다(`eatbid:auction-item`).
    firstItemCodeValueId: bigint("first_item_code_value_id", { mode: "bigint" }),
    firstItemBidCount: integer("first_item_bid_count"),
    secondItemCodeValueId: bigint("second_item_code_value_id", { mode: "bigint" }),
    secondItemBidCount: integer("second_item_bid_count"),
  },
  (table) => [
    primaryKey({ name: "firm_period_summary_pkey", columns: [table.buildId, table.supplierPartyId] }),
    check("firm_period_summary_period_ordered", sql`${table.periodFromKst} <= ${table.periodThroughKst}`),
    check(
      "firm_period_summary_counts_consistent",
      sql`${table.bidCount} >= 1
        and ${table.awardedCount} >= 0 and ${table.nextRankCount} >= 0 and ${table.belowFloorCount} >= 0
        and ${table.awardedCount} + ${table.nextRankCount} + ${table.belowFloorCount} <= ${table.bidCount}
        and ${table.averageAwardCount} > 0 and ${table.averageAwardCount} <= ${table.bidCount}
        and ${table.singleItemBidCount} >= 0 and ${table.severalItemBidCount} >= 0
        and ${table.singleItemBidCount} + ${table.severalItemBidCount} <= ${table.bidCount}`,
    ),
    check(
      "firm_period_summary_currency_with_amount",
      sql`(${table.awardedAmount} is null) = (${table.currency} is null)`,
    ),
    check(
      "firm_period_summary_high_bids_whole",
      sql`(${table.highBidFloorMultiplier} is null and ${table.highBidCount} is null
          and ${table.highBidAwardedCount} is null and ${table.highBidAverageAwardCount} is null)
        or (${table.highBidFloorMultiplier} is not null and ${table.highBidCount} is not null
          and ${table.highBidAwardedCount} is not null and ${table.highBidAverageAwardCount} is not null
          and ${table.highBidAwardedCount} <= ${table.highBidCount} and ${table.highBidCount} <= ${table.bidCount})`,
    ),
    check(
      "firm_period_summary_recommendable_whole",
      sql`(${table.recommendableBidCount} is null and ${table.unknownFloorBidCount} is null)
        or (${table.recommendableBidCount} is not null and ${table.unknownFloorBidCount} is not null
          and ${table.recommendableBidCount} >= 0 and ${table.unknownFloorBidCount} >= 0
          and ${table.recommendableBidCount} + ${table.unknownFloorBidCount} <= ${table.bidCount})`,
    ),
    check(
      "firm_period_summary_main_area_whole",
      sql`(${table.mainAreaCodeValueId} is null) = (${table.mainAreaBidCount} is null)
        and (${table.mainAreaCodeValueId} is null) = (cardinality(${table.seatAreaCodeValueIds}) = 0)`,
    ),
    check(
      "firm_period_summary_items_whole",
      sql`(${table.firstItemCodeValueId} is null) = (${table.firstItemBidCount} is null)
        and (${table.secondItemCodeValueId} is null) = (${table.secondItemBidCount} is null)
        and (${table.firstItemCodeValueId} is null) = (${table.singleItemBidCount} = 0)
        and (${table.secondItemCodeValueId} is null or ${table.firstItemCodeValueId} is not null)`,
    ),
  ],
);
