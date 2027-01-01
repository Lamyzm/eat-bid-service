/**
 * @module 책임: 넣을 공고 펼침판의 facet 수 — 칸마다 그 칸의 거름만 뺀 집합에서 센 하한율·게시 종류·오늘 올라온·마감 날·고른 날의 시간·참가제한지역
 * 시도와 지역·고른 지역 묶음·품목 수 — 를 한 번의 스캔으로 세는 SQL을 소유한다(#1246).
 *
 * 칩·막대·단추를 누르면 목록이 그 수가 되어야 한다. 그래서 거름 술어는 목록(`openRowsCte`)과 같은 함수에서 가져오고, 행마다 거름 일곱을 참·거짓
 * 열로 한 번 만든 뒤 칸마다 "자기 열만 빼고 모두 참"인 행을 센다. 칸마다 조회를 나누면 일곱 조회가 서로 다른 build를 볼 수 있다. 요약 본문과는
 * 다른 문장이라 활성 build가 바뀌는 순간에 부르면 둘이 다른 build를 셀 수 있다 — 다음 요청에서 맞춰지는 드문 일이라 한 transaction으로 묶지
 * 않는다(두 문장이 한 연결에서 차례로 돌아 응답이 늦어진다).
 * 지역·고른 지역 묶음 수는 지역이 여럿인 공고를 한 번만 센다(서로 다른 공고 수).
 */
import { AUCTION_ITEM_ATOMS, MAX_FACET_CLOSING_DAYS } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral, textArrayLiteral } from "../../../../../platform/database/sql-values";
import type { CodeReferenceRecord } from "../../../application/auction-reader";
import type {
  OpenAuctionFacetQuery,
  OpenAuctionFacetsRecord,
  OpenAuctionItemCountRecord,
  OpenAuctionSummaryQuery,
} from "../../../application/open-auction-summary-reader";
import { KST_TIME_ZONE } from "../../../domain/kst-month";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { activeMartBuildId } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import {
  ELIGIBILITY_AREA_ROLE,
  eligibilityAreaCodeCte,
  eligibilityMatchedExpression,
  eligibilityObservedExpression,
  eligibilitySidoCte,
  matchedEligibilityAreaCte,
  sidoShapeKeysCte,
} from "../../../infrastructure/drizzle/eligibility-area-sql";
import {
  AMENDED_CODE,
  changeKindIs,
  changeKindPredicate,
  closesHourExpression,
  closesHourPredicate,
  eligibilityFilterPredicate,
  floorRateFilterValues,
  floorRatePredicate,
  REBID_CODE,
  seatAreaPredicate,
} from "../../../shared/open-auction/infrastructure/drizzle/open-auction-narrowing-sql";
import { snapshotItemRows } from "../../../shared/item-reading/infrastructure/drizzle/item-reading-sql";
import {
  itemAtomCte,
  itemAtomPredicate,
  itemUnobservedPredicate,
  OPEN_AUCTION_SNAPSHOT,
  openAuctionSearchPredicate,
  openScopePredicate,
  regionPredicate,
} from "../../../infrastructure/drizzle/open-auction-queries";

/** facet 칸마다 풀 거름의 이름이다. 행마다 이 일곱 열이 참·거짓으로 선다. */
type FacetFlag = "f_rate" | "f_change" | "f_new" | "f_day" | "f_hour" | "f_area" | "f_item";
const FLAGS: readonly FacetFlag[] = ["f_rate", "f_change", "f_new", "f_day", "f_hour", "f_area", "f_item"];

/** 고른 칸의 거름만 빼고 나머지가 모두 참인 행이다. */
function others(alias: string, ...released: FacetFlag[]): SQL {
  const kept = FLAGS.filter((flag) => !released.includes(flag));
  return sql.raw(kept.map((flag) => `${alias}.${flag}`).join(" and "));
}

