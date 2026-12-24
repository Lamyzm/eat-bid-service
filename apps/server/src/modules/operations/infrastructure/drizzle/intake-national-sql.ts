/**
 * @module 책임: 홈 전국 칸이 읽는 공개 수 SQL — 오늘 결과의 낙찰 업체 순위, 오늘 새 공고의 품목 원자별 수, 앞날 마지막 새 공고 시각, 개찰 예정
 * 공고의 공고지역 시도별 수 — 를 소유한다(#1243).
 *
 * 오늘 줄(`day_row`)의 정의와 참가제한지역 거름은 `intake-today-day-rows-sql.ts`, 시도 코드·도형 키 JSON은 `intake-today-sql.ts`가 소유한다. 회차
 * 띠·쪽 읽기와 나눈 까닭: 그쪽은 회차 붙이기 규칙이 바뀔 때, 이쪽은 홈 전국 칸의 셈이 바뀔 때 바뀐다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import type { RoundSummarySource } from "../../../../platform/database/round-summary/round-summary-basis";
import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { itemAtomCte } from "../../../procurement/infrastructure/drizzle/open-auction-queries";
import { supplierPartyLabelSql } from "../../../procurement/infrastructure/drizzle/organization-label-sql";
import type { IntakeTodayScope } from "../../application/intake-today-reader";
import { dayRowCtes } from "./intake-today-day-rows-sql";
import { codeJson, shapeKeysJson } from "./intake-today-sql";

/** eaT 공고 상태 이름 가운데 취소다. 열린 공고 목록이 같은 글자로 취소를 가린다(`open-auction-queries.ts`). */
export const CANCELLED_STATUS_NAME = "공고취소";
/** eaT 공고 상태 이름 가운데 유찰이다. 유찰은 넣은 업체가 있어도 명단이 오지 않아, 결과가 나왔는지를 이 상태로만 알 수 있다. */
const FAILED_STATUS_NAME = "유찰";

function instant(value: Temporal.Instant): SQL {
  return sql`${value.toString()}::timestamptz`;
}

function utc(column: SQL): SQL {
  return sql`to_char(${column} at time zone 'UTC', ${UTC_INSTANT_FORMAT})`;
}

/**
 * 오늘 결과 줄의 낙찰 업체 순위다. 결과 줄의 `winner`와 같은 열(`winner_supplier_party_id`, eaT 낙찰 결정)로 세므로 오늘 결과 줄에서 업체마다 센
 * 수와 같다. 순위는 같은 수면 같은 순위(`rank()`, 1·2·2·4)이고, 싣는 순서는 수 많은 순 → 이름 → 업체 id다. 이름은 셈 뒤에 업체마다 한 번 읽는다.
 */
export function intakeTodayWinnersQuery(scope: IntakeTodayScope, limit: number): SQL {
  return sql`
    with ${dayRowCtes(scope)},
    winner_count as (
      select summary.winner_supplier_party_id as party, count(*)::integer as auction_count
        from day_row
        cross join ${roundSummaryRelation(scope.rounds).at(sql`day_row.auction_attempt_id`)} summary
       where summary.winner_supplier_party_id is not null
       group by summary.winner_supplier_party_id
    ),
    labeled as (
      select winner_count.*, ${supplierPartyLabelSql(sql`winner_count.party`)} as label from winner_count
    ),
    ranked as (
      select labeled.*,
             rank() over (order by labeled.auction_count desc)::integer as rank,
             row_number() over (order by labeled.auction_count desc, labeled.label nulls last, labeled.party) as position
        from labeled
    )
    select (select count(*)::integer from day_row) as results,
           (select coalesce(sum(winner_count.auction_count), 0)::integer from winner_count) as awarded,
           coalesce((select json_agg(json_build_object(
                       'rank', ranked.rank,
                       'supplier_party_id', ranked.party::text,
                       'label', ranked.label,
                       'auction_count', ranked.auction_count
                     ) order by ranked.position)
                      from ranked where ranked.position <= ${limit}), '[]'::json) as top`;
}

/**
 * 오늘 새 공고 줄의 품목 원자별 수다. 시도·품목·찾기 거름과 상관없이 오늘 줄 전체(참가제한지역 거름을 보냈다면 통과한 줄)로 센다. 원자 다리표는
 * 공고의 최신 관측 행(`day_row.open_auction_snapshot_id`)에 붙는다. 원자를 하나도 관측하지 못한 공고는 따로 센다.
 */
export function intakeTodayItemCountsQuery(scope: IntakeTodayScope & { readonly buildId: bigint }): SQL {
  return sql`
    with ${itemAtomCte()}, ${dayRowCtes(scope)},
    row_item as (
      select distinct day_row.auction_attempt_id, item_atom.code
        from day_row
        join mart.open_auction_snapshot_item bridge on bridge.open_auction_snapshot_id = day_row.open_auction_snapshot_id
        join item_atom on item_atom.code_value_id = bridge.item_code_value_id
    )
    select coalesce((select json_object_agg(item_count.code, item_count.count)
                       from (select row_item.code, count(*)::integer as count from row_item group by row_item.code) item_count), '{}'::json) as items,
           (select count(*)::integer from day_row
             where not exists (select 1 from row_item where row_item.auction_attempt_id = day_row.auction_attempt_id)) as unknown_item_count`;
}

