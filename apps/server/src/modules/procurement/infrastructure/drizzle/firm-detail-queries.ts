/**
 * @module 책임: 업체 상세·업체 찾기가 업체 회차 mart(`mart.firm_round_entry`) 한 build를 업체 PK 범위로 읽는 SQL을 소유한다(#936, ADR 0099).
 *
 * 셈은 업체 하나(주로 낸 지역은 업체 찾기 한 쪽, 많아야 100곳)의 줄 범위(PK `(build_id, supplier_party_id, opened_at, …)`)에서 그 자리에서
 * 센다 — 묶음·기간을 바꿔도 표를 더 훑지 않는다. 이름 라벨·코드 라벨은 셈과 자르기가 끝난 줄에서만 찾는다(lateral이 잘린 줄에서만 돈다).
 */
import { sql, type SQL } from "drizzle-orm";

import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type { FirmBidsPageInput, FirmOpenedRange, FirmReadScope, FirmSearchInput } from "../../application/firm-detail-reader";
import { codeLabel } from "./area-market-queries";
import { windowPredicate } from "./drizzle-auction-ledger-reader";
import { latestSupplierLabelLateral } from "./operator-firm-queries";
import { organizationLabelSql, supplierPartyLabelSql } from "./organization-label-sql";

/** 업체 회차 mart 이름이다(ADR 0099). */
export const FIRM_ROUND_ENTRY_MART = "firm_round_entry";

function instantText(column: SQL): SQL {
  return sql`to_char(${column} at time zone 'utc', ${UTC_INSTANT_FORMAT})`;
}

/** 코드 하나의 공개 참조 열 넷(id·코드·체계·라벨)을 JSON 객체로 낸다. 코드가 없으면 null이다. */
function codeReferenceJson(codeValueId: SQL): SQL {
  return sql`(select json_build_object(
                'code_value_id', code.code_value_id::text, 'code', code.code, 'scheme', scheme.namespace,
                'label', ${codeLabel(sql`code.code_value_id`)})
                from core.code_value code
                join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
               where code.code_value_id = ${codeValueId})`;
}

/** 기관 하나의 머리(id·이름·유형)를 JSON 객체로 낸다. */
function organizationJson(organizationId: SQL): SQL {
  return sql`(select json_build_object(
                'organization_id', organization.organization_id::text, 'type', organization.type,
                'name', ${organizationLabelSql(sql`organization.organization_id`)})
                from core.organization organization
               where organization.organization_id = ${organizationId})`;
}

/** 업체 하나·창 하나의 줄이다. */
function firmRange(buildId: bigint, supplierPartyId: bigint, range: FirmOpenedRange): SQL {
  return sql`entry.build_id = ${buildId}
         and entry.supplier_party_id = ${supplierPartyId}
         and ${windowPredicate(sql`entry.opened_at`, range)}`;
}

/** 묶음 축이다. null인 축은 걸지 않는다. 하한율은 mart `numeric(6,3)`과 같은 자리로 비교한다. */
function bundlePredicate(scope: Pick<FirmReadScope, "awardMethodId" | "floorRate">): SQL {
  const method = scope.awardMethodId === null ? sql`` : sql` and entry.award_method_code_value_id = ${scope.awardMethodId}`;
  const floor = scope.floorRate === null ? sql`` : sql` and entry.floor_rate = ${scope.floorRate}::numeric`;
  return sql`${method}${floor}`;
}

/** 업체 머리의 mart 쪽 사실이다. 이전 이름은 24달 build 전체에서 상호마다 마지막으로 본 개찰 시각이다. */
export function firmHeadFactsQuery(buildId: bigint, supplierPartyId: bigint): SQL {
  return sql`
    with names as (
      select btrim(entry.supplier_label) as name, max(entry.opened_at) as last_seen_at
        from mart.firm_round_entry entry
       where entry.build_id = ${buildId}
         and entry.supplier_party_id = ${supplierPartyId}
         and btrim(coalesce(entry.supplier_label, '')) <> ''
       group by btrim(entry.supplier_label)
       order by last_seen_at desc
       limit 21
    )
    select (select ${instantText(sql`max(entry.opened_at)`)}
              from mart.firm_round_entry entry
             where entry.build_id = ${buildId} and entry.supplier_party_id = ${supplierPartyId}) as last_bid_at,
           (select json_agg(json_build_object('name', names.name, 'last_seen_at', ${instantText(sql`names.last_seen_at`)})
                            order by names.last_seen_at desc)
              from names) as names`;
}

