/** @module 책임: 수집 표지가 `ingest.collection_source`·`ingest.run`·`mart.build`를 읽는 SQL과 갈래 ↔ 수집 모드 대응을 소유한다(ADR 0121 결정 4·5). */

/*
 * 회차는 workflow 하나 = 회차 하나다. 한 예약 실행이 run 둘을 남기는 일이 있어(#391) `workflow_name`으로 묶는다. 이름 없는 끝 기록 없는
 * run은 `workflow_name`이 생기기 전의 잔여(운영 수백 행)나 손으로 띄운 replay라 도는 회차로 보지 않는다(운영자 관제와 같은 구분).
 *
 * 인덱스. 마지막 발행·실패 run은 `ingest_run_mode_status_ended_idx (mode, status, ended_at desc nulls last)`를 모드·상태마다 한 번씩 짚는다.
 * 정렬을 `desc nulls last`로 인덱스와 같게 적어야 한 줄 읽고 멈춘다(그냥 `desc`는 nulls first라 모드의 발행 run 전체를 읽고 정렬한다).
 * 모드 사실은 `materialized`로 한 번만 계산한다 — 개찰 결과 갈래가 poll-open을 새 공고와 함께 쓰므로 인라인하면 같은 모드를 두 번 읽는다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { resultsThrough, ROUND_SUMMARY_MART } from "../../../../platform/database/round-summary/round-summary-source";
import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import type { IntakeLane } from "../../application/intake-status-reader";

function instant(value: Temporal.Instant): SQL {
  return sql`${value.toString()}::timestamptz`;
}

function utc(column: SQL): SQL {
  return sql`to_char(${column} at time zone 'UTC', ${UTC_INSTANT_FORMAT})`;
}

/**
 * 갈래 ↔ 수집 모드 대응표다. **임시 자리다**: 설계(02 §2.3)는 이 대응을 `ingest.collection_source`가 소유하라고 했지만 그 표에 갈래 열이
 * 없고, 열을 더하는 일은 마이그레이션 lane이라 L1에서 하지 않았다. 열이 생기면(#949) 이 상수를 지우고 그 열을 읽는다 — 그 전까지 갈래와
 * 모드의 대응은 여기 하나다. 결과를 core에서 함께 읽을 모드는 갈래가 아니라 발행 방식으로 정하므로 `RESULT_COLLECTION_MODES`가 따로 갖는다.
 *
 * 새 공고는 `poll-open`, 개찰 결과는 `poll-results`와 `poll-open`이다 — 둘 다 매일 24시간 돌고(infra/base/workflows) `poll-open`도 상태가 바뀐
 * 공고의 명단을 받으므로 어느 쪽이 끝나도 결과 갈래는 새롭다. 표에 없는 모드는 어느 갈래에도 들지 않는다: `replay`·`backfill`은 재처리라 돌 때 `수집 중`으로 보이면 안 되고,
 * `daily-reconcile`은 한 회차가 수 시간이라(2026-09 최대 406분) 넣으면 매일 아침 `수집 늦음`이 되며, `watch`는 화면 줄을 만들지 않는다.
 */
export const INTAKE_LANE_MODES = [
  { lane: "notices", source: "eat", mode: "poll-open" },
  { lane: "results", source: "eat", mode: "poll-results" },
  { lane: "results", source: "eat", mode: "poll-open" },
] as const satisfies readonly { readonly lane: IntakeLane; readonly source: string; readonly mode: string }[];

/** 아침 정리 회차의 모드다. 갈래 판정에는 들지 않지만 화면 줄을 싣는 실제 회차라 오늘 수집 회차 띠와 `○○까지 반영`에는 든다. */
export const RECONCILE_MODE = "daily-reconcile";

/** 새 공고 줄을 싣는 회차의 모드다. 재처리(`replay`·`backfill`)는 수집 회차가 아니라 넣지 않는다 — 재처리로 build가 서도 `○○까지 반영`은 그대로다. */
const NOTICE_THROUGH_MODES: readonly string[] = [
  ...INTAKE_LANE_MODES.filter((entry) => entry.lane === "notices").map((entry) => entry.mode),
  RECONCILE_MODE,
];

const laneModeValues = sql.join(
  INTAKE_LANE_MODES.map((entry) => sql`(${entry.lane}::text, ${entry.source}::text, ${entry.mode}::text)`),
  sql`, `,
);

