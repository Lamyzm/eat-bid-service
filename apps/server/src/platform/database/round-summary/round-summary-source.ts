/**
 * @module 책임: 회차 요약을 어디까지 활성 build에서 읽고 어느 공고를 core에서 바로 읽을지 정한다(ADR 0139). 회차 요약을 읽는 모든 조회가 이 판정
 * 하나를 받으므로 같은 시각의 숫자가 화면 칸마다 달라지지 않는다.
 *
 * 경계는 날짜가 아니라 활성 build가 core를 읽은 시각이다. 그 뒤에 발행을 끝낸 정기 수집에 든 공고는 모두 core에서 읽고, 나머지는 build에서 읽는다.
 * 한 공고는 둘 중 한쪽에만 든다.
 */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../unit-of-work";
import type { RoundSummarySource } from "./round-summary-basis";

/** 회차 요약 mart의 이름이다. */
export const ROUND_SUMMARY_MART = "org_round_summary";

/**
 * 결과를 싣는 정기 수집의 모드다. `poll-open`은 상태가 바뀐 공고의 명단도 받고, `daily-reconcile`은 낮에 놓친 회차를 줍는다. 재처리(`replay`)와
 * 백필(`backfill`)은 지난 회차 수천 건을 한 번에 다시 발행해 화면 조회가 그 전부를 core에서 읽게 되므로 넣지 않는다 — 다음 build가 반영한다.
 */
export const RESULT_COLLECTION_MODES = ["poll-results", "poll-open", "daily-reconcile"] as const;

/**
 * 발행 시각은 마지막 묶음을 커밋한 시각이고 발행 상태는 그보다 조금 늦게 바뀐다. build가 읽기 시작한 시각과 바로 견주면 그 사이에 걸친 발행이
 * 빠질 수 있어 이만큼 앞의 발행부터 본다. 이미 build에 든 공고를 core에서 읽어도 같은 규칙으로 계산해 같은 값이 나온다.
 */
const READ_MARGIN = Temporal.Duration.from({ minutes: 10 });
/** 회차가 끝나고 발행을 마치기까지의 상한이다. 색인 `ingest_run_mode_status_ended_idx`로 볼 범위를 좁히는 데만 쓴다. */
const PUBLISH_LIMIT = Temporal.Duration.from({ hours: 24 });

interface RoundSummaryDatabase {
  execute(query: SQL): PromiseLike<unknown>;
}

type SourceRow = Readonly<{
  build_id: string;
  translate_region_to: string | null;
  publication_count: number | string;
  published_through: string | null;
  attempt_ids: string | null;
  result_published_at: string | null;
}>;

const modes = sql.join(RESULT_COLLECTION_MODES.map((mode) => sql`${mode}`), sql`, `);

/**
 * 발행 하나에서 구성원, 구성원 하나에서 개정본으로 색인을 따라간다. `offset 0`은 planner가 이 순서를 바꾸지 못하게 한다. 발행 수를 크게 잡으면
 * 개정본 표 전체(운영 수백만 행)를 읽는 hash join을 고른다.
 *
 * 시각을 밀리초에서 자르는 까닭은 API와 `확인함` 기준 시각이 밀리초라서다. 마이크로초를 남기면 확인한 결과가 기준보다 늦은 것으로 다시 걸린다.
 * mart 빌더의 `result_visible_at`도 같은 식으로 자른다.
 */
export function roundSummarySourceQuery(): SQL {
  return sql`
    with active as (
      select build.build_id, build.region_scheme, coalesce(build.fill_started_at, build.started_at) as read_at
        from mart.build build
       where build.mart_name = ${ROUND_SUMMARY_MART} and build.status = 'active'
    ),
    published as materialized (
      select publication.publication_id, date_trunc('milliseconds', finished.finished_at) as published_at
        from active
        join ingest.run run on run.mode in (${modes}) and run.status = 'published'
         and run.ended_at >= active.read_at - ${PUBLISH_LIMIT.toString()}::interval
        join ingest.publication publication on publication.run_id = run.run_id and publication.status = 'published'
        cross join lateral (
          select greatest(publication.activated_at, publication.projection_progressed_at) as finished_at
        ) finished
       where finished.finished_at >= active.read_at - ${READ_MARGIN.toString()}::interval
    ),
    round as materialized (
      select revision.auction_attempt_id,
             min(published.published_at) filter (where revision.roster_submission_count > 0) as result_published_at
        from published
        cross join lateral (
          select member.normalized_record_id from ingest.publication_record member
           where member.publication_id = published.publication_id
          offset 0
        ) member
        cross join lateral (
          select observed.auction_attempt_id, observed.roster_submission_count from core.auction_revision observed
           where observed.normalized_record_id = member.normalized_record_id
          offset 0
        ) revision
       group by revision.auction_attempt_id
    )
    select active.build_id::text as build_id,
           case when exists (
             select 1 from core.code_release release join core.code_scheme scheme on scheme.code_scheme_id = release.code_scheme_id
              where scheme.namespace = active.region_scheme
           ) then active.region_scheme end as translate_region_to,
           (select count(*)::int from published) as publication_count,
           (select to_char(max(published.published_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from published) as published_through,
           (select array_agg(round.auction_attempt_id order by round.auction_attempt_id)::text from round) as attempt_ids,
           (select array_agg(round.result_published_at order by round.auction_attempt_id)::text from round) as result_published_at
      from active`;
}

/** 활성 build가 없으면 null이다. 그때 회차 요약을 읽는 화면은 빈 결과를 낸다(ADR 0011). */
export async function readRoundSummarySource(database: RoundSummaryDatabase): Promise<RoundSummarySource | null> {
  const result = await database.execute(roundSummarySourceQuery());
  const row = Array.isArray(result) ? (result as readonly SourceRow[])[0] : undefined;
  if (row === undefined) return null;
  return {
    buildId: BigInt(row.build_id),
    translateRegionTo: row.translate_region_to,
    collected: row.published_through === null
      ? null
      : {
        publicationCount: Number(row.publication_count),
        publishedThrough: Temporal.Instant.from(row.published_through),
        auctionAttemptIds: row.attempt_ids ?? "{}",
        resultPublishedAt: row.result_published_at ?? "{}",
      },
  };
}

const sourceBySnapshot = new WeakMap<TransactionHandle, Promise<RoundSummarySource | null>>();

/**
 * 읽기 스냅샷 하나에서는 한 번만 읽는다. 스냅샷 안에서는 답이 바뀌지 않고, 장부 한 요청은 회차 요약을 네댓 번 읽는다. 스냅샷 없이 읽는 자리는
 * `readRoundSummarySource`를 직접 부른다.
 */
export function roundSummarySourceOf(snapshot: TransactionHandle): Promise<RoundSummarySource | null> {
  const known = sourceBySnapshot.get(snapshot);
  if (known !== undefined) return known;
  const read = readRoundSummarySource(transactionDatabase(snapshot) as RoundSummaryDatabase);
  sourceBySnapshot.set(snapshot, read);
  return read;
}
