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
 * 백필(`backfill`)은 지난 회차 수천 건을 한 번에 다시 발행해 화면 조회가 그 전부를 core에서 읽게 되므로 넣지 않는다 — 다음 build가 반영한다. 화면의 갈래와 모드의
 * 대응은 `intake-status-sql.ts`의 `INTAKE_LANE_MODES`가 따로 갖는다.
 */
export const RESULT_COLLECTION_MODES = ["poll-results", "poll-open", "daily-reconcile"] as const;

/**
 * 발행 시각은 마지막 묶음을 커밋한 시각이고 발행 상태는 그보다 조금 늦게 바뀐다. build가 읽기 시작한 시각과 바로 견주면 그 사이에 걸친 발행이
 * 빠질 수 있어 이만큼 앞의 발행부터 본다. 이미 build에 든 공고를 core에서 읽어도 같은 규칙으로 계산해 같은 값이 나온다.
 */
const READ_MARGIN = Temporal.Duration.from({ minutes: 10 });
/** 발행을 시작한 때(`run.ended_at`)부터 마치기까지의 상한이다. 색인 `ingest_run_mode_status_ended_idx`로 볼 범위를 좁히는 데만 쓴다. */
const PUBLISH_LIMIT = Temporal.Duration.from({ hours: 24 });
/** 마지막 발행을 찾을 때 모드마다 거슬러 볼 회차 수다. 같은 모드를 손으로 한 번 더 띄우면 먼저 시작한 발행이 나중에 끝날 수 있어 하나만 보지 않는다. */
const LATEST_RUNS_PER_MODE = sql.raw("3");

interface RoundSummaryDatabase {
  execute(query: SQL): PromiseLike<unknown>;
}

type ActiveBuildRow = Readonly<{
  build_id: string;
  read_at: string;
  region_scheme_id: string | null;
  region_from: string | null;
  region_to: string | null;
}>;

type CollectedRow = Readonly<{
  publications_after_build: number | string;
  results_through: string | null;
  attempt_ids: string | null;
  result_published_at: string | null;
}>;

const modes = sql.join(RESULT_COLLECTION_MODES.map((mode) => sql`${mode}`), sql`, `);

/**
 * 발행이 끝난 시각이다. `ingest.run.ended_at`과 `activated_at`은 반영을 시작할 때 정한 시각이라, 묶음을 마지막으로 커밋한 `projection_progressed_at`과
 * 견줘 늦은 쪽을 쓴다. 모드가 다른 발행은 겹쳐 돌 수 있어 시작한 순서와 끝난 순서가 다르다.
 *
 * 밀리초에서 자르는 까닭은 API와 `확인함` 기준 시각이 밀리초라서다. 마이크로초를 남기면 확인한 결과가 기준보다 늦은 것으로 다시 걸린다. mart 빌더의
 * `result_visible_at`도 같은 식으로 자른다.
 */
export function publicationFinishedAt(publication: SQL): SQL {
  return sql`date_trunc('milliseconds', greatest(${publication}.activated_at, ${publication}.projection_progressed_at))`;
}

/**
 * 정기 수집 가운데 마지막 발행이 끝난 시각을 내는 부분질의다. 응답이 싣는 `resultsThrough`와 수집 표지의 `resultsThrough`가 이 식 하나를 쓴다 — 화면이 둘을
 * 견줘 다시 읽을지 정하므로 식이 둘이면 같은 순간에도 어긋난다.
 */
export function resultsThrough(): SQL {
  return sql`(
    select max(${publicationFinishedAt(sql`publication`)})
      from unnest(array[${modes}]::text[]) result_mode(mode)
      cross join lateral (
        select run.run_id from ingest.run run
         where run.mode = result_mode.mode and run.status = 'published'
         order by run.ended_at desc nulls last limit ${LATEST_RUNS_PER_MODE}
      ) latest
      join ingest.publication publication on publication.run_id = latest.run_id and publication.status = 'published'
  )`;
}

