/** @module 책임: 업체 목록 기준을 `app`의 추가 전용 이력에 한 줄 더한다(ADR 0157 결정 4). */
import { sql } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { at, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import type { AddedFirmListRule, FirmListRuleWriter } from "../../application/set-firm-list-rule";

export class DrizzleFirmListRuleWriter implements FirmListRuleWriter {
  async addRule(transaction: TransactionHandle, input: AddedFirmListRule): Promise<void> {
    const { rule } = input;
    await (transactionDatabase(transaction) as AccountDatabase).execute(sql`
      insert into app.operator_firm_list_rule_change (
        minimum_bid_count, minimum_average_award_count, award_share_below, active_within_days,
        high_bid_floor_multiplier, single_seat_share, excluded_area_code_value_ids, recommendable_share_below,
        changed_by_principal_id, changed_at
      ) values (
        ${rule.minimumBidCount}, ${rule.minimumAverageAwardCount}::numeric, ${rule.awardShareBelow}::numeric, ${rule.activeWithinDays},
        ${rule.highBidFloorMultiplier}::numeric, ${rule.singleSeatShare}::numeric,
        ${bigintArrayLiteral(rule.excludedAreaCodeValueIds)}::bigint[], ${rule.recommendableShareBelow}::numeric,
        ${input.actorPrincipalId}::bigint, ${at(input.at)}
      )
    `);
  }
}