/**
 * 지역마다 같은 시도의 `전체` 코드까지 함께 켰을 때의 서로 다른 공고 수다(#1334). 그 시도의 `전체` 공고 수에, 그 지역에는 열렸고 `전체`에는 열리지
 * 않은 공고 수를 더한다. `전체` 코드 자신은 더할 공고가 없고, `전체` 공고가 없는 시도는 모든 줄이 더할 공고라 둘 다 `area_counts`와 같다.
 *
 * `전체`에도 열렸는지는 공고·시도마다 window로 한 번에 표시한다. `area_rows`를 자기 자신과 이으면 CTE라 통계가 없어 줄 수의 곱만큼 견준다(열린
 * 공고 4,000건에서 요약이 0.12초에서 1초를 넘었다). `area_rows`와 `eligibility_sido` CTE가 앞에 있어야 한다. 묻지 않았으면 세지 않고 null이다.
 */
function areaWithSido(asked: boolean): { readonly ctes: SQL; readonly count: SQL; readonly join: SQL } {
  if (!asked) return { ctes: sql``, count: sql`null::int`, join: sql`` };
  const ctes = sql`
    sido_marked_rows as (
      select area_rows.code_value_id, area_rows.sido_prefix, sido.code_value_id is not null as is_whole,
             bool_or(sido.code_value_id is not null) over (partition by area_rows.auction_attempt_id, area_rows.sido_prefix) as in_whole
        from area_rows
        left join eligibility_sido sido on sido.code_value_id = area_rows.code_value_id
    ),
    whole_counts as (
      select marked.sido_prefix, count(*)::int as count from sido_marked_rows marked where marked.is_whole group by marked.sido_prefix
    ),
    area_with_sido as (
      select marked.code_value_id, coalesce(max(whole_counts.count), 0) + (count(*) filter (where not marked.in_whole))::int as count
        from sido_marked_rows marked
        left join whole_counts on whole_counts.sido_prefix = marked.sido_prefix
       group by marked.code_value_id
    ),`;
  return {
    ctes,
    count: sql`area_with_sido.count`,
    join: sql`join area_with_sido on area_with_sido.code_value_id = area_counts.code_value_id`,
  };
}

