/**
 * @module 책임: 개찰 전 넣은 공고 port를 확장이 남긴 eaT 관측(`app.business_eat_observation`)과 공고 최신 개정본의 개찰 시각과 기초금액으로 구현한다(#1334).
 *
 * "넣음"은 넣은 금액이 있는 관측이다. 홈·결과 장부(`drizzle-my-auction-ledger-reader.ts`), 공고 상세(`drizzle-before-opening-fact-reader.ts`),
 * 지역 낙찰(`drizzle-area-awards-reader.ts`)과 같은 규칙이라 바꾸면 넷을 함께 고친다. 개찰 전 판정은 다르다. 장부는 회차 요약 mart에 있는 공고만 읽는데 그
 * mart는 하루 몇 번만 새로 만들어, 아침에 올라온 공고에 넣어도 다음 build까지 표시가 없다. 그래서 여기서는 개정본의 개찰 시각을 바로 읽는다.
 */
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { postgresInstant } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { bigintValue, moneyValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type { EnteredAuctionReader, EnteredAuctionRecord } from "../../application/entered-auction-reader";

type EnteredRow = Readonly<{
  auction_attempt_id: string;
  // id와 금액은 문자열이다. json 숫자로 오면 driver가 bigint와 소수 자리를 잃는다(ADR 0018).
  bids: readonly { readonly businessId: string; readonly amount: string }[];
  base_amount: string | null;
  currency: string | null;
  observed_at: Parameters<typeof postgresInstant>[0];
}>;

export function enteredAuctionsQuery(input: Parameters<EnteredAuctionReader["listBeforeOpening"]>[1]): SQL {
  // workspace와 사업장을 함께 건다. workspace는 (workspace, 마지막 관측 시각) 색인을 타게 하고, 등록과 workspace의 짝이 어긋난 줄이 생겨도 다른
  // 계정의 투찰이 새지 않게 한다.
  return sql`
    with bids as materialized (
      -- 같은 (공고, 사업장) 관측이 여럿이면 가장 나중 관측의 금액이다. 사장님이 금액을 고쳐 다시 넣었으면 고친 금액이 남는다(장부와 같은 규칙).
      select distinct on (observation.auction_attempt_id, observation.registered_business_id)
             observation.auction_attempt_id, observation.registered_business_id, observation.submitted_amount, observation.last_observed_at
        from app.business_eat_observation observation
       where observation.workspace_id = ${input.workspaceId}::bigint
         and observation.last_observed_at >= ${input.observedFrom.toString()}::timestamptz
         and observation.registered_business_id = any(${bigintArrayLiteral(input.registeredBusinessIds)}::bigint[])
         and observation.submitted_amount is not null
       order by observation.auction_attempt_id, observation.registered_business_id, observation.last_observed_at desc
    ), entered as materialized (
      select bids.auction_attempt_id,
             json_agg(json_build_object('businessId', bids.registered_business_id::text, 'amount', bids.submitted_amount::text)) as bids,
             max(bids.last_observed_at) as observed_at
        from bids
       group by bids.auction_attempt_id
    )
    select entered.auction_attempt_id::text as auction_attempt_id, entered.bids, entered.observed_at,
           latest.base_amount::text as base_amount, latest.currency
      from entered
      left join lateral (
        select revision.opened_at, revision.base_amount, revision.currency
          from core.auction_revision revision
         where revision.auction_attempt_id = entered.auction_attempt_id
         order by ${latestRevisionOrder("revision")}
         limit 1
      ) latest on true
     where latest.opened_at is null or latest.opened_at > ${input.asOf.toString()}::timestamptz
     order by entered.observed_at desc, entered.auction_attempt_id desc
     limit ${input.limit}`;
}

export class DrizzleEnteredAuctionReader implements EnteredAuctionReader {
  async listBeforeOpening(
    snapshot: TransactionHandle,
    input: Parameters<EnteredAuctionReader["listBeforeOpening"]>[1],
  ): Promise<readonly EnteredAuctionRecord[]> {
    if (input.registeredBusinessIds.length === 0) return [];
    return (await rowsOf<EnteredRow>(snapshot, enteredAuctionsQuery(input))).map((row) => {
      const observedAt = postgresInstant(row.observed_at);
      if (observedAt === null) throw new TypeError("Entered auction row lacks its observed time");
      return {
        auctionAttemptId: bigintValue(row.auction_attempt_id),
        bids: row.bids.map((bid) => ({ registeredBusinessId: bigintValue(bid.businessId), amount: moneyValue(bid.amount, "KRW", true) })),
        baseAmount: row.base_amount === null || row.currency === null ? null : moneyValue(row.base_amount, row.currency, true),
        observedAt,
      };
    });
  }
}
