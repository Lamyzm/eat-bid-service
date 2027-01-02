/** @module 책임: 업체 하나의 12달 합계를 달마다 나누어 다시 세는 문장을 소유한다(ADR 0163). */
import { sql, type SQL } from "drizzle-orm";

import { AVERAGE_SCALE } from "../../domain/firm-period-totals";
import type { NextRankScope } from "./next-rank-sql";

export interface MonthCountsRow {
  readonly month: string;
  readonly bid_count: number;
  readonly awarded_count: number;
  readonly below_floor_count: number;
  readonly average_award_count: string;
}

/** 세는 공고는 12달 합계(`mart/firm_period.py`)와 같이 낙찰과 하한 위아래가 정해진 것뿐이다. 다르면 달의 합이 합계와 어긋난다. */
export const monthCountsQuery = (scope: NextRankScope): SQL => sql`
  select to_char(entry.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as month,
         count(*)::integer as bid_count,
         (count(*) filter (where entry.result = 'awarded'))::integer as awarded_count,
         (count(*) filter (where entry.result = 'below-floor'))::integer as below_floor_count,
         round(sum(1::numeric / entry.roster_size), ${sql.raw(String(AVERAGE_SCALE))})::text as average_award_count
    from mart.firm_round_entry entry
   where entry.build_id = ${scope.buildId}::bigint
     and entry.supplier_party_id = ${scope.supplierPartyId}::bigint
     and entry.opened_at >= ${scope.fromKst}::date::timestamp at time zone 'Asia/Seoul'
     and entry.opened_at < (${scope.throughKst}::date + 1)::timestamp at time zone 'Asia/Seoul'
     and entry.result in ('awarded', 'above-floor', 'below-floor')
   group by 1
   order by 1
`;
