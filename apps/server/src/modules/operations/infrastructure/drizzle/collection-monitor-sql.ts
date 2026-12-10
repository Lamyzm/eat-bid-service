/** @module 책임: 운영자 수집 관제가 `ingest.collection_source`·`ingest.run`·`monitoring.violation`을 읽는 SQL을 소유한다(ADR 0092, #574). */

/*
 * 세 정의는 감시 평가기(`apps/dataplane/src/eatbid/monitoring/expectations.py`의 `productive-freshness`·`zero-yield-run`)와 같다.
 * 하나라도 다르게 적으면 화면과 경보가 서로 다른 말을 하므로, 바꿀 때는 그쪽 SQL과 함께 바꾼다.
 * - 생산적 run: `status = 'published' and expected_count > 0`. 마지막 생산적 시각은 그 run들의 `max(started_at)`이다(기간 제한 없음).
 * - 빈 발행 run: 마지막 생산적 시각 뒤에 시작한 `status = 'published'` run 수.
 * - 판정 창: 서울 시각으로 평일만(`judge_weekdays_only`)·시각 범위(`judge_start_hour`~`judge_end_hour`, 양끝 포함).
 *
 * 회차 묶음은 화면 몫이다. 한 예약 실행이 run 둘을 남기는 일이 있어(#391) `workflow_name`으로 묶고, 이름 없는 run은 run 하나가 회차다.
 * 회차는 최근 `TICK_WINDOW_DAYS`일 안의 run에서만 만든다 — 2.5초마다 다시 읽는 화면이 원장 전체를 묶지 않게 하려는 상한이다.
 *
 * 위반을 모드에 붙이는 규칙은 평가기의 행 key 규칙(`기대 key:모드`)이다. 모드를 key 열로 쓰는 기대만 이 꼴이 되므로 기대 이름 목록을
 * 여기 다시 적지 않는다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";

export const TICK_WINDOW_DAYS = 30;
export const RECENT_FAILURE_DAYS = 7;
export const MEDIAN_SAMPLE_TICKS = 14;
export const RESOLVED_VIOLATION_DAYS = 30;

function instant(value: Temporal.Instant): SQL {
  return sql`${value.toString()}::timestamptz`;
}

function utc(column: SQL): SQL {
  return sql`to_char(${column} at time zone 'UTC', ${UTC_INSTANT_FORMAT})`;
}

/** 기준 행과 판정 창 여부. `only`가 있으면 그 행 하나만이다. bigint로 견주는 이유: smallint 밖의 경로 번호가 형 변환 오류(503)가 아니라 없음(404)이 되게. */
function sourceCte(observedAt: Temporal.Instant, only: bigint | null): SQL {
  const seoul = sql`(${instant(observedAt)} at time zone 'Asia/Seoul')`;
  return sql`src as (
    select s.collection_source_id, s.source, s.mode, s.expected_interval_minutes, s.min_items,
           s.productive_stale_after_minutes, s.productive_stale_min_runs,
           s.judge_weekdays_only, s.judge_start_hour, s.judge_end_hour, s.rule_version, s.evidence,
           ((not s.judge_weekdays_only or extract(isodow from ${seoul}) <= 5)
            and (s.judge_start_hour is null
                 or extract(hour from ${seoul}) between s.judge_start_hour and s.judge_end_hour)) as in_judge_window
      from ingest.collection_source s
     where ${only === null ? sql`true` : sql`s.collection_source_id = ${only.toString()}::bigint`}
  )`;
}

/** 최근 창의 run을 회차로 묶는다. 발행이 하나라도 있으면 발행, 없고 실패가 있으면 실패, 둘 다 없으면 끝 기록 없음이다. */
function tickCte(observedAt: Temporal.Instant): SQL {
  return sql`tick as (
    select r.mode,
           max(r.workflow_name) as workflow_name,
           min(r.started_at) as started_at,
           case when bool_or(r.status = 'published') then 'published'
                when bool_or(r.status = 'failed') then 'failed'
                else 'unfinished' end as outcome,
           max(r.ended_at) filter (where r.status = 'published') as published_ended_at,
           max(r.ended_at) filter (where r.status = 'failed') as failed_ended_at,
           coalesce(sum(r.published_count) filter (where r.status = 'published'), 0)::bigint as published_count,
           coalesce(sum(r.excluded_count) filter (where r.status = 'published'), 0)::bigint as excluded_count,
           coalesce(bool_or(r.status = 'published' and r.expected_count > 0), false) as productive,
           (array_agg(r.failure_category order by r.started_at desc) filter (where r.status = 'failed'))[1]
             as failure_category
      from ingest.run r
     where r.mode in (select mode from src)
       and r.started_at > ${instant(observedAt)} - make_interval(days => ${TICK_WINDOW_DAYS})
       and r.started_at <= ${instant(observedAt)}
     group by r.mode, coalesce(r.workflow_name, r.run_id::text)
  )`;
}

