/**
 * @module 책임: 학교 하나에서 결과를 보여도 되는 회차를 회차 요약에서 고르는 SQL 조각을 소유한다. 학교의 전체 기간(#1612)과 그 기간에 내 사업장이 넣은 값이 같은 조각을
 * 써야 차트의 회차와 내 값이 서로 어긋나지 않는다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import type { RoundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";

export interface PublishedRoundScope {
  readonly organizationId: bigint;
  /** 이 시각 전에 개찰한 회차만이다. 명단 공개 전 회차를 빼는 시각은 use case가 정한다. */
  readonly openedBefore: Temporal.Instant;
}

/** 격리된 회차는 화면이 읽지 않고(EAT-199), 개찰 시각을 모르는 회차는 결과가 없다. 시각을 모르면 비교가 null이라 함께 빠진다. */
export function publishedRoundsOf(summary: RoundSummaryRelation, scope: PublishedRoundScope): SQL {
  return sql`(
    select * from ${summary.rows} by_organization
     where by_organization.organization_id = ${scope.organizationId}::bigint
       and by_organization.quarantine_reason is null
       and by_organization.opened_at < ${scope.openedBefore.toString()}::timestamptz
  )`;
}
