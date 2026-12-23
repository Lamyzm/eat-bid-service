/**
 * @module 책임: 개찰일 목록의 SQL 둘 — 1년 치 공고의 날짜·시도별 수, 업체들이 넣은 공고의 날짜·시도별 수 — 을 소유한다. 공고를 고르는 조건은 하루
 * 응답의 것을 그대로 쓴다.
 */
import { maxOpeningDaySidos, openingDayListSpanDays } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { KST_TIME_ZONE } from "../../../domain/kst-month";
import type { OpeningDayListWindow } from "../../application/opening-day-list-reader";
import { windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { notCancelled, selectableRound } from "./opening-day-query";

/**
 * 개정본을 조인하지 않고 상태만 찾는다. `exists`로 쓰면 planner가 개정본 표 전체를 한 번 읽어 해시로 만드는 계획을 고를 수 있어, 언제나 행마다 PK로
 * 찾는 스칼라 하위 질의로 둔다.
 */
const sourceStatusOf = (auctionRevisionId: SQL): SQL =>
  sql`(select revision.source_status from core.auction_revision revision where revision.auction_revision_id = ${auctionRevisionId})`;

/** 개찰 예정 시각이 속한 KST 날짜다. UTC 날짜로 묶으면 09시 앞 개찰이 전날로 간다. */
const openingDay = sql`(summary.opened_at at time zone ${sql.raw(`'${KST_TIME_ZONE}'`)})::date`;

/**
 * 결과 행의 상한이다. planner는 날짜 식의 가짓수를 몰라 결과를 1년 치 공고 수만큼 잡으므로, 창의 날 수와 시도 상한을 알려 준다. 하나를 더한 까닭은 잘린
 * 목록이 성공하지 못하게 하려는 것이다 — 상한보다 한 줄 많으면 어느 하루의 시도가 계약 상한을 넘은 것이라 응답 schema가 거절한다.
 */
const maxCountRows = openingDayListSpanDays * maxOpeningDaySidos + 1;

/**
 * (build, 개찰 시각) 색인 범위로 1년 치 공고를 한 번 읽고, 낙찰이 없는 공고(약 10%)에서만 개정본의 상태를 찾는다. 고르는 규칙은 `selectableRound`와
 * 같다. 그 식을 그대로 쓰지 않고 둘로 나눈 까닭은 planner가 OR 안의 상태 찾기를 1년 치 공고 모두에 셈하기 때문이다.
 */
export function openingDayListQuery(input: OpeningDayListWindow & { readonly buildId: bigint }): SQL {
  return sql`
    with year_round as materialized (
      select summary.auction_revision_id, summary.opened_at, summary.region_sido_code_value_id, summary.winner_supplier_party_id
        from mart.org_round_summary summary
       where summary.build_id = ${input.buildId}::bigint
         and ${windowPredicate(sql`summary.opened_at`, input)}
         and summary.quarantine_reason is null
    ), summary as (
      select year_round.opened_at, year_round.region_sido_code_value_id, true as awarded
        from year_round
       where year_round.winner_supplier_party_id is not null
      union all
      select year_round.opened_at, year_round.region_sido_code_value_id, false
        from year_round
       where year_round.winner_supplier_party_id is null
         and ${notCancelled(sourceStatusOf(sql`year_round.auction_revision_id`))}
    )
    select ${openingDay}::text as day, summary.region_sido_code_value_id as sido_id, count(*)::integer as count,
           (count(*) filter (where summary.awarded and summary.opened_at <= ${input.publishedThrough.toString()}::timestamptz))::integer as awarded_count
      from summary
     group by 1, 2
     limit ${maxCountRows}`;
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
     where ${selectableRound(sourceStatusOf(sql`summary.auction_revision_id`))}
     group by 1, 2
     limit ${maxCountRows}`;
}
