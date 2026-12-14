/**
 * @module 책임: 넣을 공고 조건 판의 축마다 다른 지역·품목·마감 조건으로 활성 열린 공고 build를 세는 SQL 한 문장을 소유한다.
 *
 * 열림·하한율·찾기는 목록과 같은 `openRowsCte`를 그대로 쓴다. 정의가 두 곳이면 조건 판 숫자와 목록 줄 수가 서로 다른 공고를 센다.
 * 축은 `union all` 한 문장으로 센다 — 축마다 빼는 조건이 달라 `grouping sets` 하나로는 거르지 못하고, 문장을 나누면 축마다 다른 build를 본다.
 */
import { sql, type SQL } from "drizzle-orm";
import { Temporal } from "@eatbid/domain";

import type { BidBoardFacetQuery } from "../../application/bid-board-facet-reader";
import type { OpenAuctionQuery } from "../../application/open-auction-reader";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../platform/database/sql-values";
import { activeMartBuildId } from "./drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE } from "./eligibility-area-sql";
import { OPEN_AUCTION_SNAPSHOT, openRowsCte } from "./open-auction-queries";

/** 조건 판이 세는 창의 끝이다 — 가장 긴 마감 칩(목록 창 전체). */
function windowEnd(query: BidBoardFacetQuery): Temporal.Instant {
  return query.dues.reduce(
    (latest, due) => Temporal.Instant.compare(due.closesBefore, latest) > 0 ? due.closesBefore : latest,
    query.closesBefore,
  );
}

/**
 * 계정 사업장 지역 전체로 열린 공고를 고른다. 축마다 좁히는 것은 바깥 select가 한다. 품목은 축이라 여기서 걸지 않는다. 시간 창은 올림한
 * 시간이라 `base`가 KST 날짜 경계로 다시 자른다.
 */
function scopeQuery(query: BidBoardFacetQuery, end: Temporal.Instant): OpenAuctionQuery {
  const hours = Math.min(720, Math.max(1, Math.ceil(query.asOf.until(end).total({ unit: "hours" }))));
  return {
    asOf: query.asOf,
    sidoCodeValueId: null,
    sigunguCodeValueIds: null,
    includeUnknownRegion: false,
    eligibilityAreaCodeValueIds: query.scopeAreaIds,
    itemAtoms: null,
    includeUnknownItem: false,
    searchText: query.searchText,
    onlyWithoutBids: false,
    closesWithinHours: hours,
    closesOnKst: null,
    announcedOnKst: null,
    baseAmountMin: null,
    baseAmountMax: null,
    cursor: null,
    limit: 0,
    floorRates: query.floorRates,
  };
}

/**
 * "공고가 지역 집합 C에 걸린다"는 목록과 같은 뜻이다 — C가 비지 않았고, 공고의 참가제한지역이 C와 겹치거나 관측되지 않았다(AGENTS 3, 목록이
 * 미관측 공고를 남기는 것과 같은 규칙). 축마다 C만 다르고 이 술어는 하나다.
 */
function inAreas(flags: SQL, areas: SQL): SQL {
  return sql`(cardinality(${areas}) > 0 and (not ${flags}.eligibility_observed or exists (
    select 1 from row_area
     where row_area.auction_attempt_id = ${flags}.auction_attempt_id
       and row_area.code_value_id = any(${areas}))))`;
}