export function openAuctionFacetsQuerySql(query: OpenAuctionSummaryQuery, facet: OpenAuctionFacetQuery): SQL {
  const asOf = query.asOf.toString();
  const sigungu = query.sigunguCodeValueIds === null ? null : bigintArrayLiteral(query.sigunguCodeValueIds);
  const eligibility = query.eligibilityAreaCodeValueIds;
  const excludeUnknown = query.excludeUnknownEligibility === true;
  const search = openAuctionSearchPredicate(sql`snapshot`, query.searchText, query.searchWords);
  const atoms = textArrayLiteral([...AUCTION_ITEM_ATOMS]);
  const areaSet = facet.areaCodeValueIds === null ? null : bigintArrayLiteral(facet.areaCodeValueIds);
  // 고른 지역 묶음은 지역 거름과 같은 미관측 규칙을 따른다 — 그 묶음을 켠 목록의 수와 같아야 한다.
  const areaSetMatch = sql`exists (
    select 1 from core.auction_revision_code_value link
     where link.auction_revision_id = scope.terms_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
       and link.code_value_id = any(${areaSet}::bigint[]))`;
  const areaSetPredicate = excludeUnknown ? areaSetMatch : sql`(${areaSetMatch} or not scope.eligibility_observed)`;
  const withSido = areaWithSido(facet.areaWithSido === true);
  return sql`
    with ${eligibilityAreaCodeCte()},
    ${eligibilitySidoCte()},
    ${matchedEligibilityAreaCte(eligibility ?? [])},
    ${itemAtomCte()},
    snapshot as (
      select distinct on (snapshot.auction_attempt_id)
        snapshot.open_auction_snapshot_id, snapshot.auction_attempt_id, snapshot.organization_label, snapshot.title,
        snapshot.display_bid_no, snapshot.announcement_change_kind_code_value_id, snapshot.floor_rate,
        snapshot.region_sido_code_value_id, snapshot.region_sigungu_code_value_id, snapshot.terms_revision_id, snapshot.closes_at,
        snapshot.announced_at, snapshot.base_amount, snapshot.source_status_label
      from mart.open_auction_snapshot snapshot
      where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
      order by snapshot.auction_attempt_id, snapshot.observed_at desc
    ),
    -- 늘 걸리는 거름(열림·계정 자리·공고지역·금액·찾기)은 여기서 자르고, facet 거름 일곱은 열로 세운다.
    base as (
      select snapshot.*,
             (snapshot.closes_at at time zone ${KST_TIME_ZONE})::date as closes_on_kst,
             ${closesHourExpression(sql`snapshot`)} as closes_hour,
             (snapshot.announced_at at time zone ${KST_TIME_ZONE})::date as announced_on_kst,
             ${eligibilityObservedExpression(sql`snapshot.terms_revision_id`)} as eligibility_observed,
             ${eligibilityMatchedExpression(sql`snapshot.terms_revision_id`)} as eligibility_matched
        from snapshot
       where ${openScopePredicate(sql`snapshot`, asOf)}
         and ${seatAreaPredicate(sql`snapshot.terms_revision_id`, query.seatAreaCodeValueIds)}
         and ${regionPredicate(sql`snapshot`, query.sidoCodeValueId, sigungu, query.includeUnknownRegion)}
         and (${query.baseAmountMin}::numeric is null or snapshot.base_amount >= ${query.baseAmountMin}::numeric)
         and (${query.baseAmountMax}::numeric is null or snapshot.base_amount <= ${query.baseAmountMax}::numeric)
         and ${search}
    ),
    scope as (
      select base.*,
             ${floorRatePredicate(sql`base`, floorRateFilterValues(query.floorRateFilter))} as f_rate,
             ${changeKindPredicate(sql`base`, query.changeKindFilter)} as f_change,
             (${query.announcedOnKst ?? null}::date is null or base.announced_on_kst = ${query.announcedOnKst ?? null}::date) as f_new,
             (${query.closesOnKst ?? null}::date is null or base.closes_on_kst = ${query.closesOnKst ?? null}::date) as f_day,
             ${closesHourPredicate(sql`base`, query.closesHourKst)} as f_hour,
             ${eligibilityFilterPredicate(sql`base`, eligibility !== null, excludeUnknown)} as f_area,
             ${itemAtomPredicate(sql`base`, query.itemAtoms, query.includeUnknownItem, query.withItemReadings)} as f_item
        from base
    ),
    area_rows as (
      select distinct scope.auction_attempt_id, code.code_value_id, code.sido_prefix
        from scope
        join core.auction_revision_code_value link
          on link.auction_revision_id = scope.terms_revision_id and link.role = ${ELIGIBILITY_AREA_ROLE}
        join eligibility_area_code code on code.code_value_id = link.code_value_id
       where ${others("scope", "f_area")}
    ),
    area_counts as (
      select area_rows.code_value_id, count(*)::int as count from area_rows group by area_rows.code_value_id
    ),
    ${withSido.ctes}
    sido_counts as (
      select area_rows.sido_prefix, count(distinct area_rows.auction_attempt_id)::int as count from area_rows group by area_rows.sido_prefix
    ),
    -- 도형 매핑은 시도 전체 코드마다 한 번 모아 붙인다(지역 시장 목록과 같은 CTE, ADR 0121 결정 3).
    ${sidoShapeKeysCte("sido_shape", asOf)},
    item_counts as (
      select item_atom.code as item, count(*)::int as count
        from scope
        join ${snapshotItemRows(query.withItemReadings)} bridge on bridge.open_auction_snapshot_id = scope.open_auction_snapshot_id
        join item_atom on item_atom.code_value_id = bridge.item_code_value_id
       where ${others("scope", "f_item")}
       group by item_atom.code
    ),
    day_counts as (
      select scope.closes_on_kst as day, count(*)::int as count
        from scope
       where scope.closes_on_kst is not null and ${others("scope", "f_day", "f_hour")}
       group by scope.closes_on_kst
    ),
    hour_counts as (
      select scope.closes_hour as hour, count(*)::int as count
        from scope
       where scope.closes_on_kst = ${facet.day}::date and ${others("scope", "f_day", "f_hour")}
       group by scope.closes_hour
    )
    select
      (select count(*) filter (where ${floorRatePredicate(sql`scope`, floorRateFilterValues("90"))} and ${others("scope", "f_rate")}) from scope)::int as floor_90,
      (select count(*) filter (where ${floorRatePredicate(sql`scope`, floorRateFilterValues("88"))} and ${others("scope", "f_rate")}) from scope)::int as floor_88,
      (select count(*) filter (where scope.floor_rate is null and ${others("scope", "f_rate")}) from scope)::int as floor_unobserved,
      (select count(*) filter (where ${changeKindIs(sql`scope`, REBID_CODE)} and ${others("scope", "f_change")}) from scope)::int as rebid,
      (select count(*) filter (where ${changeKindIs(sql`scope`, AMENDED_CODE)} and ${others("scope", "f_change")}) from scope)::int as amended,
      (select count(*) filter (
         where scope.announced_on_kst = (${asOf}::timestamptz at time zone ${KST_TIME_ZONE})::date and ${others("scope", "f_new")}
       ) from scope)::int as announced_today,
      -- 이른 날부터 계약 상한까지만 싣는다. 잘못 들어온 먼 마감일이 섞여 상한을 넘으면 요약 전체가 응답 검사에 걸리기 때문이다.
      (select coalesce(json_agg(json_build_object('day', early.day::text, 'count', early.count) order by early.day), '[]'::json)
         from (select day_counts.day, day_counts.count from day_counts order by day_counts.day limit ${MAX_FACET_CLOSING_DAYS}) early) as closing_days,
      (select count(*) filter (where scope.closes_at is null and ${others("scope", "f_day", "f_hour")}) from scope)::int as closing_unobserved,
      (select coalesce(json_agg(json_build_object('hour', hour_counts.hour, 'count', hour_counts.count)), '[]'::json)
         from hour_counts) as closing_hours,
      (select coalesce(json_agg(json_build_object(
                 'codeValueId', sido.code_value_id::text, 'code', sido.code, 'scheme', sido.scheme, 'label', sido.label,
                 'shapeKeys', coalesce(sido_shape.shape_keys, '[]'::json), 'count', sido_counts.count
               ) order by sido.code), '[]'::json)
         from sido_counts
         join eligibility_sido sido on sido.sido_prefix = sido_counts.sido_prefix
         left join sido_shape on sido_shape.from_code_value_id = sido.code_value_id) as eligibility_sidos,
      (select coalesce(json_agg(json_build_object(
                 'codeValueId', code.code_value_id::text, 'code', code.code, 'scheme', code.scheme, 'label', code.label,
                 'count', area_counts.count, 'countWithSido', ${withSido.count}
               ) order by area_counts.count desc, code.code), '[]'::json)
         from area_counts
         join eligibility_area_code code on code.code_value_id = area_counts.code_value_id
         ${withSido.join}
       ) as eligibility_areas,
      (select count(*) filter (where not scope.eligibility_observed and ${others("scope", "f_area")}) from scope)::int as eligibility_unobserved,
      (select case when ${areaSet}::text is null then null
                   else count(*) filter (where ${areaSetPredicate} and ${others("scope", "f_area")}) end
         from scope)::int as area_set_count,
      (select json_agg(json_build_object('item', atoms.item, 'count', coalesce(item_counts.count, 0)) order by atoms.ordinal)
         from unnest(${atoms}::text[]) with ordinality as atoms(item, ordinal)
         left join item_counts on item_counts.item = atoms.item) as items,
      (select count(*) filter (where ${itemUnobservedPredicate(sql`scope`, query.withItemReadings)} and ${others("scope", "f_item")}) from scope)::int as item_unobserved
  `;
}

