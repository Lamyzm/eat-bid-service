/**
 * @module 책임: 운영자가 업체 목록을 나누고 거르는 기준을 바꾼 이력을 소유한다. 마지막 줄이 지금 값이다(ADR 0157 결정 4).
 *
 * 저장소가 공개라 기준 숫자를 코드에 적지 않는다. 줄이 없으면 정하지 않은 것이고, 기본값으로 메우지 않는다. 값은 운영자 화면에서만 읽고 쓴다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, integer, numeric, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

/** `전부`에 견준 몫이다. 0과 1 사이이고 퍼센트 글로 저장하지 않는다(AGENTS 15). */
const share = (name: string) => numeric(name, { precision: 7, scale: 6 });

export const operatorFirmListRuleChange = appSchema.table(
  "operator_firm_list_rule_change",
  {
    operatorFirmListRuleChangeId: bigint("operator_firm_list_rule_change_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity({ name: "operator_firm_list_rule_change_id_seq" })
      .primaryKey(),
    // `많이 넣는 업체`로 볼 가장 적은 투찰 수다.
    minimumBidCount: integer("minimum_bid_count").notNull(),
    // 낙찰을 평균과 견줄 수 있는 가장 적은 평균 낙찰 수다. 평균이 작으면 한두 건 차이로 비율이 크게 흔들린다.
    minimumAverageAwardCount: numeric("minimum_average_award_count", { precision: 6, scale: 1 }).notNull(),
    // 낙찰이 평균의 이 몫보다 적으면 `낙찰이 적은 업체`다.
    awardShareBelow: share("award_share_below").notNull(),
    // 기간 끝날에서 이 날수 안에 넣은 공고가 있어야 지금도 넣는 업체로 본다.
    activeWithinDays: integer("active_within_days").notNull(),
    // 하한율에 곱하는 배수다. 밤 build가 읽어 세므로 바꾼 뒤 다음 build부터 반영된다.
    highBidFloorMultiplier: numeric("high_bid_floor_multiplier", { precision: 6, scale: 4 }).notNull(),
    // 넣은 공고 가운데 한 지역과 한 품목의 몫이 모두 이 이상이면 그 자리에만 넣는 업체로 본다.
    singleSeatShare: share("single_seat_share").notNull(),
    // 넣은 공고 가운데 eatbid가 값을 내는 공고의 몫이 이보다 적은 업체는 목록에서 뺀다. null이면 이 조건으로는 빼지 않는다.
    recommendableShareBelow: share("recommendable_share_below"),
    // 이 지역에 한 건이라도 넣은 업체는 목록에서 뺀다. 자리 지역의 code value다(체계 `eat:eligibility-area`).
    excludedAreaCodeValueIds: bigint("excluded_area_code_value_ids", { mode: "bigint" }).array().notNull(),
    changedByPrincipalId: bigint("changed_by_principal_id", { mode: "bigint" }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "operator_firm_list_rule_change_changed_by_fkey",
      columns: [table.changedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    check(
      "operator_firm_list_rule_change_counts_positive",
      sql`${table.minimumBidCount} >= 1 and ${table.minimumAverageAwardCount} > 0 and ${table.activeWithinDays} between 1 and 366`,
    ),
    check(
      "operator_firm_list_rule_change_shares_between",
      sql`${table.awardShareBelow} > 0 and ${table.awardShareBelow} <= 1
        and ${table.singleSeatShare} > 0 and ${table.singleSeatShare} <= 1`,
    ),
    check(
      "operator_firm_list_rule_change_recommendable_share_between",
      sql`${table.recommendableShareBelow} > 0 and ${table.recommendableShareBelow} <= 1`,
    ),
    // 1이면 하한율 그대로라 거의 모든 투찰이 걸린다.
    check("operator_firm_list_rule_change_multiplier_above_floor", sql`${table.highBidFloorMultiplier} > 1`),
  ],
);