/** 활성 새 공고 build에서 그 날 앞에 처음 보인 가장 늦은 시각이다. (build, 처음 보인 시각 desc) 색인에서 한 줄 읽고 멈춘다. */
export function intakeLastArrivalBeforeQuery(scope: IntakeTodayScope & { readonly buildId: bigint }): SQL {
  return sql`
    select ${utc(sql`max(snapshot.first_visible_at)`)} as arrived_at
      from mart.open_auction_snapshot snapshot
     where snapshot.build_id = ${scope.buildId}::bigint
       and snapshot.first_visible_at < ${instant(scope.window.from)}`;
}

/**
 * 개찰 예정 공고가 있는 첫 KST 날짜의 시작이다. 개찰 시각은 회차 요약의 `opened_at`(eaT 공고 상세의 개찰 일시, 개찰 전에도 있다)이다. build에 든 공고는
 * (build, opened_at) 색인을 `[from, until)` 앞에서부터 읽어 격리되지 않은 첫 회차 하나에서 멈춘다. 창 안에 없으면 행이 없다.
 *
 * 그날의 수(`intakeOpeningsDayQuery`)와 문장을 나눈 까닭: 한 문장에서 이 값을 CTE로 넘기면 planner가 둘째 범위가 하루인지 몰라 회차를 훨씬 많이
 * 잡고, 개정본 표를 통째로 훑어 붙이는 계획을 고른다(#1264 CI, 추정 386만 행). 날짜를 값으로 넘기면 하루 범위의 색인 읽기가 된다.
 */
export function intakeFirstOpeningDayQuery(input: { readonly rounds: RoundSummarySource | null; readonly from: Temporal.Instant; readonly until: Temporal.Instant }): SQL {
  return sql`
    select ${utc(sql`date_trunc('day', summary.opened_at at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'`)} as day_start
      from ${roundSummaryRelation(input.rounds).rows} summary
     where summary.opened_at >= ${instant(input.from)} and summary.opened_at < ${instant(input.until)}
       and summary.quarantine_reason is null
     order by summary.opened_at
     limit 1`;
}

/**
 * 하루(`[dayStart, dayEnd)`) 개찰하는 공고 줄이다. 공고마다 최신 개정본 한 줄이고, 취소 공고(최신 개정본의 eaT 상태 이름이 `공고취소`)와 격리된
 * 회차는 뺀다. 개찰 예정 수와 전국 현황판이 같은 줄을 센다.
 *
 * `opened`는 결과가 나온 공고다 — 명단이 있거나, 명단 없이 최신 개정본의 eaT 상태 이름이 `유찰`이다. 명단 투찰 수 0은 개찰 전 관측에도 있어 유찰의
 * 근거로 쓰지 않는다. 처음 보인 시각(`result_visible_at`)으로도 판정하지 않는다 — 명단을 가진 채 mart에 처음 들어온 회차는 그 시각을 몰라 null이다.
 */
export function openingRowsSql(input: { readonly rounds: RoundSummarySource | null; readonly dayStart: Temporal.Instant; readonly dayEnd: Temporal.Instant }): SQL {
  return sql`
      select summary.region_sido_code_value_id as sido_id, summary.region_sigungu_code_value_id as sigungu_id,
             (summary.list_count is not null or revision.source_status = ${FAILED_STATUS_NAME}::text) as opened
        from ${roundSummaryRelation(input.rounds).rows} summary
        join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
       where summary.opened_at >= ${instant(input.dayStart)} and summary.opened_at < ${instant(input.dayEnd)}
         and summary.quarantine_reason is null
         and revision.source_status <> ${CANCELLED_STATUS_NAME}::text`;
}

/**
 * 하루 개찰 예정 공고(`openingRowsSql`)의 공고지역 시도별 수다. 그 날의 공고가 모두 취소라면 0건인 그 날을 낸다 — 취소만 있는 날은 드물고, 다음
 * 날을 찾으려면 창을 다시 훑어야 한다.
 */
export function intakeOpeningsDayQuery(input: {
  readonly rounds: RoundSummarySource | null;
  readonly dayStart: Temporal.Instant;
  readonly dayEnd: Temporal.Instant;
  readonly asOf: Temporal.Instant;
}): SQL {
  return sql`
    with day_opening as materialized (${openingRowsSql(input)}),
    sido_count as (
      select day_opening.sido_id, count(*)::integer as count from day_opening where day_opening.sido_id is not null group by day_opening.sido_id
    )
    select (select count(*)::integer from day_opening) as total,
           (select count(*)::integer from day_opening where day_opening.sido_id is null) as unknown_region_count,
           (select coalesce(json_agg(json_build_object(
                     'sido', ${codeJson(sql`sido_count.sido_id`)},
                     'shape_keys', ${shapeKeysJson(sql`sido_count.sido_id`, input.asOf)},
                     'count', sido_count.count
                   ) order by sido_count.count desc, sido_count.sido_id), '[]'::json)
              from sido_count) as sidos`;
}
