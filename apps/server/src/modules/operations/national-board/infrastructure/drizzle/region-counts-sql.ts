/**
 * @module 책임: 공고지역 시도·시군구 사전과, 오늘 새 공고·결과·개찰 줄을 공고지역마다 세는 SQL을 소유한다(#1182).
 *
 * 무엇이 오늘 줄이고 개찰 줄인지는 오늘 수집의 `dayRowsSql`·`openingRowsSql`이 소유한다. 여기서는 그 줄을 지역으로 나눌 뿐이다.
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import type { RoundSummarySource } from "../../../../../platform/database/round-summary/round-summary-basis";
import type { IntakeTodayKind, IntakeTodayWindow } from "../../../application/intake-today-reader";
import { CANCELLED_STATUS_NAME, openingRowsSql } from "../../../infrastructure/drizzle/intake-national-sql";
import { dayRowsSql } from "../../../infrastructure/drizzle/intake-today-day-rows-sql";
import { codeJson, instant, shapeKeysJson, utc } from "../../../infrastructure/drizzle/intake-today-sql";

/** 활성 build가 있는 갈래다. build가 없는 갈래는 줄이 없으므로 문장에 넣지 않는다. */
export interface ActiveLane {
  readonly kind: IntakeTodayKind;
  readonly buildId: bigint;
  /** 결과 갈래가 읽을 회차 요약의 기준이다(ADR 0139). 새 공고 갈래면 null이다. */
  readonly rounds: RoundSummarySource | null;
}

/** 한 갈래의 오늘 줄이다. 전국 현황판은 참가제한지역으로 거르지 않는다 — 공고지역과 다른 체계다(AGENTS 6). */
export function laneRowsSql(lane: ActiveLane, window: IntakeTodayWindow): SQL {
  return dayRowsSql({ ...lane, window, eligibilityAreaIds: null });
}

/**
 * 공고지역 사전이다. 시군구는 원천이 말한 `parent` 관계로만 시도에 묶고 코드 숫자로 짓지 않는다. 같은 시군구의 관계가 여럿이면 가장 나중에
 * 관측한 것 하나만 쓴다 — 시도를 옮긴 시군구가 옛 시도에도 0건으로 남지 않는다. 유효 시작일로는 고르지 않는다. 원천이 시작일을 주지 않은 관계에는 관측
 * 시각이 들어가, 옛 관계가 더 늦게 시작한 것처럼 보인다. 옮겼다가 처음 시도로 돌아온 시군구는 새 관계가 생기지 않아 가려내지 못한다. 그만 쓰는 코드도 내고,
 * 보일지는 건수를 아는 쪽이 정한다.
 */
export function regionCodesQuery(asOf: Temporal.Instant): SQL {
  const code = (row: SQL) => sql`json_build_object('active', ${row}.active, 'code', ${codeJson(sql`${row}.code_value_id`)})`;
  return sql`
    with region as materialized (
      select value.code_value_id, value.active, scheme.namespace as scheme
        from core.code_value value
        join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
       where scheme.namespace in (${CODE_SCHEME_NAMES.auctionLocationSido}, ${CODE_SCHEME_NAMES.auctionLocationSigungu})
    ),
    child as (
      select distinct on (region.code_value_id) parent.to_code_value_id as sido_id, region.code_value_id, region.active
        from region
        join core.code_mapping parent on parent.from_code_value_id = region.code_value_id and parent.relation = 'parent'
       where region.scheme = ${CODE_SCHEME_NAMES.auctionLocationSigungu}
       order by region.code_value_id, parent.evidence_observation_id desc, parent.code_mapping_id desc
    ),
    children as (
      select child.sido_id, json_agg(${code(sql`child`)} order by child.code_value_id) as sigungus from child group by child.sido_id
    )
    select ${code(sql`region`)} as sido,
           ${shapeKeysJson(sql`region.code_value_id`, asOf)} as shape_keys,
           coalesce(children.sigungus, '[]'::json) as sigungus
      from region
      left join children on children.sido_id = region.code_value_id
     where region.scheme = ${CODE_SCHEME_NAMES.auctionLocationSido}
     order by region.code_value_id`;
}

/** 오늘 줄을 (시도, 시군구) 쌍마다 센다. 개찰 수는 회차 요약에서 읽으므로 결과 갈래의 build가 있을 때만 있다. */
export function regionCountsQuery(lanes: readonly ActiveLane[], window: IntakeTodayWindow): SQL {
  const facts = lanes.flatMap((lane) => {
    const rows = sql`select ${lane.kind}::text as fact, lane.sido_id, lane.sigungu_id, false as opened from (${laneRowsSql(lane, window)}) lane`;
    if (lane.kind === "notices") return [rows];
    const openings = openingRowsSql({ rounds: lane.rounds, dayStart: window.from, dayEnd: window.until });
    return [rows, sql`select 'openings'::text as fact, opening.sido_id, opening.sigungu_id, opening.opened from (${openings}) opening`];
  });
  return sql`
    select fact.sido_id::text as sido_id, fact.sigungu_id::text as sigungu_id,
           count(*) filter (where fact.fact = 'notices')::integer as notices,
           count(*) filter (where fact.fact = 'results')::integer as results,
           count(*) filter (where fact.fact = 'openings')::integer as openings,
           count(*) filter (where fact.fact = 'openings' and fact.opened)::integer as opened
      from (${sql.join(facts, sql` union all `)}) fact
     group by fact.sido_id, fact.sigungu_id`;
}

/**
 * `[from, until)` 안에서 개찰이 있는 첫 KST 날짜의 시작이다. 취소 공고는 건너뛰므로 취소만 있는 날은 나오지 않는다. 창 안에 없으면 행이 없다.
 *
 * 취소인지는 join이 아니라 줄마다 개정본 하나를 찾아 본다. 회차를 개찰 시각 차례로 읽다가 첫 줄에서 멈춰야 하는데, join으로 쓰면 planner가 개정본 표를
 * 통째로 훑는 계획을 고를 수 있다(`intakeFirstOpeningDayQuery`와 같은 까닭, #1264).
 */
export function nextOpeningDayQuery(input: { readonly rounds: RoundSummarySource; readonly from: Temporal.Instant; readonly until: Temporal.Instant }): SQL {
  return sql`
    select ${utc(sql`date_trunc('day', summary.opened_at at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'`)} as day_start
      from ${roundSummaryRelation(input.rounds).rows} summary
     where summary.opened_at >= ${instant(input.from)} and summary.opened_at < ${instant(input.until)}
       and summary.quarantine_reason is null
       and (select revision.source_status from core.auction_revision revision
             where revision.auction_revision_id = summary.auction_revision_id) <> ${CANCELLED_STATUS_NAME}::text
     order by summary.opened_at
     limit 1`;
}

/** 하루의 개찰 공고 수다. 날짜는 `nextOpeningDayQuery`가 먼저 찾는다. */
export function openingCountQuery(day: Parameters<typeof openingRowsSql>[0]): SQL {
  return sql`select count(*)::integer as openings from (${openingRowsSql(day)}) opening`;
}
