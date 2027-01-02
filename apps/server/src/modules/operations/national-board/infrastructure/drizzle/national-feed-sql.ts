/**
 * @module 책임: 하루에 들어온 새 공고와 결과를 받은 시각으로 묶고, 고른 묶음마다 보일 줄에만 공고 사실을 붙여 한 행으로 내는 SQL과, 어느 날에 소식이
 * 있는지 찾는 SQL을 소유한다(#1182).
 *
 * 묶음과 차례를 SQL이 정하는 까닭: 갈래마다 앞부분만 읽어 화면에서 섞으면 한쪽의 뒷부분이 빠진 채 시간순으로 보인다. 이름 찾기처럼 줄마다 드는 읽기는
 * 보일 줄을 고른 뒤에만 한다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { IntakeTodayWindow } from "../../../application/intake-today-reader";
import { instant, pageDetailSql, rowFactsJsonEntries, utc } from "../../../infrastructure/drizzle/intake-today-sql";
import type { FeedFilter, FeedGroupPick, FeedPagePick } from "../../application/national-board-reader";
import { laneRowsSql, type ActiveLane } from "./region-counts-sql";

interface FeedScope {
  /** 거름의 갈래에 든 것만이고 하나 이상이다. */
  readonly lanes: readonly ActiveLane[];
  readonly window: IntakeTodayWindow;
  readonly filter: FeedFilter;
}

function regionPredicate({ sidoId, foldedSidoIds = [], sigunguIds }: FeedFilter): SQL {
  const sido = sidoId === null ? sql`true` : sql`lane.sido_id = any(${bigintArrayLiteral([sidoId, ...foldedSidoIds])}::bigint[])`;
  const sigungu = sigunguIds === null ? sql`true` : sql`lane.sigungu_id = any(${bigintArrayLiteral(sigunguIds)}::bigint[])`;
  return sql`${sido} and ${sigungu}`;
}

/**
 * 갈래마다 구간 안에서 가장 늦게 들어온 줄 하나를 (build, 처음 보인 시각) 색인에서 읽고 멈춘다. 하루의 줄(`dayRowsSql`)과 같은 열과 같은 격리 거름을 쓰므로, 찾은
 * 시각이 든 날에는 줄이 하나 이상 있다. 정렬을 `desc nulls last`로 색인과 같게 적어야 한 줄에서 멈춘다. 그냥 `desc`는 nulls first라 구간의 줄을 모두 읽어 정렬한다.
 */
export function latestArrivalQuery(lanes: readonly ActiveLane[], from: Temporal.Instant, until: Temporal.Instant): SQL {
  const latest = lanes.map(({ kind, buildId, rounds }) => kind === "notices"
    ? sql`(select snapshot.first_visible_at as arrived_at from mart.open_auction_snapshot snapshot
            where snapshot.build_id = ${buildId}::bigint
              and snapshot.first_visible_at >= ${instant(from)} and snapshot.first_visible_at < ${instant(until)}
            order by snapshot.first_visible_at desc nulls last limit 1)`
    : sql`(select summary.result_visible_at as arrived_at from ${roundSummaryRelation(rounds).rows} summary
            where summary.result_visible_at >= ${instant(from)} and summary.result_visible_at < ${instant(until)}
              and summary.quarantine_reason is null
            order by summary.result_visible_at desc nulls last limit 1)`);
  return sql`select ${utc(sql`max(lane.arrived_at)`)} as arrived_at from (${sql.join(latest, sql` union all `)}) lane`;
}

/** 거름을 통과한 그 날 줄(`feed_row`)과 그 묶음마다의 수(`feed_group`)다. */
function feedCtes({ lanes, window, filter }: FeedScope): SQL {
  const rows = lanes.map((lane) => sql`
      select ${lane.kind}::text as kind, lane.auction_attempt_id, lane.arrived_at
        from (${laneRowsSql(lane, window)}) lane
       where ${regionPredicate(filter)}`);
  return sql`
    feed_row as materialized (${sql.join(rows, sql` union all `)}),
    feed_group as (
      select feed_row.kind, feed_row.arrived_at, count(*)::integer as count from feed_row group by feed_row.kind, feed_row.arrived_at
    )`;
}

/**
 * 고른 묶음(`shown_group`)과 줄(`shown_row`)에 공고 사실을 붙여 한 행으로 낸다. `total`은 고르기와 상관없이 거름 전체의 줄 수다. 같은 시각이면
 * 새 공고가 결과보다 먼저다.
 */