/**
 * 업체마다 주로 낸 지역이다(PDR-0027 결정 2). 창 안 그 업체 공고를 참가제한지역 회차 mart의 회차 PK로 짚는다. 시도 전체 제한 줄은 시군구를
 * 가려 주지 않아 빼고, 시군구 줄이 하나라도 있는 공고가 분모다. 여러 시군구에 함께 열린 공고는 그 시군구마다 센다 — 그런 공고에만 낸 업체는
 * 1·2순위가 같아 정하지 않는다. 업체마다 따로 순위를 매겨(`partition by`) 업체 상세 한 곳과 업체 찾기 한 쪽이 같은 판정을 한 번에 읽는다.
 * `supplierPartyIds`는 비어 있으면 안 된다(`in ()`는 구문 오류) — reader가 빈 목록을 질의 전에 거른다.
 */
export function firmMainAreasQuery(input: {
  readonly firmBuildId: bigint;
  readonly areaBuildId: bigint;
  readonly supplierPartyIds: readonly bigint[];
  readonly range: FirmOpenedRange;
  readonly minimumAuctions: number;
  readonly minimumShare: number;
}): SQL {
  const ids = sql.join(input.supplierPartyIds.map((id) => sql`${id}::bigint`), sql`, `);
  return sql`
    with entries as materialized (
      select entry.supplier_party_id, entry.auction_attempt_id
        from mart.firm_round_entry entry
       where entry.build_id = ${input.firmBuildId}
         and entry.supplier_party_id in (${ids})
         and ${windowPredicate(sql`entry.opened_at`, input.range)}
    ), lines as materialized (
      select entries.supplier_party_id, round_row.auction_attempt_id,
             round_row.eligibility_area_code_value_id as area_id
        from entries
        join mart.eligibility_round round_row
          on round_row.build_id = ${input.areaBuildId}
         and round_row.auction_attempt_id = entries.auction_attempt_id
       where not round_row.whole_sido
    ), totals as (
      select lines.supplier_party_id, count(distinct lines.auction_attempt_id)::integer as auction_count
        from lines
       group by lines.supplier_party_id
    ), ranked as (
      select lines.supplier_party_id, lines.area_id, count(*)::integer as auction_count,
             row_number() over (partition by lines.supplier_party_id order by count(*) desc, lines.area_id) as position
        from lines
       group by lines.supplier_party_id, lines.area_id
    ), decided as (
      select top.supplier_party_id, top.area_id
        from ranked top
        join totals on totals.supplier_party_id = top.supplier_party_id
        left join ranked second on second.supplier_party_id = top.supplier_party_id and second.position = 2
       where top.position = 1
         and totals.auction_count >= ${input.minimumAuctions}::integer
         and top.auction_count >= ${input.minimumShare}::numeric * totals.auction_count
         and (second.auction_count is null or second.auction_count < top.auction_count)
    )
    select decided.supplier_party_id::text as supplier_party_id, ${codeReferenceJson(sql`decided.area_id`)} as area
      from decided`;
}

/** 창 안 묶음이다. 넣은 공고 많은 순, 같으면 관측된 축 먼저, 그다음 코드·하한율 순이다. */
export function firmBundlesQuery(buildId: bigint, supplierPartyId: bigint, range: FirmOpenedRange, limit: number): SQL {
  return sql`
    with bundles as (
      select entry.award_method_code_value_id, entry.floor_rate, count(*)::integer as auction_count
        from mart.firm_round_entry entry
       where ${firmRange(buildId, supplierPartyId, range)}
       group by entry.award_method_code_value_id, entry.floor_rate
       order by auction_count desc, entry.award_method_code_value_id nulls last, entry.floor_rate nulls last
       limit ${limit}
    )
    select ${codeReferenceJson(sql`bundles.award_method_code_value_id`)} as award_method,
           bundles.floor_rate::text as floor_rate, bundles.auction_count
      from bundles
     order by bundles.auction_count desc, bundles.award_method_code_value_id nulls last, bundles.floor_rate nulls last`;
}

