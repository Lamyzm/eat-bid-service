/**
 * @module 책임: 업체 회차의 활성 build를 고르고, 그 build가 core를 읽은 뒤 결과나 개찰을 실어 온 공고를 찾는다(ADR 0140). 경계와 발행이 끝난 시각의 판정은
 * 회차 요약(`platform/database/round-summary`)의 식을 그대로 쓴다.
 */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import {
  buildReadAt,
  publishedAfterBuildCte,
  publishedRevisions,
  resultsThroughText,
} from "../../../../../../platform/database/round-summary/round-summary-source";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { readActiveMartBuildLineage } from "../../../../infrastructure/drizzle/drizzle-mart-build-reader";
import type { FirmRounds } from "../../application/firm-round-source";

/** 업체 회차 mart 이름이다(ADR 0099). */
export const FIRM_ROUND_ENTRY_MART = "firm_round_entry";

type CollectedRow = Readonly<{
  publications_after_build: number | string;
  results_through: string | null;
  attempt_ids: string | null;
  opened_from: string | null;
}>;

/**
 * 개찰 전 공고는 업체 회차가 없으므로 뺀다. 하루에 수집하는 공고의 넷 가운데 셋이 개찰 전이라 조회에 넘길 배열도 그만큼 짧아진다. 개찰 시각이 지났는데 명단이 없는
 * 공고는 남긴다 — 취소나 정정으로 명단이 사라졌으면 build에 있던 줄도 빠져야 한다.
 */
export function collectedFirmRoundsQuery(readAtText: string): SQL {
  return sql`
    with ${publishedAfterBuildCte(readAtText)},
    opened as materialized (
      select revision.auction_attempt_id, min(revision.opened_at) filter (where revision.roster_submission_count > 0) as roster_opened_at
        from ${publishedRevisions}
       group by revision.auction_attempt_id
      having bool_or(revision.roster_submission_count > 0 or revision.opened_at is null or revision.opened_at <= published.published_at)
    )
    select (select count(*)::int from published) as publications_after_build,
           ${resultsThroughText()} as results_through,
           (select array_agg(opened.auction_attempt_id order by opened.auction_attempt_id)::text from opened) as attempt_ids,
           (select min(opened.roster_opened_at)::text from opened) as opened_from`;
}

async function firstRow<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row | undefined> {
  const result = await database.execute(query);
  return Array.isArray(result) ? (result as readonly Row[])[0] : undefined;
}

/** 활성 build가 없으면 null이다. 그때 업체 회차를 읽는 화면은 빈 결과를 낸다(ADR 0011). */
export async function readFirmRounds(database: AuctionReadDatabase): Promise<FirmRounds | null> {
  const lineage = await readActiveMartBuildLineage(database, FIRM_ROUND_ENTRY_MART);
  if (lineage === null) return null;
  const build = await firstRow<{ read_at: string }>(database, sql`
    select ${buildReadAt(sql`build`)} as read_at from mart.build build where build.build_id = ${lineage.buildId}`);
  if (build === undefined) throw new Error("활성 업체 회차 build가 읽는 사이에 사라졌다");
  const after = await firstRow<CollectedRow>(database, collectedFirmRoundsQuery(build.read_at));
  if (after === undefined) throw new Error("build 뒤 수집을 읽는 조회가 행을 돌려주지 않았다");
  return {
    lineage,
    source: {
      buildId: lineage.buildId,
      publicationsAfterBuild: Number(after.publications_after_build),
      resultsThrough: after.results_through === null ? null : Temporal.Instant.from(after.results_through),
      collected: after.attempt_ids === null || after.results_through === null
        ? null
        : { auctionAttemptIds: after.attempt_ids, openedFrom: after.opened_from, openedThrough: after.results_through },
    },
  };
}
