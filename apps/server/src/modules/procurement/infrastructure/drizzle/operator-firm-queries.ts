/**
 * @module 책임: 운영자 업체 검색·둘러보기가 쓰는 업체 정체성(최근 명단 이름·관측 사업자번호)과 맞춤 창 하한 90 공고 지역 SQL을 소유한다(#251).
 *
 * 업체 이름은 `canonical_name`이 비어 있어 명단(`bid_submission.supplier_label`)에서 가장 최근 한 줄을 읽는다(ADR 0063). 명단 표가
 * 수천만 행이라 이름 검색은 업체마다 (업체, 개찰 시각) 색인을 거꾸로 한 줄만 읽고, 그 줄로 거른다. 후보의 나머지 재료(개찰 시각·
 * 제한지역)도 같은 줄에서 읽는다(2026-12-05 운영 측정: 이름 "축산"·"식품" 75~110ms, 번호 앞 세 자리 7~11ms).
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { BUSINESS_NUMBER_SCHEME } from "../../../../platform/database/supplier-party-of-number";
import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type { FirmMarketWindow, FirmSearchQuery } from "../../application/operator-firm-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte, eligibilityAreasLateral } from "./eligibility-area-sql";

/**
 * 업체의 가장 최근 명단 이름 한 줄과 그 개찰 시각·개정본이다. `since`가 있으면 그보다 오래된 명단은 거슬러 오르지 않는다. 개찰
 * 시각과 개정본은 검색 후보를 세우고 가르는 데 쓴다 — 이름을 찾으며 이미 읽은 줄이라 값이 따로 들지 않는다.
 */
export function latestSupplierLabelLateral(party: SQL, since: Temporal.Instant | null): SQL {
  const bound = since === null ? sql`` : sql` and bid.opened_at >= ${since.toString()}::timestamptz`;
  return sql`lateral (
      select bid.supplier_label, bid.opened_at as last_opened_at, bid.auction_revision_id as last_revision_id
        from core.bid_submission bid
       where bid.supplier_party_id = ${party}
         and bid.supplier_label is not null${bound}
       order by bid.opened_at desc
       limit 1
    )`;
}

/** LIKE 패턴의 와일드카드를 글자로 되돌린다. 검색어의 `%`·`_`가 "아무 글자"로 읽히면 후보가 엉뚱하게 넓어진다. */
function likeLiteral(text: string): string {
  return text.replace(/[\\%_]/gu, (match) => `\\${match}`);
}

/**
 * 검색 후보다. 이름이나 번호가 검색어와 정확히 같은 업체를 먼저, 그다음 가장 최근에 명단에 오른 업체부터 낸다 — 흔한 이름 일부
 * ("축산")는 후보가 수백이라 가나다 순으로 자르면 찾는 업체가 밀려난다. 사업자번호 검색은 숫자만 남긴 관측 번호의 앞부분으로 맞춘다.
 * 후보마다 그 최근 명단 줄이 가리킨 개정본의 참가제한지역을 싣는다.
 *
 * 창 안 명단 줄 수로 세우거나 후보마다 석 달을 세지 않는 이유는 비용이다(2026-12-05 운영 측정). 업체 명단 줄은 공고 순서로 흩어져
 * 있어 업체마다 석 달을 세면 그 줄 수만큼 다른 쪽을 읽는다 — "푸드" 후보 1,819곳을 세우는 데 데워진 뒤에도 1.3초, 큰 업체 스무
 * 곳의 지역을 세는 데 캐시가 빈 첫 조회 17초였다.
 */
