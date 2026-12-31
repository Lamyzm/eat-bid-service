/**
 * @module 책임: 홈 시각 줄이 쓰는 내 줄 — 오늘(KST) 마감하는 공고에 내가 넣은 줄과 그 마감 시각 — 을 홈 줄에서 고르는 규칙을 소유한다(#1546, PDR-0046 결정 1).
 *
 * 마감이 지난 공고는 넣을 공고 목록에서 빠지고 홈 줄은 개찰 시각만 말한다. 마감과 개찰은 다른 시각이라, 마감 시각을 따로 실어야 이미 마감한 시각의 결과를 같은
 * 줄에 놓을 수 있다.
 */
import { Temporal } from "@eatbid/domain";

import { earliestFirst, type MyHomeRowRecord } from "../../application/my-home-rows";
import { kstDateOf, type KstDate } from "../../domain/kst-day";

/** 싣는 줄 상한이다. 공개 계약 `maxMyHomeMonthRows`와 같다(단위 시험이 대조한다). 넘으면 마감이 늦은 줄부터 빠진다. */
export const HOME_CLOSING_TODAY_ROWS = 1000;

export interface MyHomeClosingRowRecord {
  readonly row: MyHomeRowRecord;
  readonly closesAt: Temporal.Instant;
}

/**
 * 마감 시각을 물을 공고다. 오늘 마감하는 공고는 오늘이나 그 뒤에 개찰하므로 그 앞에 개찰한 공고는 묻지 않고, 사업장 여럿이 넣은 공고도 한 번만 묻는다.
 */
export function closingAskedOf(
  facts: readonly { readonly auctionAttemptId: bigint; readonly openedAt: Temporal.Instant }[],
  today: KstDate,
): readonly bigint[] {
  return [...new Set(facts.flatMap(({ auctionAttemptId, openedAt }) => kstDateOf(openedAt) >= today ? [auctionAttemptId] : []))];
}

/** 마감이 이른 줄부터다. 마감 시각을 관측하지 못한 공고는 오늘 마감한다고 말하지 않는다(AGENTS 3). */
export function closingTodayOf(
  rows: readonly MyHomeRowRecord[],
  closings: ReadonlyMap<bigint, Temporal.Instant>,
  today: KstDate,
): readonly MyHomeClosingRowRecord[] {
  return rows
    .flatMap((row) => {
      const closesAt = closings.get(row.auctionAttemptId);
      return closesAt === undefined || kstDateOf(closesAt) !== today ? [] : [{ row, closesAt }];
    })
    .sort((left, right) => Temporal.Instant.compare(left.closesAt, right.closesAt) || earliestFirst(left.row, right.row))
    .slice(0, HOME_CLOSING_TODAY_ROWS);
}
