/**
 * @module 책임: 오늘 수집이 오늘 줄(새 공고는 활성 build의 `first_visible_at`, 결과는 build와 그 뒤 수집을 합친 회차 요약의 `result_visible_at`)과
 * `ingest.run` 회차를 잇는 SQL — 갈래 ↔ 모드 대응, 회차 붙이기, 시도별 건수, 회차 묶음 쪽 읽기 — 을 소유한다(05 §5.5).
 *
 * 오늘 줄(`day_row`)이 무엇인지와 참가제한지역 거름은 `intake-today-day-rows-sql.ts`가 소유한다. 여기서는 그 CTE 위에 회차·시도·쪽을 얹는다.
 *
 * 색인. 오늘 줄은 `open_auction_snapshot_build_first_visible_idx`·`org_round_summary_build_result_visible_idx`(build, 시각 desc)로 그 날 범위만
 * 읽는다. 회차는 `ingest_run_mode_status_ended_idx (mode, status, ended_at desc nulls last)`를 모드마다 그 날 + 앞 사흘 범위로 짚는다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { publicationFinishedAt } from "../../../../platform/database/round-summary/round-summary-source";
import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { SIDO_SHAPE_SCHEME } from "../../../procurement/infrastructure/drizzle/area-market-national-queries";
import { itemAtomCte, searchPredicate } from "../../../procurement/infrastructure/drizzle/open-auction-queries";
import { organizationLabelSql, supplierPartyLabelSql } from "../../../procurement/infrastructure/drizzle/organization-label-sql";
import { textArrayLiteral } from "../../../../platform/database/sql-values";
import type { IntakeTodayKind, IntakeTodayPageQuery, IntakeTodayRowFilter, IntakeTodayScope } from "../../application/intake-today-reader";
import { INTAKE_LANE_MODES, RECONCILE_MODE } from "./intake-status-sql";
import { dayRowCtes, eligibilityJson } from "./intake-today-day-rows-sql";

/**
 * 갈래마다 줄을 싣는 회차의 모드다. 정기 수집 모드는 수집 표지의 대응표(`INTAKE_LANE_MODES`, #949 전까지 서버 상수) 그대로이고 정리 회차를
 * 더한다 — 운영 30일에 열린 공고 build의 촉발 회차가 poll-open과 daily-reconcile뿐이었다(2026-12-16). replay·backfill은 재처리라 회차 띠에
 * 그리지 않는다. 그런 build가 실은 줄은 그 앞에 끝난 정기 회차에 붙는다.
 */
export const INTAKE_TODAY_LANE_MODES: readonly { readonly lane: IntakeTodayKind; readonly mode: string; readonly reconcile: boolean }[] = [
  ...INTAKE_LANE_MODES.map((entry) => ({ lane: entry.lane, mode: entry.mode, reconcile: false })),
  { lane: "notices", mode: RECONCILE_MODE, reconcile: true },
  { lane: "results", mode: RECONCILE_MODE, reconcile: true },
];

/** 그 날 첫 줄이 앞날 저녁 회차에 붙을 수 있어 회차를 그 날 시작보다 사흘 앞부터 본다. 수집은 매일 돌지만(ADR 0133) 하루 이틀 멈춘 뒤의 첫 회차도 잡는다. */
const RUN_LOOKBACK = "3 days";

export function instant(value: Temporal.Instant): SQL {
  return sql`${value.toString()}::timestamptz`;
}

/** 시각 열을 UTC 문자열로 낸다. JSON 줄 안의 시각은 driver가 풀지 않으므로 꼴을 여기서 정한다. */
export function utc(column: SQL): SQL {
  return sql`to_char(${column} at time zone 'UTC', ${UTC_INSTANT_FORMAT})`;
}

