/**
 * @module 책임: 공고 하나에서 묶음의 사업장이 번호를 받는 차례를 정하는 순수 규칙을 소유한다(ADR 0148 결정 5).
 *
 * 차례는 공고와 과거 투찰, 등록·이용권 시각만으로 정한다. 누가 언제 어느 화면에서 읽는지를 받지 않으므로 같은 공고는 언제 읽어도 차례가 같다.
 */
import { Temporal } from "@eatbid/domain";

import { rotatedByAuction } from "./auction-rotation";

/** 차례를 정할 사업장 하나다. */
export interface TicketContender {
  readonly businessNumber: string;
  /** 등록과 이용권이 함께 있게 된 시각이다. */
  readonly enteredAt: Temporal.Instant;
  /** 이 공고에 자기 K2가 있는가. */
  readonly hasList: boolean;
  /** 이 공고의 참가제한지역·품목에 넣은 횟수다. */
  readonly bidCount: number;
}

/** 취소하지 않은 이용권 하나의 기간이다. 반열림 `[시작, 끝)`이다. */
export interface PassPeriod {
  readonly startsAt: Temporal.Instant;
  readonly endsAt: Temporal.Instant;
}

/**
 * 1. 공고가 올라오기 전에 들어온 사업장이 먼저다. 뒤에 들어온 사업장은 들어온 순서대로 그 뒤에 선다 — 먼저 정한 번호가 밀리지 않는다.
 * 2. 앞에 들어온 사업장끼리는 K2가 있는 곳이 먼저다.
 * 3. 그 안에서는 많이 넣은 곳이 먼저다(`byBidCount`).
 *
 * 공고가 올라온 시각을 모르면 모두 앞에 들어온 것으로 본다. 모르는 시각을 추측하면 읽는 때에 따라 차례가 달라진다.
 */
export function ticketOrder<Contender extends TicketContender>(
  auction: { readonly auctionAttemptId: bigint; readonly postedAt: Temporal.Instant | null },
  contenders: readonly Contender[],
): readonly Contender[] {
  const { auctionAttemptId, postedAt } = auction;
  const early = (entry: Contender) => postedAt === null || Temporal.Instant.compare(entry.enteredAt, postedAt) <= 0;
  const before = contenders.filter(early);
  const after = contenders.filter((entry) => !early(entry));
  return [
    ...byBidCount(before.filter((entry) => entry.hasList), auctionAttemptId),
    ...byBidCount(before.filter((entry) => !entry.hasList), auctionAttemptId),
    ...after.sort((left, right) => Temporal.Instant.compare(left.enteredAt, right.enteredAt) || byNumber(left, right)),
  ];
}

/**
 * 가장 많이 넣은 곳의 절반 이상 넣은 사업장끼리는 공고마다 돌아가며 앞에 서고, 남은 사업장에서 같은 일을 되풀이한다. 많이 넣은 순서로만 세우면
 * 한 건 차이로 늘 같은 사업장이 1번을 받는다.
 */
export function byBidCount<Contender extends Pick<TicketContender, "businessNumber" | "bidCount">>(contenders: readonly Contender[], auctionAttemptId: bigint): readonly Contender[] {
  let waiting = [...contenders].sort(byNumber);
  const ordered: Contender[] = [];
  while (waiting.length > 0) {
    const most = Math.max(...waiting.map((entry) => entry.bidCount));
    const inFront = (entry: Contender) => entry.bidCount * 2 >= most;
    ordered.push(...rotatedByAuction(waiting.filter(inFront), auctionAttemptId));
    waiting = waiting.filter((entry) => !inFront(entry));
  }
  return ordered;
}

/** 돌리기 전의 기준 순서다. 어느 계정에서 언제 읽어도 같아야 해서 등록 번호가 아니라 사업자번호로 세운다. */
export function byNumber(left: { readonly businessNumber: string }, right: { readonly businessNumber: string }): number {
  return left.businessNumber < right.businessNumber ? -1 : left.businessNumber > right.businessNumber ? 1 : 0;
}

/**
 * 한 계정에서 등록과 이용권이 함께 있게 된 시각이다. 공고가 올라온 뒤에도 살아 있던 이용권만 본다 — 그 전에 끝난 이용권은 이 공고를 받을 자격이
 * 아니다. 연장은 새 줄이라 지금 이용권의 시작만 보면 오래된 고객이 새로 들어온 것으로 보인다. 그런 이용권이 없으면 null이다.
 */
export function enteredAtOf(input: {
  readonly registeredAt: Temporal.Instant;
  readonly passes: readonly PassPeriod[];
  readonly postedAt: Temporal.Instant | null;
}): Temporal.Instant | null {
  const { registeredAt, passes, postedAt } = input;
  const entries = passes
    .filter((pass) => postedAt === null || Temporal.Instant.compare(pass.endsAt, postedAt) > 0)
    .map((pass) => Temporal.Instant.compare(pass.startsAt, registeredAt) > 0 ? pass.startsAt : registeredAt)
    .sort(Temporal.Instant.compare);
  return entries[0] ?? null;
}