export function bidBoardFacetQuery(query: BidBoardFacetQuery): SQL {
  const end = windowEnd(query);
  const selected = sql`${bigintArrayLiteral(query.selectedAreaIds)}::bigint[]`;
  const items = query.itemAtoms === null ? null : textArrayLiteral(query.itemAtoms);
  const pairs = query.businessAreaIds.flatMap((business) => business.areaIds.map((areaId) => ({ business: business.businessId, areaId })));
  const extra = sql`,
    base as (
      select open_rows.auction_attempt_id, open_rows.open_auction_snapshot_id, open_rows.terms_revision_id,
             open_rows.closes_at, open_rows.eligibility_observed
        from open_rows
       where open_rows.closes_at < ${end.toString()}::timestamptz
    ),
    row_area as (
      select distinct base.auction_attempt_id, link.code_value_id
        from base
        join core.auction_revision_code_value link
          on link.auction_revision_id = base.terms_revision_id
         and link.role = ${ELIGIBILITY_AREA_ROLE}
    ),
    row_item as (
      select distinct base.auction_attempt_id, item_atom.code
        from base
        join mart.open_auction_snapshot_item bridge on bridge.open_auction_snapshot_id = base.open_auction_snapshot_id
        join item_atom on item_atom.code_value_id = bridge.item_code_value_id
    ),
    business_area as (
      select pair.business_id, pair.code_value_id
        from unnest(${bigintArrayLiteral(pairs.map((pair) => pair.business))}::bigint[],
                    ${bigintArrayLiteral(pairs.map((pair) => pair.areaId))}::bigint[]) as pair(business_id, code_value_id)
    ),
    flags as (
      select base.auction_attempt_id, base.closes_at, base.eligibility_observed,
             ${inAreas(sql`base`, selected)} as in_selected,
             (${items}::text is null
              or exists (select 1 from row_item
                          where row_item.auction_attempt_id = base.auction_attempt_id
                            and row_item.code = any(${items}::text[]))
              -- 품목 미관측을 함께 보려는 요청은 그 행이 안 맞는 것이 아니라 답할 수 없는 행임을 아는 요청이다(목록과 같다).
              or (${query.includeUnknownItem}::boolean
                  and not exists (select 1 from row_item where row_item.auction_attempt_id = base.auction_attempt_id))) as item_ok,
             base.closes_at < ${query.closesBefore.toString()}::timestamptz as due_ok
        from base
    )`;
  return sql`
    ${openRowsCte(scopeQuery(query, end), extra)}
    select 'total'::text as axis, ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}::text as key,
           count(*) filter (where flags.in_selected and flags.item_ok and flags.due_ok)::int as count
      from flags
    union all
    -- 사업장 축: 사업장 조건만 뺀다. 한 공고가 사업장 지역 여럿에 걸려도 한 번만 센다.
    select 'business', business_area.business_id::text, count(distinct flags.auction_attempt_id)::int
      from business_area
      join flags
        on flags.item_ok and flags.due_ok
       and (not flags.eligibility_observed
            or exists (select 1 from row_area
                        where row_area.auction_attempt_id = flags.auction_attempt_id
                          and row_area.code_value_id = business_area.code_value_id))
     group by business_area.business_id
    union all
    -- 지역 축: 지역 조건만 뺀다. 칸 하나를 골랐을 때 목록이 내는 공고와 같은 집합이라 미관측 공고도 센다.
    select 'area', candidate.code_value_id::text, count(*)::int
      from unnest(${bigintArrayLiteral(query.areaCandidates)}::bigint[]) as candidate(code_value_id)
      join flags
        on flags.item_ok and flags.due_ok
       and (not flags.eligibility_observed
            or exists (select 1 from row_area
                        where row_area.auction_attempt_id = flags.auction_attempt_id
                          and row_area.code_value_id = candidate.code_value_id))
     group by candidate.code_value_id
    union all
    -- 품목 축: 품목 조건만 뺀다. 원자 하나라도 붙은 공고는 그 원자 칸에 걸린다.
    select 'item', row_item.code, count(*)::int
      from row_item
      join flags on flags.auction_attempt_id = row_item.auction_attempt_id and flags.in_selected and flags.due_ok
     group by row_item.code
    union all
    -- 마감 칩 축: 마감 조건만 뺀다. 칩마다 누적 창이다.
    select 'due', due.name, (count(flags.auction_attempt_id) filter (where flags.closes_at < due.closes_before))::int
      from unnest(${textArrayLiteral(query.dues.map((due) => due.due))}::text[],
                  ${textArrayLiteral(query.dues.map((due) => due.closesBefore.toString()))}::timestamptz[]) as due(name, closes_before)
      left join flags on flags.in_selected and flags.item_ok
     group by due.name
  `;
}