/**
 * facet 한 행의 꼴이다. 열을 만드는 SQL과 같은 파일에 두어 열 하나를 바꿀 때 한 곳만 고치게 한다. 지역 id는 문자열이다 — json 숫자로 오면 driver가
 * bigint를 잃는다(ADR 0018).
 */
type FacetRegionRow = Readonly<{ codeValueId: string; code: string; scheme: string; label: string | null; count: number }>;
type FacetsRow = Readonly<{
  floor_90: number;
  floor_88: number;
  floor_unobserved: number;
  rebid: number;
  amended: number;
  announced_today: number;
  closing_days: readonly { day: string; count: number }[];
  closing_unobserved: number;
  closing_hours: readonly { hour: number; count: number }[];
  eligibility_sidos: readonly (FacetRegionRow & { shapeKeys: readonly string[] })[];
  /** `countWithSido`는 묻지 않은 조회에서 null이다. */
  eligibility_areas: readonly (FacetRegionRow & { countWithSido: number | null })[];
  eligibility_unobserved: number;
  area_set_count: number | null;
  items: readonly { item: OpenAuctionItemCountRecord["item"]; count: number }[];
  item_unobserved: number;
}>;

/** facet 수를 한 문장으로 읽어 record로 옮긴다. 요약 reader는 이 함수 하나만 부른다. */
export async function readOpenAuctionFacets(
  database: AuctionReadDatabase,
  query: OpenAuctionSummaryQuery,
  facet: OpenAuctionFacetQuery,
): Promise<OpenAuctionFacetsRecord> {
  const rows = await database.execute(openAuctionFacetsQuerySql(query, facet));
  const row = Array.isArray(rows) ? rows[0] as FacetsRow | undefined : undefined;
  // 집계 문장은 행이 없을 수 없다. 없으면 문장이 바뀐 것이므로 0으로 위장하지 않고 드러낸다.
  if (row === undefined) throw new Error("Open auction facets query returned no row");
  return facetsOf(row, facet.day);
}