/** 위 시각의 글자다. 서버가 `Temporal.Instant`로 옮긴다. */
export function resultsThroughText(): SQL {
  return sql`to_char(${resultsThrough()} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}

/** build가 core를 읽은 시각의 글자다. `publishedAfterBuildCte`에 그대로 넘긴다. */
export function buildReadAt(build: SQL): SQL {
  return sql`to_char(coalesce(${build}.fill_started_at, ${build}.started_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}

/**
 * 지역 대응을 여기서 한 번 읽어 상수로 넘긴다. 회차를 읽는 문장 안에서 찾으면 공고마다, 지역 칸마다 대응표 전체를 다시 훑는다. 대응은 수백 쌍이다.
 * 규칙은 빌더의 `region_axis.py`와 같다.
 */
function activeBuildQuery(): SQL {
  return sql`
    select build.build_id::text as build_id,
           ${buildReadAt(sql`build`)} as read_at,
           scheme.code_scheme_id::text as region_scheme_id, translation.region_from, translation.region_to
      from mart.build build
      left join lateral (
        select declared.code_scheme_id from core.code_scheme declared
         where declared.namespace = build.region_scheme
           and exists (select 1 from core.code_release release where release.code_scheme_id = declared.code_scheme_id)
      ) scheme on true
      left join lateral (
        select array_agg(pair.from_id order by pair.from_id)::text as region_from, array_agg(pair.to_id order by pair.from_id)::text as region_to
          from (
            select mapping.from_code_value_id as from_id, min(mapping.to_code_value_id) as to_id
              from core.code_mapping mapping
              join core.code_value target on target.code_value_id = mapping.to_code_value_id
             where mapping.relation = 'exact' and target.code_scheme_id = scheme.code_scheme_id
             group by mapping.from_code_value_id
            having count(distinct mapping.to_code_value_id) = 1
          ) pair
      ) translation on true
     where build.mart_name = ${ROUND_SUMMARY_MART} and build.status = 'active'`;
}

/**
 * build가 core를 읽은 뒤 발행을 끝낸 정기 수집이다. 시각은 상수로 받는다. build 조회와 한 문장으로 묶으면 planner가 이 시각을 모른 채 전체 회차의 셋
 * 가운데 하나를 읽는다고 셈한다.
 */
export function publishedAfterBuildCte(readAtText: string): SQL {
  const readAt = sql`${readAtText}::timestamptz`;
  return sql`published as materialized (
      select publication.publication_id, finished.finished_at as published_at
        from ingest.run run
        join ingest.publication publication on publication.run_id = run.run_id and publication.status = 'published'
        cross join lateral (
          select ${publicationFinishedAt(sql`publication`)} as finished_at
        ) finished
       where run.mode in (${modes}) and run.status = 'published'
         and run.ended_at >= ${readAt} - ${PUBLISH_LIMIT.toString()}::interval
         and finished.finished_at >= ${readAt} - ${READ_MARGIN.toString()}::interval
    )`;
}

/**
 * 위 발행들이 실은 개정본이다. `from ${publishedRevisions}`로 쓴다. 발행 하나에서 구성원, 구성원 하나에서 개정본으로 색인을 따라간다. `offset 0`은
 * planner가 이 순서를 바꾸지 못하게 한다. 발행 수를 크게 잡으면 개정본 표 전체(운영 수백만 행)를 읽는 hash join을 고른다.
 */
export const publishedRevisions = sql`published
        cross join lateral (
          select member.normalized_record_id from ingest.publication_record member
           where member.publication_id = published.publication_id
          offset 0
        ) member
        cross join lateral (
          select observed.auction_attempt_id, observed.opened_at, observed.roster_submission_count from core.auction_revision observed
           where observed.normalized_record_id = member.normalized_record_id
          offset 0
        ) revision`;

export function collectedAfterBuildQuery(readAtText: string): SQL {
  return sql`
    with ${publishedAfterBuildCte(readAtText)},
    round as materialized (
      select revision.auction_attempt_id,
             min(published.published_at) filter (where revision.roster_submission_count > 0) as result_published_at
        from ${publishedRevisions}
       group by revision.auction_attempt_id
    )
    select (select count(*)::int from published) as publications_after_build,
           ${resultsThroughText()} as results_through,
           (select array_agg(round.auction_attempt_id order by round.auction_attempt_id)::text from round) as attempt_ids,
           (select array_agg(round.result_published_at order by round.auction_attempt_id)::text from round) as result_published_at`;
}

async function firstRow<Row>(database: RoundSummaryDatabase, query: SQL): Promise<Row | undefined> {
  const result = await database.execute(query);
  return Array.isArray(result) ? (result as readonly Row[])[0] : undefined;
}

/**
 * 활성 build가 없으면 null이다. 그때 회차 요약을 읽는 화면은 빈 결과를 낸다(ADR 0011).
 *
 * 스냅샷 없이 불러도 두 문장의 답은 섞이지 않는다. 둘째 문장은 첫 문장이 고른 build의 시각만 쓰고, 그 사이 새 build가 활성이 되어도 앞 build의 줄은
 * 남아 있으며, 그 사이 끝난 발행은 core에서 읽을 공고로 더해진다.
 */
export async function readRoundSummarySource(database: RoundSummaryDatabase): Promise<RoundSummarySource | null> {
  const build = await firstRow<ActiveBuildRow>(database, activeBuildQuery());
  if (build === undefined) return null;
  const after = await firstRow<CollectedRow>(database, collectedAfterBuildQuery(build.read_at));
  if (after === undefined) throw new Error("build 뒤 수집을 읽는 조회가 행을 돌려주지 않았다");
  return {
    buildId: BigInt(build.build_id),
    regionTranslation: build.region_scheme_id === null
      ? null
      : { codeSchemeId: BigInt(build.region_scheme_id), fromCodeValueIds: build.region_from ?? "{}", toCodeValueIds: build.region_to ?? "{}" },
    publicationsAfterBuild: Number(after.publications_after_build),
    resultsThrough: after.results_through === null ? null : Temporal.Instant.from(after.results_through),
    // 발행은 끝났는데 실은 공고가 없는 회차뿐이면 함께 읽을 것이 없다.
    collected: after.attempt_ids === null || after.result_published_at === null
      ? null
      : { auctionAttemptIds: after.attempt_ids, resultPublishedAt: after.result_published_at },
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
