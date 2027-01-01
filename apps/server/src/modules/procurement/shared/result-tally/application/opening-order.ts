/**
 * @module 책임: 결과 기간 셈 칸의 공고를 개찰 이른 순(같은 시각이면 공고 id 작은 순)으로 놓는 한 규칙을 소유한다. 공고 점은 이 순서 그대로, 결과 공고
 * 목록은 거꾸로 쓴다.
 */
import type { Temporal } from "@eatbid/domain";

import type { LongComputation } from "../../../../../platform/event-loop/long-computation";
import type { ResultTallyAuction } from "../../../application/result-period-tally";

export interface OpenedAuction extends ResultTallyAuction {
  readonly openedAt: Temporal.Instant;
}

/**
 * 개찰 이른 순의 공고다. 개찰 시각이 없는 칸(숫자만 센 셈)은 순서가 없어 뺀다. 개찰 시각을 정수로 한 번만 꺼내 견준다 — 견줄 때마다 Temporal에서
 * 읽으면 긴 기간의 정렬 하나가 서버를 붙든다(#1451).
 */
export async function openingOrder(work: LongComputation, auctions: Iterable<ResultTallyAuction>): Promise<OpenedAuction[]> {
  const opened: { readonly at: number; readonly auction: OpenedAuction }[] = [];
  for (const auction of auctions) {
    if (work.due()) await work.turn();
    const openedAt = auction.entries[0]?.openedAt;
    if (openedAt !== undefined) opened.push({ at: openedAt.epochMilliseconds, auction: { ...auction, openedAt } });
  }
  opened.sort((left, right) => left.at - right.at || (left.auction.auctionAttemptId < right.auction.auctionAttemptId ? -1 : 1));
  return work.map(opened, ({ auction }) => auction);
}
