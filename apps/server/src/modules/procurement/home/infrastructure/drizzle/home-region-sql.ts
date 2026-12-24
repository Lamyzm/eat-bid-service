/**
 * @module 책임: 업체들이 창 안에서 넣은 공고가 가장 많은 공고지역 시도 하나를 고르는 SQL을 소유한다(#1182).
 *
 * 홈 줄 SQL(`homeRosterFactsQuery`)과 회차 선택이 같다 — 업체 투찰이 그 회차 요약 revision 명단에 있고, 격리되지 않았고, 개찰 시각이 창 안이다. 줄 SQL로
 * 1년을 읽지 않는 까닭: 그쪽은 기관 이름·낙찰 결정·명단까지 붙여, 시도 하나를 알려고 줄마다 그 읽기를 하게 된다.
 */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { AuctionLedgerWindow } from "../../../application/auction-ledger-reader";
import { windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";

/**
 * 공고 하나를 한 번만 센다. 회차 요약의 PK가 (build, 공고)라 업체 여럿이나 투찰 여러 줄이 있어도 서로 다른 회차마다 한 줄이 붙는다. 수가 같으면 코드값
 * id가 작은 시도를 골라 같은 자료에 늘 같은 답을 낸다. 공고지역을 번역하지 못한 공고는 빼고 표본에도 넣지 않는다. 하나도 없으면 행이 없다.
 */
export function homeTopSidoQuery(input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] }): SQL {
  return sql`
    with mine as materialized (
      select distinct own_bid.auction_attempt_id, own_bid.auction_revision_id, own_bid.opened_at
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = any(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[])
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
    )
    select summary.sido_id, count(*)::integer as auction_count, (sum(count(*)) over ())::integer as counted_auctions
      from mine
      cross join lateral (
        select picked.region_sido_code_value_id as sido_id
          from mart.org_round_summary picked
         where picked.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
           and picked.auction_attempt_id = mine.auction_attempt_id
           and picked.auction_revision_id = mine.auction_revision_id
           and picked.opened_at = mine.opened_at
           and picked.quarantine_reason is null
         -- 한 줄뿐인 PK 읽기다. limit은 planner가 활성 요약 전체를 해시하는 계획으로 끌어올리지 못하게 막는다(홈 줄 SQL과 같다).
         limit 1
      ) summary
     where summary.sido_id is not null
     group by summary.sido_id
     order by count(*) desc, summary.sido_id
     limit 1`;
}
