/**
 * @module 책임: 결과 기간 집계에 덧붙이는 칸의 셈 — 달·해·구간마다 아깝게 놓친 공고 수와 가장 가까운 공고, 센 구간의 공고 점(대표 내 값과
 * 사업장마다 값·방식 값) — 을 소유한다(#1244). 공고를 고르는 일은 기간 셈 칸(`ResultTallies`)이, 대표를 고르는 일은 `auction-representative`가 한다.
 */
import type { BaseRelativeBidRate, Temporal } from "@eatbid/domain";

import type { LongComputation } from "../../../platform/event-loop/long-computation";
import { kstMonthsBetween } from "../domain/kst-month";
import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import { openingOrder, type OpenedAuction } from "../shared/result-tally/application/opening-order";
import type { LedgerValue } from "./auction-ledger-row";
import {
  auctionResultOf,
  belowFloorOf,
  compareDifferences,
  isNearMiss,
  nearMissGapOf,
  representativeOwnOf,
} from "./auction-representative";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";
import { pickedReplay, type ReplayPick } from "./replay-comparison";
import { yearSpansOf, type ResultSpan, type ResultTallies, type ResultTallyAuction, type ResultTallyEntry } from "./result-period-tally";

/** 점이 싣는 공고 수의 상한이다. 공개 계약 `maxResultPoints`와 같다. */
export const RESULT_POINTS_LIMIT = 3000;

export interface NearMissRecord {
  readonly within: number;
  readonly closest: { readonly auctionAttemptId: bigint; readonly openedAt: Temporal.Instant; readonly gap: PercentagePointDifference } | null;
}

export interface NearMissPeriods {
  readonly months: readonly (NearMissRecord & { readonly month: ResultSpan["fromMonth"] })[];
  readonly years: readonly (NearMissRecord & ResultSpan)[];
  readonly total: NearMissRecord & ResultSpan;
}

/**
 * 공고들의 아깝게 놓친 공고다. 가장 가까운 공고는 차이가 가장 작은 공고이고, 같으면 늦게 개찰한 공고, 그다음 id 큰 공고다 — 화면이 같은
 * 공고를 늘 같은 자리에 그리게 한다.
 */
export async function nearMissOf(work: LongComputation, auctions: Iterable<ResultTallyAuction>): Promise<NearMissRecord> {
  let within = 0;
  let closest: NearMissRecord["closest"] = null;
  for (const { auctionAttemptId, entries } of auctions) {
    if (work.due()) await work.turn();
    const gap = nearMissGapOf(entries);
    const openedAt = entries[0]?.openedAt;
    if (!isNearMiss(gap) || openedAt === undefined) continue;
    within += 1;
    const candidate = { auctionAttemptId, openedAt, gap };
    if (closest === null || closer(candidate, closest)) closest = candidate;
  }
  return { within, closest };
}

function closer(left: NonNullable<NearMissRecord["closest"]>, right: NonNullable<NearMissRecord["closest"]>): boolean {
  const byGap = compareDifferences(left.gap, right.gap);
  if (byGap !== 0) return byGap < 0;
  const byTime = left.openedAt.epochMilliseconds - right.openedAt.epochMilliseconds;
  if (byTime !== 0) return byTime > 0;
  return left.auctionAttemptId > right.auctionAttemptId;
}

/** 기록 구간의 달마다·해마다·전체의 아깝게 놓친 공고다. 결과 기간 숫자(`resultPeriodsOf`)와 같은 구간으로 나눈다. */
export async function nearMissPeriodsOf(work: LongComputation, tallies: ResultTallies, span: ResultSpan): Promise<NearMissPeriods> {
  const nearMissIn = (period: ResultSpan) => nearMissOf(work, tallies.auctions(period));
  return {
    months: await work.map(kstMonthsBetween(span.fromMonth, span.throughMonth), async (month) => ({ month, ...await nearMissIn({ fromMonth: month, throughMonth: month }) })),
    years: await work.map(yearSpansOf(span), async (year) => ({ ...year, ...await nearMissIn(year) })),
    total: { ...span, ...await nearMissIn(span) },
  };
}

