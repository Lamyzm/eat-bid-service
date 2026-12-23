/**
 * @module 책임: 개찰일 목록의 SQL 둘 — 1년 치 공고의 날짜·시도별 수, 업체들이 넣은 공고의 날짜·시도별 수 — 을 소유한다. 공고를 고르는 조건은 하루
 * 응답의 것을 그대로 쓴다.
 */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { KST_TIME_ZONE } from "../../../domain/kst-month";
import type { OpeningDayListWindow } from "../../application/opening-day-list-reader";
import { windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { openingRounds, selectableRound } from "./opening-day-query";

/** 개찰 예정 시각이 속한 KST 날짜다. UTC 날짜로 묶으면 09시 앞 개찰이 전날로 간다. */
const openingDay = sql`(summary.opened_at at time zone ${sql.raw(`'${KST_TIME_ZONE}'`)})::date`;

export function openingDayListQuery(input: OpeningDayListWindow & { readonly buildId: bigint }): SQL {
  return sql`
      select ${openingDay}::text as day, summary.region_sido_code_value_id as sido_id, count(*)::integer as count,
             (count(*) filter (where summary.winner_supplier_party_id is not null
                                 and summary.opened_at <= ${input.publishedThrough.toString()}::timestamptz))::integer as awarded_count
      ${openingRounds(input)}
       group by 1, 2`;
}

/**
 * 업체·개찰 시각 색인에서 출발한다. 회차 요약에서 출발하면 넣지 않은 공고까지 1년 치를 읽는다. 활성 build가 고정한 개정본의 줄만 세어 하루 응답의 내
 * 줄과 같은 공고가 되게 한다.
 */
export function myOpeningDayListQuery(input: OpeningDayListWindow & {
  readonly buildId: bigint;
  readonly supplierPartyIds: readonly bigint[];
}): SQL {
  return sql`
    with own_round as materialized (
      select distinct bid.auction_attempt_id, bid.auction_revision_id
        from core.bid_submission bid
       where bid.supplier_party_id = any(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[])
         and ${windowPredicate(sql`bid.opened_at`, input)}
         and bid.opened_at <= ${input.publishedThrough.toString()}::timestamptz
    )
    select ${openingDay}::text as day, summary.region_sido_code_value_id as sido_id, count(*)::integer as count
      from own_round
      join mart.org_round_summary summary
        on summary.build_id = ${input.buildId}::bigint
       and summary.auction_attempt_id = own_round.auction_attempt_id
       and summary.auction_revision_id = own_round.auction_revision_id
      join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
     where ${selectableRound()}
     group by 1, 2`;
}