function facetsOf(row: FacetsRow, day: string): OpenAuctionFacetsRecord {
  // 시간은 0~23 스물네 칸을 늘 세운다. 0건인 시를 빼면 화면이 "그 시엔 없다"와 "안 셌다"를 가르지 못한다.
  const counts = Array.from({ length: 24 }, (_, hour) => row.closing_hours.find((entry) => entry.hour === hour)?.count ?? 0);
  return {
    // 계약이 두 칸(90·88)으로 못 박은 자리라 SQL의 두 열과 짝을 그대로 적는다.
    floorRates: [{ floorRate: "90", count: row.floor_90 }, { floorRate: "88", count: row.floor_88 }],
    floorRateUnobserved: row.floor_unobserved,
    changeKinds: [{ changeKind: "rebid", count: row.rebid }, { changeKind: "amended", count: row.amended }],
    announcedToday: row.announced_today,
    closingDays: row.closing_days.map((entry) => ({ day: entry.day, count: entry.count })),
    closingUnobserved: row.closing_unobserved,
    closingHours: { day, counts },
    eligibilitySidos: row.eligibility_sidos.map((entry) => ({ sido: codeOf(entry), shapeKeys: entry.shapeKeys, count: entry.count })),
    eligibilityAreas: row.eligibility_areas.map((entry) => ({
      area: codeOf(entry),
      count: entry.count,
      ...(entry.countWithSido === null ? {} : { countWithSido: entry.countWithSido }),
    })),
    eligibilityUnobserved: row.eligibility_unobserved,
    areaSetCount: row.area_set_count,
    items: row.items.map((entry) => ({ item: entry.item, count: entry.count })),
    itemUnobserved: row.item_unobserved,
  };
}

function codeOf(entry: FacetRegionRow): CodeReferenceRecord {
  return { codeValueId: BigInt(entry.codeValueId), code: entry.code, scheme: entry.scheme, label: entry.label };
}
