/**
 * @module 책임: 결과 `내 공고` 머리 개표판의 하루 — 어느 날을 고르는가(이번 달이면 오늘 우선, 아니면 고른 달의 마지막 개찰 날)와 그날 줄의
 * 결과 말·개찰 전 표지 — 를 장부 후보에서 만든다(#1143). 장부 쪽·결과 칩과 같은 후보를 써서 같은 공고가 두 자리에서 다르게 세어지지 않는다.
 */
import { Temporal } from "@eatbid/domain";

import { kstDateOf, type KstDate } from "../domain/kst-day";
import { kstMonthOf, type KstMonth } from "../domain/kst-month";
import type { Candidate } from "./my-auction-ledger-candidates";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";

/** 하루에 싣는 줄 상한이다. 공개 계약 `myAuctionLedgerOpeningDayMaxRows`와 같다. */
export const MY_AUCTION_LEDGER_OPENING_DAY_ROWS = 1000;

export interface MyAuctionLedgerOpeningDayRowRecord {
  readonly auctionAttemptId: bigint;
  readonly registeredBusinessId: bigint;
  readonly openedAt: Temporal.Instant;
  /** 개찰 전 줄은 결과 말이 없다 — 결과 union과 섞지 않는다(#1113). */
  readonly state: { readonly kind: "opened"; readonly result: MyAuctionLedgerResult } | { readonly kind: "before-opening" };
}

export interface MyAuctionLedgerOpeningDayRecord {
  readonly day: KstDate;
  readonly today: boolean;
  readonly total: number;
  readonly rows: readonly MyAuctionLedgerOpeningDayRowRecord[];
}

/**
 * 하루를 고른다. 고른 달이 이번 달이고 오늘 개찰하는(했거나 할) 줄이 있으면 오늘이다 — 아침에 아직 하나도 열리지 않았어도 오늘 열릴 줄을
 * 보여 준다. 아니면 결과가 난 줄의 마지막 개찰 날이다. 줄이 하나도 없으면 null이다.
 *
 * @param opened 고른 달의 결과가 난 후보(사업장·찾기 조건을 따르고 결과 조건은 따르지 않는다).
 * @param upcoming 이번 달 개찰 전 후보. 고른 달이 이번 달이 아니면 비어 있다.
 */
export function openingDayOf(input: {
  readonly opened: readonly Candidate[];
  readonly upcoming: readonly Candidate[];
  readonly month: KstMonth;
  readonly asOf: Temporal.Instant;
}): MyAuctionLedgerOpeningDayRecord | null {
  const today = kstDateOf(input.asOf);
  const dayOf = (candidate: Candidate) => kstDateOf(candidate.facts.openedAt);
  const hasToday = input.month === kstMonthOf(input.asOf)
    && [...input.opened, ...input.upcoming].some((candidate) => dayOf(candidate) === today);
  const latest = input.opened.reduce<KstDate | null>((last, candidate) => {
    const day = dayOf(candidate);
    return last === null || day > last ? day : last;
  }, null);
  const day = hasToday ? today : latest;
  if (day === null) return null;
  const rows: MyAuctionLedgerOpeningDayRowRecord[] = [
    ...input.opened.filter((candidate) => dayOf(candidate) === day).map((candidate) => ({
      ...keyOf(candidate),
      state: { kind: "opened", result: candidate.result } as const,
    })),
    ...input.upcoming.filter((candidate) => dayOf(candidate) === day).map((candidate) => ({
      ...keyOf(candidate),
      state: { kind: "before-opening" } as const,
    })),
  ].sort(earliestFirst);
  return { day, today: day === today, total: rows.length, rows: rows.slice(0, MY_AUCTION_LEDGER_OPENING_DAY_ROWS) };
}

function keyOf(candidate: Candidate) {
  return {
    auctionAttemptId: candidate.facts.auctionAttemptId,
    registeredBusinessId: candidate.registeredBusinessId,
    openedAt: candidate.facts.openedAt,
  };
}

/** 개찰 이른 순, 같은 시각이면 공고 id·사업장 id 작은 순 — 같은 요청이 늘 같은 순서를 낸다. */
function earliestFirst(left: MyAuctionLedgerOpeningDayRowRecord, right: MyAuctionLedgerOpeningDayRowRecord): number {
  const byTime = Temporal.Instant.compare(left.openedAt, right.openedAt);
  if (byTime !== 0) return byTime;
  if (left.auctionAttemptId !== right.auctionAttemptId) return left.auctionAttemptId < right.auctionAttemptId ? -1 : 1;
  if (left.registeredBusinessId === right.registeredBusinessId) return 0;
  return left.registeredBusinessId < right.registeredBusinessId ? -1 : 1;
}
