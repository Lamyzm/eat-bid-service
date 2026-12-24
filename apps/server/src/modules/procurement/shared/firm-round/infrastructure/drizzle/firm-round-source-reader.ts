/**
 * @module 책임: 업체 회차의 활성 build를 고르고, 그 build가 core를 읽은 뒤 결과나 개찰을 실어 온 공고를 찾는다(ADR 0140). 경계와 발행이 끝난 시각의 판정은
 * 회차 요약(`platform/database/round-summary`)의 식을 그대로 쓴다.
 */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOf } from "../../../../../../platform/database/round-summary/collected-round";
import {
  buildReadAt,
  publishedAfterBuildCte,
  publishedRevisions,
  resultsThroughText,
} from "../../../../../../platform/database/round-summary/round-summary-source";
import { firstRow } from "../../../../../../platform/database/sql-values";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { readActiveMartBuildLineage } from "../../../../infrastructure/drizzle/drizzle-mart-build-reader";
import type { FirmRoundBasis } from "../../application/firm-round-source";

/** 업체 회차 mart 이름이다(ADR 0099). */
export const FIRM_ROUND_ENTRY_MART = "firm_round_entry";

type CollectedRow = Readonly<{
  publications_after_build: number | string;
  results_through: string | null;
  attempt_ids: string | null;
  opened_from: string | null;
}>;

/**
 * 개찰 전 공고는 업체 회차가 없으므로 뺀다. 하루에 수집하는 공고는 대부분 개찰 전이라 조회에 넘길 배열도 그만큼 짧아진다. 개찰 시각이 지났는데 명단이 없는 공고는
 * 남긴다 — 취소나 정정으로 명단이 사라졌으면 build에 있던 줄도 빠져야 한다.
 *
 * 개찰 시각의 하한은 방금 수집한 개정본이 아니라 공고마다 최신 개정본에서 구한다. 더 이른 관측이 늦게 발행되면 그 개정본에는 명단이 없거나 개찰 시각이 다르다. 그 값으로
 * 하한을 정하면 build 줄은 빠졌는데 업체 쪽 읽기가 core 줄을 못 찾아 공고가 사라진다.
 */
export function collectedFirmRoundsQuery(readAtText: string): SQL {
  return sql`
    with ${publishedAfterBuildCte(readAtText)},
    opened as materialized (
      select revision.auction_attempt_id
        from ${publishedRevisions}
       group by revision.auction_attempt_id
      having bool_or(revision.roster_submission_count > 0 or revision.opened_at is null or revision.opened_at <= published.published_at)
    )
    select (select count(*)::int from published) as publications_after_build,
           ${resultsThroughText()} as results_through,
           (select array_agg(opened.auction_attempt_id order by opened.auction_attempt_id)::text from opened) as attempt_ids,
           (select min(latest.opened_at)::text from opened cross join ${latestRevisionOf(sql`opened.auction_attempt_id`)}) as opened_from`;
}

/** 활성 build가 없으면 null이다. 그때 업체 회차를 읽는 화면은 빈 결과를 낸다(ADR 0011). */
export async function readFirmRoundBasis(database: AuctionReadDatabase): Promise<FirmRoundBasis | null> {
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