/** 코드 참조 한 건(JSON)이다. 라벨은 그 코드의 가장 나중 관측이다. 코드가 없으면 null이다. */
export function codeJson(codeValueId: SQL): SQL {
  return sql`(
    select json_build_object(
             'code_value_id', code.code_value_id::text,
             'code', code.code,
             'scheme', scheme.namespace,
             'label', (select observation.label from core.code_label_observation observation
                        where observation.code_value_id = code.code_value_id
                        order by observation.observed_at desc, observation.code_label_observation_id desc
                        limit 1))
      from core.code_value code
      join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
     where code.code_value_id = ${codeValueId})`;
}

/**
 * 시도 코드의 도형 키다. 도형 대응은 `core.code_mapping`의 검토된 매핑만 소유하고 여기서 지어내지 않는다(ADR 0121 결정 3, AGENTS 6). 공고지역
 * 시도 코드에 매핑이 없으면 빈 배열이고 그 시도는 지도에서 빠지고 목록에는 남는다.
 */
export function shapeKeysJson(codeValueId: SQL, asOf: Temporal.Instant): SQL {
  return sql`(
    select coalesce(json_agg(shape.code order by shape.code), '[]'::json)
      from core.code_mapping mapping
      join core.code_value shape on shape.code_value_id = mapping.to_code_value_id
      join core.code_scheme shape_scheme on shape_scheme.code_scheme_id = shape.code_scheme_id
     where mapping.from_code_value_id = ${codeValueId}
       and shape_scheme.namespace = ${SIDO_SHAPE_SCHEME}
       and mapping.status = 'reviewed'
       and mapping.relation in ('exact', 'overlaps')
       and (mapping.valid_from is null or mapping.valid_from <= ${instant(asOf)})
       and (mapping.valid_to is null or mapping.valid_to > ${instant(asOf)}))`;
}

/**
 * 공통 CTE 셋이다.
 * - `lane_run`: 이 갈래 모드의 발행 회차다. 회차는 workflow 하나이고(한 예약 실행이 run 둘을 남기는 일이 있다, #391) 대표 id는 가장 늦게
 *   끝난 run이다. 이름 없는 옛 run은 run 하나가 회차 하나다. 관측 시각 뒤에 끝난 회차는 보지 않는다. 회차가 끝난 시각은 발행이 끝난 시각이다 —
 *   `run.ended_at`은 반영을 시작한 시각이라, 그 시각으로 고르면 반영이 겹친 다른 회차에 줄이 붙는다(ADR 0140).
 * - `day_row`: 받은 시각이 그 날인 줄이다. 열린 공고 snapshot은 공고마다 관측이 여럿이라 가장 나중 관측 하나를 고른다.
 *   회차 요약은 격리된 회차를 화면에 내지 않는 규칙(`quarantine_reason is null`)을 따른다. 참가제한지역 거름을 보냈다면 거른 줄이다.
 * - `arrival_run`: 받은 시각마다 그때까지 끝난 마지막 회차다. 결과는 명단을 처음 실은 발행이 끝난 시각이라 그 회차의 끝과 같다(반영 중에 읽은 build의
 *   줄은 더 이르러 앞 회차에 붙을 수 있다, ADR 0140 결정 5). 새 공고는 build 활성화 시각이고, build는 회차가 끝난 뒤에 서므로 "시각을 담은 회차 구간"으로는 어느 회차에도 걸리지 않는다(운영: 회차 끝 뒤 약 10초).
 */
function baseCtes(scope: IntakeTodayScope): SQL {
  const modes = INTAKE_TODAY_LANE_MODES.filter((entry) => entry.lane === scope.kind);
  const modeValues = sql.join(modes.map((entry) => sql`(${entry.mode}::text, ${entry.reconcile}::boolean)`), sql`, `);
  const { from, asOf } = scope.window;
  return sql`
    lane_mode(mode, reconcile) as (values ${modeValues}),
    lane_run as materialized (
      select (array_agg(run.run_id::text order by run.ended_at desc, run.run_id desc))[1] as run_id,
             min(run.started_at) as started_at,
             max(coalesce(${publicationFinishedAt(sql`publication`)}, run.ended_at)) as ended_at,
             bool_or(lane_mode.reconcile) as reconcile
        from lane_mode
        join ingest.run run on run.mode = lane_mode.mode
        left join ingest.publication publication on publication.run_id = run.run_id and publication.status = 'published'
       where run.status = 'published'
         and run.ended_at <= ${instant(asOf)}
         and run.ended_at >= ${instant(from)} - interval '${sql.raw(RUN_LOOKBACK)}'
       group by coalesce(run.workflow_name, run.run_id::text)
    ),
    ${dayRowCtes(scope)},
    arrival_run as materialized (
      select arrival.arrived_at, picked.run_id
        from (select distinct day_row.arrived_at from day_row) arrival
        left join lateral (
          select lane_run.run_id from lane_run
           where lane_run.ended_at <= arrival.arrived_at
           order by lane_run.ended_at desc, lane_run.run_id desc
           limit 1
        ) picked on true
    )`;
}

