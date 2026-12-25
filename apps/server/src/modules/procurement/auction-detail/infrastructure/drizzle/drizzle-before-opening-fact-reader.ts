/**
 * @module 책임: 공고 상세 개찰 전 칸의 계정 사실 port를 `app.bid_display_record`(마감 전 보인 마지막 값)와 `app.business_eat_observation`(넣은 금액)
 * 읽기로 구현한다.
 */
import { sql } from "drizzle-orm";
import type { Money, Temporal } from "@eatbid/domain";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { participationBeforeQuery } from "../../../infrastructure/drizzle/auction-participation-queries";
import { postgresInstant, type AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { baseRelativeBidRateValue, bigintValue, moneyValue } from "../../../infrastructure/drizzle/postgres-row-values";
import { NOTICE_SPLIT_RULE_VERSION } from "../../../shared/value-split/domain/plan-notice-split";
import type {
  BeforeOpeningFactReader,
  ServedValueMethod,
  ServedValueRecord,
} from "../../application/before-opening-fact-reader";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

interface ServedRow {
  readonly supplier_party_id: string | null;
  readonly method: ServedValueMethod;
  readonly method_version: string;
  readonly rate: string;
  readonly last_served_at: PostgresTimestamp;
}

interface ParticipationRow {
  readonly bid_count: number | string;
  readonly observed_at: PostgresTimestamp;
}

interface SubmittedRow {
  readonly registered_business_id: string;
  readonly submitted_amount: string;
}

function rowsOf<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

export class DrizzleBeforeOpeningFactReader implements BeforeOpeningFactReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  /**
   * 업체 줄(물은 업체)과 전국 규칙 계정 줄을 한 번에 읽고 열쇠마다 가장 나중 줄 하나를 고른다. "마감 전에 보인 마지막 값"이라 처음 보인 때가 마감
   * 전인 줄만 보고, 마감 뒤에도 같은 값을 다시 낸 줄이 있으면 마감 시각까지로 잘라 견준다.
   */
  async lastServedBefore(input: Parameters<BeforeOpeningFactReader["lastServedBefore"]>[0]): Promise<readonly ServedValueRecord[]> {
    const before = input.before.toString();
    const result = await this.database.execute(sql`
      select distinct on (coalesce(record.supplier_party_id, 0))
             record.supplier_party_id::text as supplier_party_id, record.method, record.method_version,
             record.first_base_relative_rate::text as rate, record.last_served_at
        from app.bid_display_record record
       where record.workspace_id = ${input.workspaceId}::bigint
         and record.auction_attempt_id = ${input.auctionAttemptId}::bigint
         and record.first_served_at < ${before}::timestamptz
         and (
           (record.supplier_party_id = any(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[])
             and record.method in ('learned', 'segment-pick', 'market-pick'))
           or (record.supplier_party_id is null and record.method = 'national-rule')
         )
       order by coalesce(record.supplier_party_id, 0),
                least(record.last_served_at, ${before}::timestamptz) desc,
                record.bid_display_record_id desc`);
    return rowsOf<ServedRow>(result).map((row) => {
      // 장부 열은 numeric(8,4)·not null이라 넷째 자리까지 그대로 옮긴다. 비어 있으면 표 정의와 어긋난 것이라 경계에서 실패한다.
      const baseRelativeRate = baseRelativeBidRateValue(row.rate);
      const lastServedAt = postgresInstant(row.last_served_at);
      if (baseRelativeRate === null || lastServedAt === null) throw new TypeError("Display ledger row lacks its rate or served time");
      return {
        supplierPartyId: row.supplier_party_id === null ? null : bigintValue(row.supplier_party_id),
        method: row.method,
        baseRelativeRate,
        lastServedAt,
        ...(row.method_version === NOTICE_SPLIT_RULE_VERSION ? { received: true as const } : {}),
      };
    });
  }

  /** 같은 (사업장, 공고) 관측이 여럿이면 가장 나중 관측의 금액이다 — 사장님이 금액을 고쳐 다시 넣었으면 고친 금액이 남는다(장부와 같은 규칙). */
  async submittedAmounts(input: Parameters<BeforeOpeningFactReader["submittedAmounts"]>[0]): Promise<ReadonlyMap<bigint, Money>> {
    if (input.registeredBusinessIds.length === 0) return new Map();
    const result = await this.database.execute(sql`
      select distinct on (observation.registered_business_id)
             observation.registered_business_id::text as registered_business_id,
             observation.submitted_amount::text as submitted_amount
        from app.business_eat_observation observation
       where observation.registered_business_id = any(${bigintArrayLiteral(input.registeredBusinessIds)}::bigint[])
         and observation.auction_attempt_id = ${input.auctionAttemptId}::bigint
         and observation.submitted_amount is not null
       order by observation.registered_business_id, observation.last_observed_at desc`);
    return new Map(rowsOf<SubmittedRow>(result).map((row) => [
      bigintValue(row.registered_business_id),
      moneyValue(row.submitted_amount, "KRW", true),
    ]));
  }

  async participationBefore(input: Parameters<BeforeOpeningFactReader["participationBefore"]>[0]): Promise<{ readonly bidCount: number; readonly observedAt: Temporal.Instant } | null> {
    const row = rowsOf<ParticipationRow>(await this.database.execute(participationBeforeQuery(input.auctionAttemptId, input.before)))[0];
    const observedAt = row === undefined ? null : postgresInstant(row.observed_at);
    return row === undefined || observedAt === null ? null : { bidCount: Number(row.bid_count), observedAt };
  }
}
