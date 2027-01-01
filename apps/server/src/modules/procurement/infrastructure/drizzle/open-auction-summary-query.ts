/**
 * @module 책임: 열린 공고 요약이 한 번의 스캔으로 탭·달력·하한 구성·기준 시각을 함께 세는 SQL을 소유한다.
 *
 * 세는 자리마다 조회를 나누지 않는다. 탭 셋·달력 칸·축 줄 건수·묶음 머리·0건 화면이 **같은 집합을
 * 다르게 센 것**이라, 나누면 화면 하나가 조회를 일곱 번 하고 그 일곱이 서로 다른 시각을 볼 수 있다.
 * 열림 판정은 목록과 같은 술어를 쓴다(`openScopePredicate`).
 */
import { AUCTION_ITEM_ATOMS, CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import type { OpenAuctionSummaryQuery } from "../../application/open-auction-summary-reader";
import { KST_TIME_ZONE } from "../../domain/kst-month";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../platform/database/sql-values";
import { activeMartBuildId } from "./drizzle-mart-build-reader";
import {
  eligibilityAreaCodeCte,
  eligibilityMatchedExpression,
  eligibilityObservedExpression,
  matchedEligibilityAreaCte,
} from "./eligibility-area-sql";
import {
  changeKindPredicate,
  closesHourPredicate,
  eligibilityFilterPredicate,
  floorRateFilterValues,
  floorRatePredicate,
  seatAreaPredicate,
} from "../../shared/open-auction/infrastructure/drizzle/open-auction-narrowing-sql";
import { snapshotItemRows } from "../../shared/item-reading/infrastructure/drizzle/item-reading-sql";
import {
  itemAtomCte,
  itemAtomPredicate,
  itemUnobservedPredicate,
  OPEN_AUCTION_SNAPSHOT,
  openAuctionSearchPredicate,
  openScopePredicate,
  regionPredicate,
} from "./open-auction-queries";

function instantParameter(value: { toString(): string }): string {
  return value.toString();
}

/**
 * 공고지역 코드의 최신 관측 라벨이다. 목록의 `regionReferenceJoin`과 같은 규칙(가장 최근 관측 하나)이라
 * 기둥의 이름과 행의 이름이 갈리지 않는다. 라벨이 없는 코드도 남는다 — 코드목록 수집(EAT-187)이 아직
 * 안 돈 DB에서 항목이 사라지면 그 지역의 공고가 기둥에서 보이지 않는다.
 */
export function regionLabelCte(): SQL {
  return sql`
    region_label as (
      select code.code_value_id,
             code.code,
             code.active,
             scheme.namespace as scheme,
             (select observation.label
                from core.code_label_observation observation
               where observation.code_value_id = code.code_value_id
               order by observation.observed_at desc, observation.code_label_observation_id desc
               limit 1) as label
        from core.code_value code
        join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
       where scheme.namespace in (${CODE_SCHEME_NAMES.auctionLocationSido}, ${CODE_SCHEME_NAMES.auctionLocationSigungu})
    )
  `;
}

/**
 * 한 요청이 도는 조회 하나다. 스캔은 `open_scope` 한 번이고 그 위에서 집합 넷이 갈린다.
 *
 * - `region_scope` — 지역 축만 건 집합. 달력의 `releasedCount`가 센다.
 * - `region_released` — 지역과 게이트(참가제한지역)를 풀고 품목·금액은 건 집합. 기둥의 시도·시군구·지역 미상
 *   배지가 센다. 게이트를 푸는 이유는 지역 축이 게이트와 독립으로 동작하기 때문이다(사용자 결정 2026-09-17) —
 *   시도를 고르면 게이트가 풀리므로 배지도 그 수를 말해야 누르면 되는 수다.
 * - `item_released` — 품목만 풀고 지역·금액·제한지역은 건 집합. 기둥의 품목·품목 미상 배지가 센다.
 * - `scoped` — 전부 건 집합. 탭·달력 칸·하한 구성·기준 시각이 센다.
 *
 * 넷이 같은 스캔에서 나와야 `2건 · 7건 중`과 기둥의 `김해시 62`가 같은 시각을 본다. 배지가 "그 축 하나만
 * 푼 수"인 이유는 그것이 누르면 되는 수이기 때문이다 — 다른 축까지 풀면 약속이 깨진다.
 *
 * 집계는 `filter (where ...)`로 한 번에 접는다. 탭 셋을 따로 세면 같은 행을 세 번 읽는다.
 */
export function openAuctionSummaryQuerySql(query: OpenAuctionSummaryQuery): SQL {
  const asOf = instantParameter(query.asOf);
  const sigungu = query.sigunguCodeValueIds === null ? null : bigintArrayLiteral(query.sigunguCodeValueIds);
  const eligibility = query.eligibilityAreaCodeValueIds;
  const eligibilityFilter: SQL = eligibility === null
    ? sql``
    : sql` and ${eligibilityFilterPredicate(sql`scope`, true, query.excludeUnknownEligibility === true)}`;
  const search = openAuctionSearchPredicate(sql`scope`, query.searchText, query.searchWords);
  // 검색은 금액과 같은 자리의 축이다 — 기둥의 지역·품목 배지가 "그 축 하나만 푼 수"를 지키려면 검색은
  // 어느 배지에서도 풀리지 않아야 한다. 검색을 풀고 세면 배지가 검색 전 집합을 말한다.
  // 넣을 공고 펼침판 거름(#1246)도 금액·검색과 같은 자리다 — 어느 배지에서도 풀리지 않는다. 칸마다 그 칸만 푼 수는 facet 조회가 센다.
  const amountFilter: SQL = sql`
        (${query.baseAmountMin}::numeric is null or scope.base_amount >= ${query.baseAmountMin}::numeric)
        and (${query.baseAmountMax}::numeric is null or scope.base_amount <= ${query.baseAmountMax}::numeric)
        and ${search}
        and ${floorRatePredicate(sql`scope`, floorRateFilterValues(query.floorRateFilter))}
        and ${changeKindPredicate(sql`scope`, query.changeKindFilter)}
        and (${query.closesOnKst ?? null}::date is null or scope.closes_on_kst = ${query.closesOnKst ?? null}::date)
        and ${closesHourPredicate(sql`scope`, query.closesHourKst)}
        and (${query.announcedOnKst ?? null}::date is null or scope.announced_on_kst = ${query.announcedOnKst ?? null}::date)`;
  // 여덟 원자를 어휘 순서대로 세운다. 0건인 원자도 항목으로 남아야 화면이 "오늘 없다"와 "어휘에 없다"를
  // 가른다. 수는 목록 필터와 같은 다리표(`open_auction_snapshot_item`)에서 코드로 센다(EAT-230).
  const atoms = textArrayLiteral([...AUCTION_ITEM_ATOMS]);
  return sql`
    with ${eligibilityAreaCodeCte()},
    ${matchedEligibilityAreaCte(eligibility ?? [])},
    ${regionLabelCte()},
    ${itemAtomCte()},
    snapshot as (
      select distinct on (snapshot.auction_attempt_id)
        snapshot.open_auction_snapshot_id,
        snapshot.auction_attempt_id,
        snapshot.organization_id,
        snapshot.organization_label,
        snapshot.item_label,
        snapshot.title,
        snapshot.display_bid_no,
        snapshot.announcement_change_kind_code_value_id,
        snapshot.floor_rate,
        snapshot.region_sido_code_value_id,
        snapshot.region_sigungu_code_value_id,
        snapshot.terms_revision_id,
        snapshot.closes_at,
        snapshot.announced_at,
        snapshot.base_amount,
        snapshot.observed_at,
        snapshot.source_status_label
      from mart.open_auction_snapshot snapshot
      where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
      order by snapshot.auction_attempt_id, snapshot.observed_at desc
    ),
    open_scope as (
      select snapshot.*,
             (snapshot.closes_at at time zone ${KST_TIME_ZONE})::date as closes_on_kst,
             (snapshot.announced_at at time zone ${KST_TIME_ZONE})::date as announced_on_kst,
             ${eligibilityObservedExpression(sql`snapshot.terms_revision_id`)} as eligibility_observed,
             ${eligibilityMatchedExpression(sql`snapshot.terms_revision_id`)} as eligibility_matched
      from snapshot
      where ${openScopePredicate(sql`snapshot`, asOf)}
        and ${seatAreaPredicate(sql`snapshot.terms_revision_id`, query.seatAreaCodeValueIds)}
    ),
    region_scope as (
      select scope.*
      from open_scope scope
      where ${regionPredicate(sql`scope`, query.sidoCodeValueId, sigungu, query.includeUnknownRegion)}
    ),
    region_released as (
      select scope.*
      from open_scope scope
      where ${amountFilter}
        and ${itemAtomPredicate(sql`scope`, query.itemAtoms, query.includeUnknownItem, query.withItemReadings)}
    ),
    item_released as (
      select scope.*
      from region_scope scope
      where ${amountFilter}${eligibilityFilter}
    ),
    scoped as (
      select scope.*
      from item_released scope
      where ${itemAtomPredicate(sql`scope`, query.itemAtoms, query.includeUnknownItem, query.withItemReadings)}
    ),
    -- 어휘의 시도 전부가 0건까지 선다. 관측된 것만 세우면 화면이 "오늘 없다"와 "어휘에 없다"를 가르지 못한다
    -- (사용자 결정 2026-09-17, EAT-260). 소스가 그만 쓴다고 말한 코드는 행이 있을 때만 남는다.
    sido_counts as (
      select code.code_value_id, code.code, code.scheme, code.label, count(released.auction_attempt_id)::int as count
        from region_label code
        left join region_released released on released.region_sido_code_value_id = code.code_value_id
       where code.scheme = ${CODE_SCHEME_NAMES.auctionLocationSido}
       group by code.code_value_id, code.code, code.scheme, code.label, code.active
      having code.active or count(released.auction_attempt_id) > 0
    ),
    -- 시군구는 고른 시도 안에서만 센다. 어느 시군구가 그 시도 아래인지는 코드목록이 말한 상위(code_mapping의
    -- parent 관계)이고 코드 자릿수로 추측하지 않는다(AGENTS 2·6). 상위가 아직 관측되지 않은 짝은 활성 build에서
    -- 함께 관측된 행으로 남는다 — 어느 쪽이든 관측이다.
    sigungu_parent as (
      select mapping.from_code_value_id as code_value_id
        from core.code_mapping mapping
       where mapping.relation = 'parent'
         and mapping.to_code_value_id = ${query.sidoCodeValueId}::bigint
    ),
    sigungu_counts as (
      select code.code_value_id, code.code, code.scheme, code.label, count(released.auction_attempt_id)::int as count
        from region_label code
        left join region_released released
          on released.region_sigungu_code_value_id = code.code_value_id
         and released.region_sido_code_value_id = ${query.sidoCodeValueId}::bigint
       where ${query.sidoCodeValueId}::bigint is not null
         and code.scheme = ${CODE_SCHEME_NAMES.auctionLocationSigungu}
         and (code.code_value_id in (select sigungu_parent.code_value_id from sigungu_parent)
              or released.auction_attempt_id is not null)
       group by code.code_value_id, code.code, code.scheme, code.label, code.active
      having code.active or count(released.auction_attempt_id) > 0
    ),
    -- 원자 하나의 수는 그 원자 코드가 다리표로 붙은 행 수다. 다리표는 (행, 원자) 한 쌍이 한 번뿐이라
    -- 합성 라벨 행도 원자마다 한 번만 센다.
    --
    -- **원자마다 세지 않고 한 번 접는다.** 원자별 상관 서브쿼리로 쓰면 플래너가 다리표 쪽을 1행으로
    -- 추정하는데 실제로는 42,104행이라(다리표에 build 전부가 들어 있고 이 스캔에는 활성 build 조건이
    -- 없다) nested loop을 골라 원자 하나당 9,372만 번을 비교하고 그것을 여덟 번 돈다. 2026-09-24 운영
    -- 실측에서 요약 조회 76.0초 중 75.7초가 이 한 자리였다. 접어 두면 대상에서 다리표를 PK로 찾아가
    -- 147ms가 되고 결과 행은 바이트까지 같다.
    counted_items as (
      select item_atom.code as item, count(*) as count
        from item_released released
        join ${snapshotItemRows(query.withItemReadings)} bridge
          on bridge.open_auction_snapshot_id = released.open_auction_snapshot_id
        join item_atom on item_atom.code_value_id = bridge.item_code_value_id
       group by item_atom.code
    ),
    -- 어휘는 왼쪽에 둔다. 0건인 원자가 여덟 자리를 지켜야 화면이 "오늘 없다"와 "어휘에 없다"를 가른다.
    item_counts as (
      select atoms.item,
             atoms.ordinal,
             coalesce(counted_items.count, 0)::int as count
        from unnest(${atoms}::text[]) with ordinality as atoms(item, ordinal)
        left join counted_items on counted_items.item = atoms.item
    ),
    -- 두 집합을 날짜로 **한 번씩** 접는다. 달력 칸마다 세면 창 길이만큼 스캔이 늘어난다.
    scoped_by_day as (
      select scoped.closes_on_kst as date, count(*)::int as count from scoped group by 1
    ),
    released_by_day as (
      select scope.closes_on_kst as date, count(*)::int as count from region_scope scope group by 1
    ),
    -- 달력은 요청한 창의 날짜를 **전부** 낸다. 0건인 날을 빼면 화면이 "그날은 없다"와 "그날은 창 밖"을
    -- 구분하지 못하고, 사용자가 보는 것은 빈 칸이지 없는 칸이 아니다.
    calendar as (
      select day::date as date,
             coalesce(scoped_by_day.count, 0) as count,
             coalesce(released_by_day.count, 0) as released_count
        from generate_series(${query.calendarFrom}::date, ${query.calendarTo}::date, interval '1 day') as day
        left join scoped_by_day on scoped_by_day.date = day::date
        left join released_by_day on released_by_day.date = day::date
       order by day
    ),
    floors as (
      select scoped.floor_rate as rate, count(*)::int as count
        from scoped group by scoped.floor_rate order by count(*) desc, scoped.floor_rate
    ),
    -- 이 집합은 이미 열린 것만 담으므로(마감이 asOf보다 뒤이거나 미관측) 마감이 있는 가장 이른 날이
    -- 곧 다음 마감일이다. 날짜별 수를 다시 세지 않고 위에서 접은 것을 그대로 쓴다.
    next_day as (
      select date, count from scoped_by_day where date is not null order by date limit 1
    )
    select
      (select count(*) from scoped)::int as total_count,
      (select count(distinct scoped.organization_id) from scoped)::int as organization_count,
      (select count(*) from scoped
        where scoped.announced_on_kst = (${asOf}::timestamptz at time zone ${KST_TIME_ZONE})::date)::int
        as opened_today_count,
      -- 게시일은 목록 행이 주지 않아 상세를 딴 공고에만 있다. 못 센 수를 함께 내야 화면이 오늘 열린 수를
      -- 부분만 센 수로 말할 수 있고, 이 수가 전체와 같으면 아예 셀 수 없다는 뜻이다(AGENTS 3).
      (select count(*) from scoped where scoped.announced_at is null)::int as announced_unobserved_count,
      (select count(*) from scoped
        where scoped.closes_on_kst = (${asOf}::timestamptz at time zone ${KST_TIME_ZONE})::date)::int
        as closing_today_count,
      (select max(scoped.observed_at) from scoped) as latest_observed_at,
      (select jsonb_agg(jsonb_build_object('date', calendar.date, 'count', calendar.count,
                                           'releasedCount', calendar.released_count))
         from calendar) as calendar,
      -- 하한율을 문자열로 싣는다. jsonb 숫자로 내보내면 driver가 JSON을 파싱하며 90.000을 90으로 읽어
      -- 소수점 자리가 사라지고, 계약이 요구하는 scale 3에서 거부된다(AGENTS 15).
      (select jsonb_agg(jsonb_build_object('rate', floors.rate::text, 'count', floors.count))
         from floors) as floors,
      -- code_value_id는 문자열로 싣는다. JSON 숫자는 bigint를 무손실로 담지 못한다(ADR 0018). 순서는
      -- 소스의 코드 순(숫자 크기)이다 — 전부 세우는 목록이라 건수 순이면 고를 때마다 자리가 바뀐다.
      (select jsonb_agg(jsonb_build_object('codeValueId', sido_counts.code_value_id::text, 'code', sido_counts.code,
                                           'scheme', sido_counts.scheme, 'label', sido_counts.label,
                                           'count', sido_counts.count)
                        order by length(sido_counts.code), sido_counts.code)
         from sido_counts) as sido_counts,
      (select jsonb_agg(jsonb_build_object('codeValueId', sigungu_counts.code_value_id::text, 'code', sigungu_counts.code,
                                           'scheme', sigungu_counts.scheme, 'label', sigungu_counts.label,
                                           'count', sigungu_counts.count)
                        order by length(sigungu_counts.code), sigungu_counts.code)
         from sigungu_counts) as sigungu_counts,
      (select count(*) from region_released where region_released.region_sido_code_value_id is null)::int
        as region_unobserved_count,
      (select jsonb_agg(jsonb_build_object('item', item_counts.item, 'count', item_counts.count)
                        order by item_counts.ordinal)
         from item_counts) as item_counts,
      (select count(*) from item_released where ${itemUnobservedPredicate(sql`item_released`, query.withItemReadings)})::int as item_unobserved_count,
      (select jsonb_build_object('date', next_day.date, 'count', next_day.count) from next_day) as next_closing_day
  `;
}