/** 회차 한 줄을 JSON으로 싣는다. 끝 시각은 결과에 맞는 run의 것이다. */
const tickJson = sql`json_build_object(
  'outcome', t.outcome,
  'workflow_name', t.workflow_name,
  'started_at', ${utc(sql`t.started_at`)},
  'ended_at', ${utc(sql`case t.outcome when 'published' then t.published_ended_at when 'failed' then t.failed_ended_at end`)},
  'published_count', t.published_count::text,
  'excluded_count', t.excluded_count::text,
  'productive', t.productive,
  'failure_category', t.failure_category
)`;

function summarySelect(observedAt: Temporal.Instant): SQL {
  return sql`
    select src.collection_source_id::text as collection_source_id, src.source, src.mode,
           src.expected_interval_minutes, src.min_items, src.productive_stale_after_minutes,
           src.productive_stale_min_runs, src.judge_weekdays_only, src.judge_start_hour, src.judge_end_hour,
           src.rule_version, src.evidence, src.in_judge_window,
           (select ${tickJson} from tick t where t.mode = src.mode order by t.started_at desc limit 1) as last_tick,
           last_published.tick as last_published_tick,
           ${utc(sql`productive.last_productive_at`)} as last_productive_at,
           (select count(*)::int from ingest.run r
             where r.mode = src.mode and r.status = 'published'
               and r.started_at > coalesce(productive.last_productive_at, '-infinity'::timestamptz))
             as empty_published_runs_since_productive,
           previous.median as previous_published_median,
           previous.sample_size as previous_published_sample_size,
           (select ${tickJson} from tick t where t.mode = src.mode and t.outcome = 'failed'
             order by t.started_at desc limit 1) as last_failed_tick,
           (select count(*)::int from tick t where t.mode = src.mode and t.outcome = 'failed'
               and t.started_at > ${instant(observedAt)} - make_interval(days => ${RECENT_FAILURE_DAYS}))
             as failed_ticks_7d,
           (select count(*)::int from monitoring.violation v
             where v.resolved_at is null and v.violation_key = v.expectation_key || ':' || src.mode)
             as open_violation_count
      from src
      cross join lateral (
        select max(r.started_at) as last_productive_at
          from ingest.run r
         where r.mode = src.mode and r.status = 'published' and r.expected_count > 0
      ) productive
      left join lateral (
        select t.started_at, ${tickJson} as tick
          from tick t where t.mode = src.mode and t.outcome = 'published'
         order by t.started_at desc limit 1
      ) last_published on true
      cross join lateral (
        select (percentile_cont(0.5) within group (order by p.published_count))::numeric(20, 1)::text as median,
               count(*)::int as sample_size
          from (
            select t.published_count from tick t
             where t.mode = src.mode and t.outcome = 'published' and t.started_at < last_published.started_at
             order by t.started_at desc limit ${MEDIAN_SAMPLE_TICKS}
          ) p
      ) previous`;
}

export function collectionSummaryQuery(observedAt: Temporal.Instant, only: bigint | null): SQL {
  return sql`with ${sourceCte(observedAt, only)}, ${tickCte(observedAt)}
    ${summarySelect(observedAt)}
    order by src.source, src.mode`;
}

/** 모드 하나의 최근 회차. 시작이 늦은 것부터. */
export function collectionTicksQuery(collectionSourceId: bigint, observedAt: Temporal.Instant, limit: number): SQL {
  return sql`with ${sourceCte(observedAt, collectionSourceId)}, ${tickCte(observedAt)}
    select ${tickJson} as tick from tick t order by t.started_at desc limit ${limit}`;
}

const violationColumns = sql`
  v.violation_id::text as violation_id, v.violation_key, v.expectation_key, v.severity, v.title, v.detail, v.runbook,
  ${utc(sql`v.first_seen_at`)} as first_seen_at, ${utc(sql`v.last_seen_at`)} as last_seen_at, v.observation,
  ${utc(sql`v.resolved_at`)} as resolved_at, ${utc(sql`v.last_notified_at`)} as last_notified_at`;

/**
 * 원장 전체의 열린 위반이다. 환경으로 거르지 않는다 — 한 DB에는 그 클러스터의 감시 회차 하나만 쓴다(운영 `prod`, 개발 DB는 따로).
 * 첫 관측이 이른 것부터.
 */
export function openViolationsQuery(limit: number): SQL {
  return sql`select ${violationColumns}
      from monitoring.violation v
     where v.resolved_at is null
     order by v.first_seen_at, v.violation_id
     limit ${limit}`;
}

/** 모드 하나에 붙은 위반 중 열린 것과 최근에 닫힌 것. 첫 관측이 늦은 것부터. */
export function modeViolationsQuery(mode: string, observedAt: Temporal.Instant, limit: number): SQL {
  return sql`select ${violationColumns}
      from monitoring.violation v
     where v.violation_key = v.expectation_key || ':' || ${mode}
       and (v.resolved_at is null
            or v.resolved_at > ${instant(observedAt)} - make_interval(days => ${RESOLVED_VIOLATION_DAYS}))
     order by v.first_seen_at desc, v.violation_id desc
     limit ${limit}`;
}