/**
 * 회차 띠·시도별 건수·지역 모름·표본 수를 한 행으로 낸다. 회차 띠는 그 날 끝난 회차와, 그 날 줄이 붙은 앞날 회차다. 참가제한지역 거름을 보냈다면
 * 회차 건수·시도별 건수·표본 수는 모두 거름을 통과한 줄로 센다 — 한 응답 안에서 줄과 숫자가 다른 집합을 말하지 않게 한다.
 */
export function intakeTodayOverviewQuery(scope: IntakeTodayScope): SQL {
  return sql`
    with ${baseCtes(scope)},
    run_count as (
      select arrival_run.run_id, count(*)::integer as count
        from day_row join arrival_run on arrival_run.arrived_at = day_row.arrived_at
       where arrival_run.run_id is not null
       group by arrival_run.run_id
    ),
    sido_count as (
      select day_row.sido_id, count(*)::integer as count from day_row where day_row.sido_id is not null group by day_row.sido_id
    )
    select
      (select coalesce(json_agg(json_build_object(
                'run_id', lane_run.run_id,
                'reconcile', lane_run.reconcile,
                'started_at', ${utc(sql`lane_run.started_at`)},
                'ended_at', ${utc(sql`lane_run.ended_at`)},
                'count', coalesce(run_count.count, 0)
              ) order by lane_run.started_at, lane_run.run_id), '[]'::json)
         from lane_run left join run_count on run_count.run_id = lane_run.run_id
        where lane_run.ended_at >= ${instant(scope.window.from)} or run_count.run_id is not null) as runs,
      (select coalesce(json_agg(json_build_object(
                'sido', ${codeJson(sql`sido_count.sido_id`)},
                'shape_keys', ${shapeKeysJson(sql`sido_count.sido_id`, scope.window.asOf)},
                'count', sido_count.count
              ) order by sido_count.count desc, sido_count.sido_id), '[]'::json)
         from sido_count) as sidos,
      (select count(*)::integer from day_row where day_row.sido_id is null) as unknown_region_count,
      (select count(*)::integer from day_row) as sample_count,
      ${eligibilityJson(scope)} as eligibility`;
}

/** 줄을 읽을 갈래와 그 활성 build다. */
export type IntakeLaneSource = Pick<IntakeTodayScope, "kind" | "buildId" | "rounds">;

/** 쪽에 고른 줄의 칸이다. 갈래마다 읽는 mart가 달라 칸을 따로 적는다. 라벨·제목은 쪽 줄(최대 21)마다 색인 한 번이다. */
function detailColumns({ kind, buildId, rounds }: IntakeLaneSource): SQL {
  if (kind === "notices") {
    return sql`
      cross join lateral (
        select snapshot.* from mart.open_auction_snapshot snapshot
         where snapshot.build_id = ${buildId}::bigint and snapshot.auction_attempt_id = page.auction_attempt_id
         order by snapshot.observed_at desc limit 1
      ) source
      cross join lateral (
        select source.organization_id, source.organization_label as organization_label, source.title, source.display_bid_no,
               ${utc(sql`source.closes_at`)} as closes_at, ${utc(sql`source.opens_at`)} as opens_at, source.item_label,
               null::text as opened_at, null::text as winner_party_id, null::text as winner_label,
               null::text as awarded_bid_rate, null::integer as list_count
      ) detail`;
  }
  return sql`
    cross join ${roundSummaryRelation(rounds).at(sql`page.auction_attempt_id`)} source
    left join core.auction_revision revision on revision.auction_revision_id = source.auction_revision_id
    cross join lateral (
      select source.organization_id, ${organizationLabelSql(sql`source.organization_id`)} as organization_label,
             revision.title, revision.display_bid_no,
             null::text as closes_at, null::text as opens_at, ${utc(sql`source.opened_at`)} as opened_at,
             source.winner_supplier_party_id::text as winner_party_id,
             case when source.winner_supplier_party_id is null then null
                  else ${supplierPartyLabelSql(sql`source.winner_supplier_party_id`)} end as winner_label,
             source.awarded_bid_rate::text as awarded_bid_rate, source.list_count,
             revision.source_category_label as item_label
    ) detail`;
}