export function awardMethodReferenceQuery(codeValueId: bigint): SQL {
  return sql`select ${codeReferenceJson(sql`${codeValueId}::bigint`)} as reference`;
}

/**
 * 요약·달·품목·자주 넣은 학교·가져간 업체다. 가운데 값은 `percentile_disc(0.5)`라 실제 공고 하나의 값이다. 달은 개찰 KST 달이다. 품목은
 * `itemsFrom` 뒤 공고만 센다. 가져간 업체는 낙찰 업체가 이 업체가 아닌 공고다.
 */
export function firmProfileFactsQuery(scope: FirmReadScope, itemsFrom: string, topLimit: number): SQL {
  return sql`
    with entries as materialized (
      select entry.auction_attempt_id, entry.opened_at, entry.organization_id, entry.item_class_code_value_id,
             entry.roster_size, entry.bid_base_rate, entry.awarded_bid_rate, entry.result, entry.winner_supplier_party_id
        from mart.firm_round_entry entry
       where ${firmRange(scope.buildId, scope.supplierPartyId, scope.range)}${bundlePredicate(scope)}
    ), months as (
      select to_char(entries.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as month, count(*)::integer as auction_count,
             count(*) filter (where entries.result = 'awarded')::integer as won_count
        from entries group by 1
    ), items as (
      select entries.item_class_code_value_id, count(*)::integer as auction_count
        from entries where entries.opened_at >= ${itemsFrom}::timestamptz
       group by entries.item_class_code_value_id
       order by auction_count desc, entries.item_class_code_value_id nulls last
       limit 100
    ), organizations as (
      select entries.organization_id, count(*)::integer as auction_count,
             count(*) filter (where entries.result = 'awarded')::integer as won_count,
             max(entries.opened_at) as last_opened_at
        from entries group by entries.organization_id
       order by auction_count desc, won_count desc, entries.organization_id
       limit ${topLimit}
    ), winners as (
      select entries.winner_supplier_party_id, count(*)::integer as auction_count,
             -- percentile_disc는 null을 건너뛴다. 표본이 없으면 null이다.
             (percentile_disc(0.5) within group (order by entries.awarded_bid_rate))::text as awarded_median,
             count(entries.awarded_bid_rate)::integer as awarded_sample,
             (array_agg(entries.awarded_bid_rate::text order by entries.opened_at desc, entries.auction_attempt_id desc)
                filter (where entries.awarded_bid_rate is not null))[1:3] as awarded_latest
        from entries
       where entries.winner_supplier_party_id is not null and entries.winner_supplier_party_id <> ${scope.supplierPartyId}
       group by entries.winner_supplier_party_id
       order by auction_count desc, entries.winner_supplier_party_id
       limit ${topLimit}
    )
    select (select count(*) from entries)::integer as auction_count,
           (select count(*) from entries where result = 'awarded')::integer as awarded,
           (select count(*) from entries where result = 'above-floor')::integer as above_floor,
           (select count(*) from entries where result = 'below-floor')::integer as below_floor,
           (select count(*) from entries where result = 'not-awarded')::integer as not_awarded,
           (select count(*) from entries where result = 'unknown')::integer as unknown,
           (select (percentile_disc(0.5) within group (order by bid_base_rate))::text
              from entries where result = 'awarded' and bid_base_rate is not null) as won_median,
           (select count(*) from entries where result = 'awarded' and bid_base_rate is not null)::integer as won_sample,
           (select percentile_disc(0.5) within group (order by roster_size) from entries) as participant_median,
           (select count(*) from entries)::integer as participant_sample,
           (select json_agg(json_build_object('month', month, 'auction_count', auction_count, 'won_count', won_count) order by month)
              from months) as months,
           (select count(*) from entries where opened_at >= ${itemsFrom}::timestamptz)::integer as item_sample,
           (select json_agg(json_build_object('item', ${codeReferenceJson(sql`items.item_class_code_value_id`)},
                                              'auction_count', items.auction_count)
                            order by items.auction_count desc, items.item_class_code_value_id nulls last)
              from items) as items,
           (select json_agg(json_build_object('organization', ${organizationJson(sql`organizations.organization_id`)},
                                              'auction_count', organizations.auction_count, 'won_count', organizations.won_count,
                                              'last_opened_at', ${instantText(sql`organizations.last_opened_at`)})
                            order by organizations.auction_count desc, organizations.won_count desc, organizations.organization_id)
              from organizations) as top_organizations,
           (select json_agg(json_build_object('supplier_party_id', winners.winner_supplier_party_id::text,
                                              'name', ${supplierPartyLabelSql(sql`winners.winner_supplier_party_id`)},
                                              'auction_count', winners.auction_count,
                                              'awarded_median', winners.awarded_median, 'awarded_sample', winners.awarded_sample,
                                              'awarded_latest', coalesce(winners.awarded_latest, array[]::text[]))
                            order by winners.auction_count desc, winners.winner_supplier_party_id)
              from winners) as top_winners`;
}

