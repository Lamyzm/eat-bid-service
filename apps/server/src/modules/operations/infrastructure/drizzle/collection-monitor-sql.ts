/** @module 책임: 운영자 수집 관제가 `ingest.collection_source`·`ingest.run`·`monitoring.violation`·`monitoring.round`를 읽는 SQL을 소유한다(ADR 0092, #574). */

/*
 * 세 정의는 감시 평가기(`apps/dataplane/src/eatbid/monitoring/expectations.py`의 `productive-freshness`·`zero-yield-run`)와 같다.
 * 하나라도 다르게 적으면 화면과 경보가 서로 다른 말을 하므로, 바꿀 때는 그쪽 SQL과 함께 바꾼다. 다른 곳은 하나다. 평가기는 `min_items = 0`인 모드에서
 * 상세가 0건이어도 목록 원본이 앞 회차와 달라졌으면 생산적으로 친다(ADR 0136). API 역할은 목록 원본(`ingest.raw_observation`)을 읽을 권한이 없어, 여기서는
 * 상세를 낸 run만 세고 경보가 열렸는지는 위반 원장이 말한다.
 * - 생산적 run: `status = 'published' and expected_count > 0`. 마지막 생산적 시각은 그 run들의 `max(started_at)`이다(기간 제한 없음).
 * - 빈 발행 run: 마지막 생산적 시각 뒤에 시작한 `status = 'published'` run 수.
 * - 판정 창: 서울 시각으로 평일만(`judge_weekdays_only`)·시각 범위(`judge_start_hour`~`judge_end_hour`, 양끝 포함).
 *
 * 회차 묶음은 화면 몫이다. 한 예약 실행이 run 둘을 남기는 일이 있어(#391) `workflow_name`으로 묶고, 이름 없는 run은 run 하나가 회차다.
 * 묶음은 모드의 run 전체에서 만든다(2026-12-10 운영 약 1만 행. 매일 24시간 수집하면 회차마다 두 행, 하루 약 860행씩
 * 는다, ADR 0133). 기간으로 자르면 드물게 도는 모드의 중앙값
 * 표본과 오래 멈춘 끝 기록 없는 run이 창 밖으로 사라진다. 상세 이력만 최근 창으로 자른다.
 *
 * 끝 기록 없는 회차는 이름 있는 것(예약 실행)과 이름 없는 run을 따로 센다. 운영에는 `workflow_name`이 생기기 전 회차가 남긴
 * 이름 없는 `validated` 짝 행이 수백 개 영구히 남아 있어, 한 수로 세면 진짜 멈춘 회차가 그 속에 묻힌다. 손으로 띄운 replay도 이름이 없다.
 *
 * 위반은 모드에 붙이지 않는다. 원장에 모드 열이 없고, key 문자열을 다시 조립해 맞추면 문자열이 정체성이 된다(AGENTS 2).
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";

export const TICK_WINDOW_DAYS = 30;
/** 상세 이력 창이 이만큼의 발행 회차를 못 담으면 그 회차까지 넓힌다. 중앙값 표본(직전 14)과 마지막 발행 하나를 합친 수다. */
export const TICK_WINDOW_MIN_PUBLISHED = 15;
export const RECENT_FAILURE_DAYS = 7;
export const MEDIAN_SAMPLE_TICKS = 14;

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
           case when s.productive_stale_after_minutes is null then null
                else ((not s.judge_weekdays_only or extract(isodow from ${seoul}) <= 5)
                      and (s.judge_start_hour is null
                           or extract(hour from ${seoul}) between s.judge_start_hour and s.judge_end_hour)) end
             as in_judge_window
      from ingest.collection_source s
     where ${only === null ? sql`true` : sql`s.collection_source_id = ${only.toString()}::bigint`}
  )`;
}

/**
 * 모드의 run을 회차로 묶는다. 발행이 하나라도 있으면 발행, 없고 실패가 있으면 실패, 둘 다 없으면 끝 기록 없음이다.
 * 관측 시각 뒤에 시작한 run은 넣지 않는다 — 같은 관측 시각으로 두 번 읽으면 같은 답이 나와야 한다.
 */
function tickCte(observedAt: Temporal.Instant): SQL {
  return sql`tick as (
    select r.mode,
           max(r.workflow_name) as workflow_name,
           array_agg(r.run_id::text order by r.started_at, r.run_id) as run_ids,
           min(r.started_at) as started_at,
           case when bool_or(r.status = 'published') then 'published'
                when bool_or(r.status = 'failed') then 'failed'
                else 'unfinished' end as outcome,
           -- 한 회차의 run 둘은 시작 시각이 같다(#391: 같은 Argo 생성 시각을 넘긴다). 그래서 시각이나 run_id 순으로 고르면
           -- 수집 중인 회차가 uuid 크기에 따라 발행 대기로 보인다(#388과 같은 꼴). 상태 우선순위로 고른다.
           case when bool_or(r.status = 'running') then 'running'
                when bool_or(r.status = 'planned') then 'planned'
                else min(r.status) end as latest_status,
           max(r.ended_at) filter (where r.status = 'published') as published_ended_at,
           max(r.ended_at) filter (where r.status = 'failed') as failed_ended_at,
           coalesce(sum(r.published_count) filter (where r.status = 'published'), 0)::bigint as published_count,
           coalesce(sum(r.excluded_count) filter (where r.status = 'published'), 0)::bigint as excluded_count,
           coalesce(sum(r.expected_count) filter (where r.status = 'published'), 0)::bigint as expected_count,
           coalesce(bool_or(r.status = 'published' and r.expected_count > 0), false) as productive,
           (array_agg(r.failure_category order by r.started_at desc, r.run_id desc) filter (where r.status = 'failed'))[1]
             as failure_category
      from ingest.run r
     where r.mode in (select mode from src)
       and r.started_at <= ${instant(observedAt)}
     group by r.mode, coalesce(r.workflow_name, r.run_id::text)
  )`;
}

/** 회차 한 줄을 JSON으로 싣는다. 끝 시각은 결과에 맞는 run의 것이다. */
const tickJson = sql`json_build_object(
  'outcome', t.outcome,
  'workflow_name', t.workflow_name,
  'run_ids', t.run_ids,
  'started_at', ${utc(sql`t.started_at`)},
  'ended_at', ${utc(sql`case t.outcome when 'published' then t.published_ended_at when 'failed' then t.failed_ended_at end`)},
  'published_count', t.published_count::text,
  'excluded_count', t.excluded_count::text,
  'expected_count', t.expected_count::text,
  'productive', t.productive,
  'failure_category', t.failure_category,
  'latest_status', t.latest_status
)`;

function summarySelect(observedAt: Temporal.Instant): SQL {
  return sql`
    select src.collection_source_id::text as collection_source_id, src.source, src.mode,
           src.expected_interval_minutes, src.min_items, src.productive_stale_after_minutes,
           src.productive_stale_min_runs, src.judge_weekdays_only, src.judge_start_hour, src.judge_end_hour,
           src.rule_version, src.evidence, src.in_judge_window,
           (select ${tickJson} from tick t where t.mode = src.mode
             order by t.started_at desc, t.workflow_name desc nulls last limit 1) as last_tick,
           last_published.tick as last_published_tick,
           ${utc(sql`productive.last_productive_at`)} as last_productive_at,
           (select count(*)::int from ingest.run r
             where r.mode = src.mode and r.status = 'published'
               and r.started_at > coalesce(productive.last_productive_at, '-infinity'::timestamptz)
               and r.started_at <= ${instant(observedAt)})
             as empty_published_runs_since_productive,
           previous.median as previous_published_median,
           previous.sample_size as previous_published_sample_size,
           (select ${tickJson} from tick t where t.mode = src.mode and t.outcome = 'failed'
             order by t.started_at desc, t.workflow_name desc nulls last limit 1) as last_failed_tick,
           (select count(*)::int from tick t where t.mode = src.mode and t.outcome = 'failed'
               and t.started_at > ${instant(observedAt)} - make_interval(days => ${RECENT_FAILURE_DAYS}))
             as failed_ticks_7d,
           (select count(*)::int from tick t
             where t.mode = src.mode and t.outcome = 'unfinished' and t.workflow_name is not null)
             as unfinished_tick_count,
           (select ${tickJson} from tick t
             where t.mode = src.mode and t.outcome = 'unfinished' and t.workflow_name is not null
             order by t.started_at, t.workflow_name limit 1) as oldest_unfinished_tick,
           (select count(*)::int from tick t
             where t.mode = src.mode and t.outcome = 'unfinished' and t.workflow_name is null)
             as unnamed_unfinished_run_count
      from src
      cross join lateral (
        select max(r.started_at) as last_productive_at
          from ingest.run r
         where r.mode = src.mode and r.status = 'published' and r.expected_count > 0
           and r.started_at <= ${instant(observedAt)}
      ) productive
      left join lateral (
        select t.started_at, ${tickJson} as tick
          from tick t where t.mode = src.mode and t.outcome = 'published'
         order by t.started_at desc, t.workflow_name desc nulls last limit 1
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

/**
 * 모드 하나의 최근 회차. 시작이 늦은 것부터. 창은 최근 `TICK_WINDOW_DAYS`일과 직전 발행 `TICK_WINDOW_MIN_PUBLISHED`회 중 긴 쪽이다.
 * 창 밖의 끝 기록 없는 회차는 요약의 수와 가장 오래된 것으로만 보인다 — 운영에는 이름 없이 남은 옛 run이 수백 개라 이력에 다 실으면
 * 최근 회차가 밀려난다.
 */
export function collectionTicksQuery(collectionSourceId: bigint, observedAt: Temporal.Instant, limit: number): SQL {
  return sql`with ${sourceCte(observedAt, collectionSourceId)}, ${tickCte(observedAt)},
    bound as (
      select least(
               ${instant(observedAt)} - make_interval(days => ${TICK_WINDOW_DAYS}),
               coalesce((select t.started_at from tick t where t.outcome = 'published'
                          order by t.started_at desc offset ${TICK_WINDOW_MIN_PUBLISHED - 1} limit 1),
                        '-infinity'::timestamptz)
             ) as since
    )
    select ${tickJson} as tick from tick t, bound
     where t.started_at >= bound.since
     order by t.started_at desc, t.workflow_name desc limit ${limit}`;
}

/**
 * 원장 전체의 열린 위반이다. 환경으로 거르지 않는다 — 한 DB에는 그 클러스터의 감시 회차 하나만 쓴다(운영 `prod`, 개발 DB는 따로).
 * critical 먼저, 그 안에서 처음 본 시각이 늦은 것부터 상한까지 싣고 전체 수를 함께 센다.
 */
export function openViolationsQuery(limit: number): SQL {
  return sql`select v.violation_id::text as violation_id, v.violation_key, v.expectation_key, v.severity, v.title, v.detail,
                    v.runbook, ${utc(sql`v.first_seen_at`)} as first_seen_at, ${utc(sql`v.last_seen_at`)} as last_seen_at,
                    v.observation, ${utc(sql`v.last_notified_at`)} as last_notified_at,
                    count(*) over ()::int as open_total
      from monitoring.violation v
     where v.resolved_at is null
     order by (v.severity = 'critical') desc, v.first_seen_at desc, v.violation_id desc
     limit ${limit}`;
}

/** 감시 평가기가 마지막으로 돈 시각. 위반과 같은 이유로 환경을 거르지 않는다. */
export const lastEvaluationQuery = sql`select ${utc(sql`max(r.observed_at)`)} as last_evaluation_at from monitoring.round r`;