function feedSelect(lanes: readonly ActiveLane[], hasMore: SQL): SQL {
  const facts = lanes.map((lane) => sql`
      select detail_row.kind, detail_row.arrived_at, detail_row.auction_attempt_id, json_build_object(${rowFactsJsonEntries(sql`detail_row`)}) as facts
        from (${pageDetailSql(lane, sql`(select * from shown_row where shown_row.kind = ${lane.kind}::text)`)}) detail_row`);
  return sql`
    row_fact as (${sql.join(facts, sql` union all `)}),
    group_rows as (
      select row_fact.kind, row_fact.arrived_at, json_agg(row_fact.facts order by row_fact.auction_attempt_id desc) as rows
        from row_fact group by row_fact.kind, row_fact.arrived_at
    )
    select (select count(*)::integer from feed_row) as total,
           ${hasMore} as has_more,
           coalesce((
             select json_agg(json_build_object(
                      'kind', shown_group.kind,
                      'arrived_at', ${utc(sql`shown_group.arrived_at`)},
                      'count', shown_group.count,
                      'rows', coalesce(group_rows.rows, '[]'::json)
                    ) order by shown_group.arrived_at desc, shown_group.kind = 'results')
               from shown_group
               left join group_rows on group_rows.kind = shown_group.kind and group_rows.arrived_at = shown_group.arrived_at
           ), '[]'::json) as groups`;
}

/**
 * 받은 시각 `instants`개의 묶음을 묶음마다 앞 `rowsPerGroup`줄과 함께 읽는다. 시각으로 자르므로 같은 시각의 새 공고와 결과는 한 쪽에 함께 있고, 다음 쪽이
 * 앞 쪽과 겹치지 않는다. 하나 더 읽어 뒤가 있는지 안다.
 */
export function feedPageQuery(scope: FeedScope, pick: FeedPagePick): SQL {
  const earlier = pick.before === null ? sql`true` : sql`feed_group.arrived_at < ${instant(pick.before)}`;
  return sql`
    with ${feedCtes(scope)},
    page_instant as (
      select distinct feed_group.arrived_at from feed_group where ${earlier} order by feed_group.arrived_at desc limit ${pick.instants + 1}
    ),
    shown_group as (
      select feed_group.* from feed_group
       where feed_group.arrived_at in (select page_instant.arrived_at from page_instant order by page_instant.arrived_at desc limit ${pick.instants})
    ),
    numbered as (
      select feed_row.*, row_number() over (partition by feed_row.kind, feed_row.arrived_at order by feed_row.auction_attempt_id desc) as position
        from feed_row
        join shown_group on shown_group.kind = feed_row.kind and shown_group.arrived_at = feed_row.arrived_at
    ),
    shown_row as materialized (
      select numbered.kind, numbered.arrived_at, numbered.auction_attempt_id from numbered where numbered.position <= ${pick.rowsPerGroup}
    ),
    ${feedSelect(scope.lanes, sql`(select count(*) > ${pick.instants} from page_instant)`)}`;
}

/**
 * 묶음 하나의 줄을 `after` 다음부터 읽는다. 묶음의 시각은 응답에 실었던 값이 그대로 돌아오고 저장 정밀도가 마이크로초라 같은지로 견준다. 묶음이
 * 사라졌으면 묶음 없이 `total`만 온다.
 */
export function feedGroupQuery(scope: FeedScope, pick: FeedGroupPick): SQL {
  const inGroup = (row: SQL) => sql`${row}.kind = ${pick.kind}::text and ${row}.arrived_at = ${instant(pick.arrivedAt)}`;
  const later = pick.after === null ? sql`true` : sql`feed_row.auction_attempt_id < ${pick.after}::bigint`;
  return sql`
    with ${feedCtes(scope)},
    shown_group as (select feed_group.* from feed_group where ${inGroup(sql`feed_group`)}),
    shown_row as materialized (
      select feed_row.kind, feed_row.arrived_at, feed_row.auction_attempt_id from feed_row
       where ${inGroup(sql`feed_row`)} and ${later}
       order by feed_row.auction_attempt_id desc
       limit ${pick.rows}
    ),
    ${feedSelect(scope.lanes, sql`false`)}`;
}