/**
 * 고른 공고(`page`: `auction_attempt_id`를 가진 줄)에 화면이 그릴 공고 사실을 붙인다. 오늘 수집의 쪽과 전국 현황판의 묶음이 같은 칸을 읽는다.
 */
export function pageDetailSql(source: IntakeLaneSource, page: SQL): SQL {
  return sql`
      select page.*, detail.*,
             source.region_sido_code_value_id, source.region_sigungu_code_value_id,
             source.base_amount::text as base_amount, source.currency, source.floor_rate::text as floor_rate
        from ${page} page
        ${detailColumns(source)}`;
}

/** `pageDetailSql` 한 줄의 공고 사실을 `json_build_object`에 넣을 이름·값 쌍으로 낸다. 읽는 쪽은 `intakeNoticeFactsOf`·`intakeResultFactsOf`다. */
export function rowFactsJsonEntries(row: SQL): SQL {
  return sql`
                      'auction_attempt_id', ${row}.auction_attempt_id::text,
                      'organization_id', ${row}.organization_id::text,
                      'organization_label', ${row}.organization_label,
                      'title', ${row}.title,
                      'display_bid_no', ${row}.display_bid_no,
                      'sido', ${codeJson(sql`${row}.region_sido_code_value_id`)},
                      'sigungu', ${codeJson(sql`${row}.region_sigungu_code_value_id`)},
                      'base_amount', ${row}.base_amount,
                      'currency', ${row}.currency,
                      'floor_rate', ${row}.floor_rate,
                      'closes_at', ${row}.closes_at,
                      'opens_at', ${row}.opens_at,
                      'opened_at', ${row}.opened_at,
                      'winner_party_id', ${row}.winner_party_id,
                      'winner_label', ${row}.winner_label,
                      'awarded_bid_rate', ${row}.awarded_bid_rate,
                      'list_count', ${row}.list_count,
                      'item_label', ${row}.item_label`;
}

/** 품목 원자가 하나라도 붙은 공고인가다. 원자 다리표는 열린 공고 목록·넣을 공고 품목 칸과 같은 `open_auction_snapshot_item`이다. */
function anyItem(snapshotId: SQL, codes: readonly string[] | null): SQL {
  const match = codes === null ? sql`true` : sql`item_atom.code = any(${textArrayLiteral(codes)}::text[])`;
  return sql`exists (select 1 from mart.open_auction_snapshot_item bridge
                       join item_atom on item_atom.code_value_id = bridge.item_code_value_id
                      where bridge.open_auction_snapshot_id = ${snapshotId} and ${match})`;
}

/**
 * 새 공고 최근 목록의 거름 술어다(#1243). 품목은 원자로만 거르고, 미표시(원자 없음)는 `include`면 고른 품목과 함께, `only`면 그것만이다. 찾기는
 * 열린 공고 목록과 같은 술어(제목·기관 이름·공고번호에서 글자 찾기)를 그 공고의 최신 관측 행에 건다.
 */