export function firmSearchQuery(query: FirmSearchQuery): SQL {
  const term = query.term;
  const candidates = term.kind === "business-number"
    ? sql`
      select party.supplier_party_id, number.code as business_number_code, label.supplier_label, label.last_opened_at,
             label.last_revision_id, replace(number.code, '-', '') = ${term.digits} as exact
        from core.code_scheme scheme
        join core.code_value number on number.code_scheme_id = scheme.code_scheme_id
        join core.supplier_party party on party.business_number_code_value_id = number.code_value_id
        left join ${latestSupplierLabelLateral(sql`party.supplier_party_id`, null)} label on true
       where scheme.namespace = ${BUSINESS_NUMBER_SCHEME}
         and replace(number.code, '-', '') like ${`${term.digits}%`}`
    : sql`
      select party.supplier_party_id, number.code as business_number_code, label.supplier_label, label.last_opened_at,
             label.last_revision_id, lower(label.supplier_label) = lower(${term.text}) as exact
        from core.supplier_party party
        cross join ${latestSupplierLabelLateral(sql`party.supplier_party_id`, query.labelSince)} label
        left join core.code_value number on number.code_value_id = party.business_number_code_value_id
       where label.supplier_label ilike ${`%${likeLiteral(term.text)}%`} escape '\\'`;
  // 지역은 자른 뒤의 후보에만 붙인다. 자르기 전에 붙이면 후보 수백 곳마다 지역을 찾는다.
  return sql`
    with ${eligibilityAreaCodeCte()},
    candidate as (${candidates}),
    picked as (
      select candidate.*
        from candidate
       order by candidate.exact desc, candidate.last_opened_at desc nulls last,
                candidate.supplier_label, candidate.supplier_party_id
       limit ${query.limit}
    )
    select picked.supplier_party_id::text as supplier_party_id, picked.business_number_code, picked.supplier_label,
           to_char(picked.last_opened_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as last_opened_at,
           latest_area.areas
      from picked
      ${eligibilityAreasLateral(sql`picked.last_revision_id`, "latest_area")}
     order by picked.exact desc, picked.last_opened_at desc nulls last,
              picked.supplier_label, picked.supplier_party_id`;
}

/** 업체 하나의 정체성이다. 이름은 기간 제한 없이 가장 최근 명단에서 읽는다. */
export function firmIdentityQuery(supplierPartyId: bigint): SQL {
  return sql`
    select party.supplier_party_id::text as supplier_party_id, number.code as business_number_code, label.supplier_label
      from core.supplier_party party
      left join core.code_value number on number.code_value_id = party.business_number_code_value_id
      left join ${latestSupplierLabelLateral(sql`party.supplier_party_id`, null)} label on true
     where party.supplier_party_id = ${supplierPartyId}`;
}

/**
 * 업체 하나가 창 안에서 넣은 그 하한율 공고 수와 그 공고들의 eaT 참가제한지역 코드다. 공고 정의는 맞춤 시장(`ownMarketRevisions`)과
 * 같다 — 창 안에서 업체가 넣은 회차마다 예정가격과 기초금액이 관측된 그 하한율의 최신 개정본 하나다. 지역은 그 개정본의 참가제한지역
 * 코드만 쓰고 다른 지역 체계와 섞지 않는다(AGENTS 6).
 *
 * 업체 하나만 묻는다. 업체 명단 줄은 공고 순서로 흩어져 있어 업체 수만큼 다른 쪽을 읽는다(2026-12-05 운영 측정: 큰 업체 하나 0.6초,
 * 스무 곳이면 캐시가 빈 첫 조회 17초).
 */
export function firmMarketQuery(supplierPartyId: bigint, market: FirmMarketWindow): SQL {
  const from = market.openedFrom.toString();
  const before = market.openedBefore.toString();
  return sql`
    with ${eligibilityAreaCodeCte()},
    own as (
      select distinct bid.auction_attempt_id
        from core.bid_submission bid
       where bid.supplier_party_id = ${supplierPartyId}
         and bid.opened_at >= ${from}::timestamptz
         and bid.opened_at < ${before}::timestamptz
    ), round as (
      select distinct on (revision.auction_attempt_id) revision.auction_revision_id
        from own
        join core.auction_revision revision on revision.auction_attempt_id = own.auction_attempt_id
       where revision.opened_at >= ${from}::timestamptz
         and revision.opened_at < ${before}::timestamptz
         and revision.planned_amount is not null
         and revision.base_amount > 0
         and revision.floor_rate = ${market.floorRate}::numeric
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    ), area as (
      select code.code_value_id, code.code, code.scheme, code.label, count(*) as rounds
        from round
        join core.auction_revision_code_value link
          on link.auction_revision_id = round.auction_revision_id
         and link.role = ${ELIGIBILITY_AREA_ROLE}
        join eligibility_area_code code on code.code_value_id = link.code_value_id
       group by code.code_value_id, code.code, code.scheme, code.label
    )
    select (select count(*) from round)::int as rounds,
           (select json_agg(json_build_object(
                     'code_value_id', area.code_value_id::text,
                     'code', area.code,
                     'scheme', area.scheme,
                     'label', area.label,
                     'rounds', area.rounds
                   ) order by area.rounds desc, area.code)
              from area) as areas`;
}