/** 방식 하나의 점 값이다. 값이 없으면 null이다. */
export type PointMethodValue = { readonly rate: BaseRelativeBidRate; readonly won: boolean; readonly belowFloor: boolean | null } | null;

export interface ResultPointRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly result: MyAuctionLedgerResult;
  readonly floor: BaseRelativeBidRate | null;
  readonly winning: BaseRelativeBidRate | null;
  readonly own: BaseRelativeBidRate | null;
  readonly near: boolean;
  readonly mine: readonly {
    readonly registeredBusinessId: bigint;
    readonly rate: BaseRelativeBidRate | null;
    readonly result: MyAuctionLedgerResult;
    /** 방식 값을 물은 셈(`withMethods`)에만 있다. */
    readonly methods?: Readonly<Record<ReplayPick, PointMethodValue>>;
  }[];
}

/**
 * 센 구간의 공고 점이다. 개찰 이른 순(같은 시각이면 id 작은 순)이고, 한도를 넘으면 최근 공고부터 한도만큼 남긴다 — 화면은 `total`로 잘린 것을
 * 안다. 개찰 시각을 모르는 칸(숫자만 센 셈)은 점을 낼 수 없어 건너뛴다. 점은 남길 공고를 고른 뒤에만 만든다.
 */
export async function resultPointsOf(
  work: LongComputation,
  tallies: ResultTallies,
  span: ResultSpan,
  options: { readonly withMethods: boolean },
): Promise<{ readonly total: number; readonly rows: readonly ResultPointRecord[] }> {
  const opened = await openingOrder(work, tallies.auctions(span));
  const points = await work.map(opened.slice(-RESULT_POINTS_LIMIT), (auction) => pointOf(auction, options.withMethods));
  return { total: opened.length, rows: points };
}

function pointOf({ auctionAttemptId, openedAt, entries }: OpenedAuction, withMethods: boolean): ResultPointRecord {
  const floor = firstOf(entries, (entry) => entry.floor);
  return {
    auctionAttemptId,
    openedAt,
    result: auctionResultOf(entries),
    floor: floor?.rate ?? null,
    winning: firstOf(entries, (entry) => entry.winning)?.rate ?? null,
    own: representativeOwnOf(entries.map((entry) => entry.own ?? null))?.rate ?? null,
    near: isNearMiss(nearMissGapOf(entries)),
    mine: [...entries]
      .sort((left, right) => (left.registeredBusinessId < right.registeredBusinessId ? -1 : 1))
      .map((entry) => ({
        registeredBusinessId: entry.registeredBusinessId,
        rate: entry.own?.value?.rate ?? null,
        result: entry.result,
        ...(withMethods ? { methods: pointMethodsOf(entry, floor) } : {}),
      })),
  };
}

/** 줄 하나의 방식 넷 값이다. `selected`는 그 달 선정 값, 나머지는 그 방식 줄만이다(B0로 물러서지 않는다). */
export function pointMethodsOf(entry: ResultTallyEntry, floor: LedgerValue | null): Readonly<Record<ReplayPick, PointMethodValue>> {
  const valueOf = (pick: ReplayPick): PointMethodValue => {
    const replay = pickedReplay(entry, pick);
    return replay.state === "value" ? { rate: replay.value.rate, won: replay.won, belowFloor: belowFloorOf(replay.value, floor) } : null;
  };
  return { selected: valueOf("selected"), k2: valueOf("k2"), b0: valueOf("b0"), v6: valueOf("v6") };
}

function firstOf(entries: readonly ResultTallyEntry[], pick: (entry: ResultTallyEntry) => LedgerValue | null | undefined): LedgerValue | null {
  for (const entry of entries) {
    const value = pick(entry);
    if (value !== null && value !== undefined) return value;
  }
  return null;
}
