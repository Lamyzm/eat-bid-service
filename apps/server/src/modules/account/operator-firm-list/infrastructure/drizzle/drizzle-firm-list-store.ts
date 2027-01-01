/** @module 책임: 운영자 업체 목록 port를 `app`의 기준 이력과 운영 기록, `core` 코드표로 구현한다(ADR 0157). */
import { auctionItemAtomSchema, CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { canonicalDecimal, ratio } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import { bigintArrayLiteral, joinedBigints } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../../../procurement/application/auction-reader";
import { at, identifier, instantOf, rows, UTC_INSTANT_FORMAT, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import { businessNumberCandidates } from "../../../shared/registered-businesses/infrastructure/drizzle/customer-business-queries";
import type { FirmListRuleRecord, FirmListStore } from "../../application/firm-list-store";

interface RuleRow {
  readonly minimum_bid_count: number;
  readonly minimum_average_award_count: string;
  readonly award_share_below: string;
  readonly active_within_days: number;
  readonly high_bid_floor_multiplier: string;
  readonly single_seat_share: string;
  readonly excluded_area_code_value_ids: string;
  readonly changed_at: string;
}

const database = (transaction: TransactionHandle) => transactionDatabase(transaction) as AccountDatabase;

export class DrizzleFirmListStore implements FirmListStore {
  async currentRule(transaction: TransactionHandle): Promise<FirmListRuleRecord | null> {
    const [row] = rows<RuleRow>(await database(transaction).execute(sql`
      select minimum_bid_count, minimum_average_award_count::text, award_share_below::text, active_within_days,
             high_bid_floor_multiplier::text, single_seat_share::text,
             array_to_string(excluded_area_code_value_ids, ',') as excluded_area_code_value_ids,
             to_char(changed_at at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as changed_at
        from app.operator_firm_list_rule_change
       order by operator_firm_list_rule_change_id desc
       limit 1
    `));
    return row === undefined ? null : {
      minimumBidCount: row.minimum_bid_count,
      minimumAverageAwardCount: canonicalDecimal(row.minimum_average_award_count, 1),
      awardShareBelow: ratio(canonicalDecimal(row.award_share_below, 6)),
      activeWithinDays: row.active_within_days,
      highBidFloorMultiplier: canonicalDecimal(row.high_bid_floor_multiplier, 4),
      singleSeatShare: ratio(canonicalDecimal(row.single_seat_share, 6)),
      excludedAreaCodeValueIds: joinedBigints(row.excluded_area_code_value_ids),
      changedAt: instantOf(row.changed_at),
    };
  }

  async supplierPartiesOf(transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<ReadonlySet<bigint>> {
    return new Set(rows<{ supplier_party_id: string }>(await database(transaction).execute(sql`
      select distinct supplier.supplier_party_id::text
        from app.registered_business registration
        join core.code_scheme scheme on scheme.namespace = ${CODE_SCHEME_NAMES.businessNumber}
        join core.code_value value on value.code_scheme_id = scheme.code_scheme_id and value.code in ${businessNumberCandidates}
        join core.supplier_party supplier on supplier.business_number_code_value_id = value.code_value_id
       where registration.revoked_at is null
         and registration.workspace_id = any(${bigintArrayLiteral(workspaceIds)}::bigint[])
    `)).map((row) => identifier(row.supplier_party_id)));
  }

  async declinedSupplierParties(transaction: TransactionHandle): Promise<ReadonlySet<bigint>> {
    return new Set(rows<{ supplier_party_id: string }>(await database(transaction).execute(sql`
      select latest.supplier_party_id::text
        from (select distinct on (supplier_party_id) supplier_party_id, declined
                from app.sales_decline_change
               order by supplier_party_id, sales_decline_change_id desc) latest
       where latest.declined
    `)).map((row) => identifier(row.supplier_party_id)));
  }

  async occupiedSeats(transaction: TransactionHandle): ReturnType<FirmListStore["occupiedSeats"]> {
    return rows<{ area_code_value_id: string; item: string }>(await database(transaction).execute(sql`
      select distinct seat.region_code_value_id::text as area_code_value_id, item.code::text as item
        from app.account_seat seat
        join core.code_value item on item.code_value_id = seat.item_code_value_id
       where seat.removed_at is null
    `)).map((row) => ({ areaCodeValueId: identifier(row.area_code_value_id), item: auctionItemAtomSchema.parse(row.item) }));
  }

  async describeAreas(transaction: TransactionHandle, codeValueIds: readonly bigint[]): Promise<readonly CodeReferenceRecord[]> {
    if (codeValueIds.length === 0) return [];
    return rows<{ code_value_id: string; code: string; scheme: string; label: string | null }>(await database(transaction).execute(sql`
      select area.code_value_id::text, area.code::text, scheme.namespace::text as scheme,
             (select observation.label from core.code_label_observation observation
               where observation.code_value_id = area.code_value_id
               order by observation.observed_at desc, observation.code_label_observation_id desc limit 1) as label
        from core.code_value area
        join core.code_scheme scheme on scheme.code_scheme_id = area.code_scheme_id
       where area.code_value_id = any(${bigintArrayLiteral(codeValueIds)}::bigint[])
       order by area.code
    `)).map((row) => ({ codeValueId: identifier(row.code_value_id), code: row.code, scheme: row.scheme, label: row.label }));
  }

  async addRule(transaction: TransactionHandle, input: Parameters<FirmListStore["addRule"]>[1]): Promise<void> {
    const { rule } = input;
    await database(transaction).execute(sql`
      insert into app.operator_firm_list_rule_change (
        minimum_bid_count, minimum_average_award_count, award_share_below, active_within_days,
        high_bid_floor_multiplier, single_seat_share, excluded_area_code_value_ids, changed_by_principal_id, changed_at
      ) values (
        ${rule.minimumBidCount}, ${rule.minimumAverageAwardCount}::numeric, ${rule.awardShareBelow}::numeric, ${rule.activeWithinDays},
        ${rule.highBidFloorMultiplier}::numeric, ${rule.singleSeatShare}::numeric,
        ${bigintArrayLiteral(rule.excludedAreaCodeValueIds)}::bigint[], ${input.actorPrincipalId}::bigint, ${at(input.at)}
      )
    `);
  }
}