function rowFilterPredicate(filter: IntakeTodayRowFilter | undefined): SQL {
  if (filter === undefined) return sql`true`;
  const snapshotId = sql`day_row.open_auction_snapshot_id`;
  const unknown = sql`not ${anyItem(snapshotId, null)}`;
  const item = filter.itemUnknown === "only"
    ? unknown
    : filter.items === null
      ? sql`true`
      : filter.itemUnknown === "include"
        ? sql`(${anyItem(snapshotId, filter.items)} or ${unknown})`
        : anyItem(snapshotId, filter.items);
  const search = filter.searchText === null
    ? sql`true`
    : sql`exists (select 1 from mart.open_auction_snapshot searched
                   where searched.open_auction_snapshot_id = ${snapshotId} and ${searchPredicate(sql`searched`, filter.searchText)})`;
  return sql`(${item} and ${search})`;
}

function usesItemAtoms(filter: IntakeTodayRowFilter | undefined): boolean {
  return filter !== undefined && (filter.items !== null || filter.itemUnknown !== null);
}

/**
 * 회차 묶음 쪽 하나다. 줄은 받은 시각 늦은 순, 같은 시각이면 공고 id 큰 순이고, 회차는 받은 시각에 대해 단조라 이 순서가 곧 회차 묶음 순
 * (최근 회차 먼저)이다. 기본 읽기는 회차마다 앞 `perRun`줄, `runId`가 있으면 그 회차 줄 전부다. 쪽 키는 같은 거름 안의 줄이어야 하고,
 * 없으면 `cursor_found = false`로 알린다. 한 행에 쪽 줄(JSON)과 쪽 키 확인을 함께 낸다 — 쪽 키 뒤 줄이 없을 때도 키가 있었는지 알아야 한다.
 */
export function intakeTodayPageQuery(scope: IntakeTodayScope, query: IntakeTodayPageQuery): SQL {
  const sido = query.sidoId === null ? sql`true` : sql`day_row.sido_id = ${query.sidoId}::bigint`;
  // 최근 목록(`perRun` null)은 회차로 자르지 않는다 — 받은 시각 늦은 순 그대로다.
  const chosen = query.runId !== null
    ? sql`ranked.run_id = ${query.runId}::text`
    : query.perRun === null ? sql`true` : sql`ranked.rank_in_run <= ${query.perRun}`;
  const atoms = usesItemAtoms(query.filter) ? sql`${itemAtomCte()},` : sql``;
  const after = query.cursor === null
    ? sql`true`
    : sql`(chosen.arrived_at, chosen.auction_attempt_id) < (select cursor_key.arrived_at, cursor_key.auction_attempt_id from cursor_key)`;
  return sql`
    with ${atoms} ${baseCtes(scope)},
    ranked as materialized (
      select day_row.auction_attempt_id, day_row.arrived_at, arrival_run.run_id,
             row_number() over (partition by arrival_run.run_id order by day_row.arrived_at desc, day_row.auction_attempt_id desc) as rank_in_run,
             count(*) over (partition by arrival_run.run_id)::integer as run_row_count,
             day_row.sido_id
        from day_row join arrival_run on arrival_run.arrived_at = day_row.arrived_at
       where ${sido} and ${rowFilterPredicate(query.filter)}
    ),
    chosen as (select * from ranked where ${chosen}),
    cursor_key as (select chosen.arrived_at, chosen.auction_attempt_id from chosen where chosen.auction_attempt_id = ${query.cursor}::bigint),
    page as (
      select chosen.* from chosen
       where ${after}
       order by chosen.arrived_at desc, chosen.auction_attempt_id desc
       limit ${query.limit + 1}
    ),
    page_detail as (${pageDetailSql(scope, sql`page`)})
    select exists (select 1 from cursor_key) as cursor_found,
           (select count(*)::integer from chosen) as total,
           coalesce((
             select json_agg(json_build_object(
                      'run_id', page_detail.run_id,
                      'run_row_count', page_detail.run_row_count,
                      'arrived_at', ${utc(sql`page_detail.arrived_at`)},${rowFactsJsonEntries(sql`page_detail`)}
                    ) order by page_detail.arrived_at desc, page_detail.auction_attempt_id desc)
               from page_detail
           ), '[]'::json) as rows`;
}
