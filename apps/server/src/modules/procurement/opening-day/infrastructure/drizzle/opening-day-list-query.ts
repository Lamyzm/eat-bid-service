/**
 * @module 책임: 개찰일 목록의 SQL 둘 — 1년 치 공고의 날짜·시도별 수, 업체들이 넣은 공고의 날짜·시도별 수 — 을 소유한다. 공고를 고르는 조건은 하루
 * 응답의 것을 그대로 쓴다.
 */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { KST_TIME_ZONE } from "../../../domain/kst-month";
import type { OpeningDayListWindow } from "../../application/opening-day-list-reader";
import { windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { selectableRound } from "./opening-day-query";

/**
 * 개정본을 조인하지 않고 상태만 찾는다. `exists`로 쓰면 planner가 개정본 표 전체를 한 번 읽어 해시로 만드는 계획을 고를 수 있어, 언제나 행마다 PK로
 * 찾는 스칼라 하위 질의로 둔다.
 */
const roundSourceStatus = sql`(select revision.source_status from core.auction_revision revision where revision.auction_revision_id = summary.auction_revision_id)`;

/**
 * 날마다 (build, 개찰 시각) 색인 범위 하나를 읽어 시도로 묶는다. 1년을 한 번에 묶으면 planner가 날짜 식의 가짓수를 몰라 결과를 수십만 행으로 잡는다.
 * KST에는 서머타임이 없어 하루가 늘 24시간이다.
 */
export function openingDayListQuery(input: OpeningDayListWindow & { readonly buildId: bigint }): SQL {
  const from = sql`${input.openedFrom.toString()}::timestamptz`;
  const before = sql`${input.openedBefore.toString()}::timestamptz`;
  return sql`
      select ((${from} + day_index * interval '24 hours') at time zone ${sql.raw(`'${KST_TIME_ZONE}'`)})::date::text as day, day_count.*
        from generate_series(0, extract(day from ${before} - ${from})::integer - 1) as day_index
       cross join lateral (
         select summary.region_sido_code_value_id as sido_id, count(*)::integer as count,
                (count(*) filter (where summary.winner_supplier_party_id is not null
                                    and summary.opened_at <= ${input.publishedThrough.toString()}::timestamptz))::integer as awarded_count
           from mart.org_round_summary summary
          where summary.build_id = ${input.buildId}::bigint
            and summary.opened_at >= ${from} + day_index * interval '24 hours'
            and summary.opened_at < ${from} + (day_index + 1) * interval '24 hours'
            and ${selectableRound(roundSourceStatus)}
          group by summary.region_sido_code_value_id
       ) day_count`;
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
    select (summary.opened_at at time zone ${sql.raw(`'${KST_TIME_ZONE}'`)})::date::text as day, summary.region_sido_code_value_id as sido_id, count(*)::integer as count
      from own_round
      join mart.org_round_summary summary
        on summary.build_id = ${input.buildId}::bigint
       and summary.auction_attempt_id = own_round.auction_attempt_id
       and summary.auction_revision_id = own_round.auction_revision_id
     where ${selectableRound(roundSourceStatus)}
     group by 1, 2`;
}