/**
 * 넣은 공고 한 쪽이다. 개찰 늦은 순, 같으면 공고 id 큰 순이다. 커서는 그 공고 줄의 (개찰 시각, 공고 id) 뒤로 이어 읽는다 — 커서 줄이 범위에
 * 없으면 `anchor_found`가 0이다. 이름·코드 라벨은 잘린 쪽에서만 찾는다.
 */
export function firmBidsQuery(input: FirmBidsPageInput): SQL {
  const awarded = input.awardedOnly ? sql` and entry.result = 'awarded'` : sql``;
  const organization = input.organizationId === null ? sql`` : sql` and entry.organization_id = ${input.organizationId}`;
  const cursor = input.afterAuctionAttemptId;
  const after = cursor === null
    ? sql``
    : sql` where (filtered.opened_at, filtered.auction_attempt_id) < (select anchor.opened_at, anchor.auction_attempt_id from anchor)`;
  return sql`
    with filtered as materialized (
      select entry.*
        from mart.firm_round_entry entry
       where ${firmRange(input.buildId, input.supplierPartyId, input.range)}${bundlePredicate(input)}${awarded}${organization}
    ), anchor as (
      select filtered.opened_at, filtered.auction_attempt_id from filtered
       where filtered.auction_attempt_id = ${cursor ?? 0n}
    ), page as materialized (
      select filtered.* from filtered${after}
       order by filtered.opened_at desc, filtered.auction_attempt_id desc
       limit ${input.limit}
    ), organizations as (
      select ids.organization_id, ${organizationJson(sql`ids.organization_id`)} as organization
        from (select distinct page.organization_id from page) ids
    ), codes as (
      select ids.code_value_id, ${codeReferenceJson(sql`ids.code_value_id`)} as reference
        from (select page.award_method_code_value_id as code_value_id from page
              union select page.item_class_code_value_id from page) ids
       where ids.code_value_id is not null
    ), winners as (
      select ids.winner_supplier_party_id, ${supplierPartyLabelSql(sql`ids.winner_supplier_party_id`)} as name
        from (select distinct page.winner_supplier_party_id from page where page.winner_supplier_party_id is not null) ids
    )
    select (select count(*) from filtered)::integer as total_count,
           (select count(*) from anchor)::integer as anchor_found,
           page.auction_attempt_id::text as auction_attempt_id,
           ${instantText(sql`page.opened_at`)} as opened_at,
           organizations.organization,
           method.reference as award_method,
           page.floor_rate::text as floor_rate,
           item.reference as item,
           page.roster_size, page.submission_count,
           page.bid_base_rate::text as bid_rate, page.day_floor_bid_rate::text as day_floor_bid_rate,
           page.awarded_bid_rate::text as awarded_bid_rate, page.result,
           page.winner_supplier_party_id::text as winner_id,
           winners.name as winner_name
      from (select 1) one
      left join page on true
      left join organizations on organizations.organization_id = page.organization_id
      left join codes method on method.code_value_id = page.award_method_code_value_id
      left join codes item on item.code_value_id = page.item_class_code_value_id
      left join winners on winners.winner_supplier_party_id = page.winner_supplier_party_id
     order by page.opened_at desc nulls last, page.auction_attempt_id desc`;
}