/**
 * 같은 모드에서 가장 늦게 끝난 발행·실패 run보다 늦게 시작한, 이름 있는 끝 기록 없는 회차만 도는 회차다. 그보다 먼저 시작한 끝 기록
 * 없는 회차는 뒤 회차가 이미 끝났으니 죽은 잔여다(concurrencyPolicy Forbid라 한 모드의 예약 회차는 겹치지 않는다). 같은 workflow에 끝난
 * run이 있으면(#391의 짝 행) 그 회차는 끝난 것이다.
 */
export function intakeStatusQuery(asOf: Temporal.Instant): SQL {
  const now = instant(asOf);
  return sql`
    with lane_mode(lane, source, mode) as (values ${laneModeValues}),
    -- 화면이 담은 마지막 회차를 갈래마다 찾는다. 활성 build가 없으면 줄이 없으므로 null이다.
    --
    -- 새 공고는 활성 build만 읽으므로 build를 계산하기 시작한 시각 앞에 끝난 회차까지다. build의 as_of는 촉발 회차의 계획 시각이라 그 회차 자신을
    -- 빼고, 활성화 시각은 계산 중에 끝난(build에 없는) 회차까지 넣는다. 그래서 계산을 시작한 시각을 쓴다. 다른 갈래의 회차나 재처리로 build가
    -- 서도 이 갈래 회차가 멈췄으면 이 시각도 멈춘다(#1243). 결과는 build 뒤의 수집도 바로 읽으므로 발행을 끝낸 마지막 회차다(ADR 0139).
    visible_through as (
      select (
               select max(picked.ended_at)
                 from mart.build b
                 cross join unnest(array[${sql.join(NOTICE_THROUGH_MODES.map((mode) => sql`${mode}`), sql`, `)}]::text[]) through_mode(mode)
                 cross join lateral (
                   select r.ended_at from ingest.run r
                    where r.mode = through_mode.mode and r.status = 'published' and r.ended_at <= least(b.started_at, ${now})
                    order by r.ended_at desc nulls last limit 1
                 ) picked
                where b.mart_name = 'open_auction_snapshot' and b.status = 'active'
             ) as notices,
             (select ${resultsThrough()} from mart.build b where b.mart_name = ${ROUND_SUMMARY_MART} and b.status = 'active') as results
    ),
    src as (
      select lm.lane, s.mode
        from lane_mode lm
        join ingest.collection_source s on s.source = lm.source and s.mode = lm.mode
    ),
    mode_fact as materialized (
      select m.mode,
             last_published.ended_at as last_published_at,
             running.started_at as running_since
        from (select distinct mode from src) m
        left join lateral (
          select r.started_at, r.ended_at from ingest.run r
           where r.mode = m.mode and r.status = 'published' and r.ended_at <= ${now}
           order by r.ended_at desc nulls last limit 1
        ) last_published on true
        left join lateral (
          select r.started_at from ingest.run r
           where r.mode = m.mode and r.status = 'failed' and r.ended_at <= ${now}
           order by r.ended_at desc nulls last limit 1
        ) last_failed on true
        left join lateral (
          select min(tick.started_at) as started_at
            from (
              select min(r.started_at) as started_at
                from ingest.run r
               where r.mode = m.mode
                 and r.status in ('planned', 'running', 'validated')
                 and r.workflow_name is not null
                 and r.started_at <= ${now}
                 and r.started_at > coalesce(greatest(last_published.started_at, last_failed.started_at), '-infinity'::timestamptz)
                 and not exists (
                   select 1 from ingest.run t
                    where t.mode = r.mode and t.status in ('published', 'failed')
                      and t.ended_at >= r.started_at and t.ended_at <= ${now}
                      and t.workflow_name = r.workflow_name
                 )
               group by r.workflow_name
            ) tick
        ) running on true
    )
    select l.lane,
           coalesce(
             json_agg(src.mode order by src.mode) filter (where src.mode is not null),
             '[]'::json
           ) as modes,
           ${utc(sql`max(f.last_published_at)`)} as last_published_at,
           ${utc(sql`min(f.running_since)`)} as running_since,
           (select b.build_id::text from mart.build b where b.mart_name = 'open_auction_snapshot' and b.status = 'active')
             as open_auction_build_id,
           (select b.build_id::text from mart.build b where b.mart_name = ${ROUND_SUMMARY_MART} and b.status = 'active')
             as round_summary_build_id,
           (select ${utc(sql`visible_through.notices`)} from visible_through) as notices_through,
           (select ${utc(sql`visible_through.results`)} from visible_through) as results_through
      from (values ('notices'), ('results')) l(lane)
      left join src on src.lane = l.lane
      left join mode_fact f on f.mode = src.mode
     group by l.lane
     order by l.lane`;
}