/** LIKE 패턴의 와일드카드를 글자로 되돌린다. 검색어의 `%`·`_`가 "아무 글자"로 읽히면 후보가 엉뚱하게 넓어진다. */
function likeLiteral(text: string): string {
  return text.replace(/[\\%_]/gu, (match) => `\\${match}`);
}

/**
 * 이름 검색이다. 업체마다 가장 최근 명단 줄 하나(`labelSince` 뒤)를 (업체, 개찰 시각) 색인 역순으로 읽어 그 상호로 거른다 — 운영자 업체
 * 검색과 같은 읽기다(2026-12-05 운영 측정 75~110ms). 순서는 상호가 검색어와 똑같은 업체 먼저, 그다음 마지막 투찰 늦은 순, 업체 id 순이고
 * 커서는 그 순서의 자리 번호로 잇는다. 지난 12달 셈과 자주 넣은 학교는 자른 쪽의 업체에만 업체 회차 mart PK 범위로 센다.
 */
export function firmSearchQuery(input: FirmSearchInput): SQL {
  const recent = input.buildId === null
    ? sql`select 0 as auction_count, 0 as won_count, null::bigint as top_organization_id`
    : sql`
      select coalesce(sum(grouped.auction_count), 0)::integer as auction_count,
             coalesce(sum(grouped.won_count), 0)::integer as won_count,
             (array_agg(grouped.organization_id order by grouped.auction_count desc, grouped.organization_id))[1] as top_organization_id
        from (
          select entry.organization_id, count(*) as auction_count,
                 count(*) filter (where entry.result = 'awarded') as won_count
            from mart.firm_round_entry entry
           where entry.build_id = ${input.buildId}
             and entry.supplier_party_id = page.supplier_party_id
             and ${windowPredicate(sql`entry.opened_at`, input.recentRange)}
           group by entry.organization_id
        ) grouped`;
  const after = input.afterSupplierPartyId === null
    ? sql``
    : sql` where ordered.position > (select anchor.position from ordered anchor where anchor.supplier_party_id = ${input.afterSupplierPartyId})`;
  return sql`
    with candidates as materialized (
      select party.supplier_party_id, btrim(label.supplier_label) as name, label.last_opened_at,
             lower(btrim(label.supplier_label)) = lower(${input.text}) as same_name
        from core.supplier_party party
        cross join ${latestSupplierLabelLateral(sql`party.supplier_party_id`, input.labelSince)} label
       where label.supplier_label ilike ${`%${likeLiteral(input.text)}%`} escape '\\'
         and btrim(label.supplier_label) <> ''
    ), ordered as materialized (
      select candidates.*, row_number() over (
               order by candidates.same_name desc, candidates.last_opened_at desc nulls last, candidates.supplier_party_id) as position
        from candidates
    ), page as (
      select ordered.* from ordered${after}
       order by ordered.position
       limit ${input.limit}
    )
    select (select count(*) from ordered)::integer as total_count,
           (select count(*) from ordered where same_name)::integer as same_name_count,
           ${input.afterSupplierPartyId === null
             ? sql`1`
             : sql`(select count(*) from ordered where supplier_party_id = ${input.afterSupplierPartyId})::integer`} as anchor_found,
           page.supplier_party_id::text as supplier_party_id, page.name, page.same_name,
           ${instantText(sql`page.last_opened_at`)} as last_bid_at,
           recent.auction_count, recent.won_count,
           ${organizationJson(sql`recent.top_organization_id`)} as top_organization
      from (select 1) one
      left join page on true
      left join lateral (${recent}) recent on page.supplier_party_id is not null
     order by page.position nulls last`;
}
