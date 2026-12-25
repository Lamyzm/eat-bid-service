/**
 * @module 책임: 이미 넣은 공고들의 나눈 값과 낙찰 여부를 정하는 port와, 공고 사실을 한 번 읽어 모두 계산하는 구현을 소유한다(ADR 0142, #1416). 어느
 * 공고를 물을지와 화면 값으로 바꾸는 일은 모른다.
 */
import { Temporal, type Money } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { marketPickOpenedRange, marketPickWindowOf } from "../../../application/decide-market-pick";
import { kstMonthOf, kstMonthStart, shiftKstMonth, type KstMonth } from "../../../domain/kst-month";
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import { pastSplitOf, splitMonthOf, type PastNotice, type PastSplitFirm, type PastSplitValue, type PastSubmission } from "../domain/past-value-split";
import { SplitGain } from "../domain/split-gain";

/** 나눈 값을 물을 공고 하나와, 이 공고에서 값이나 기록이 있는 계정 업체 전부다. */
export interface PastSplitTarget {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly baseAmount: Money;
  readonly firms: readonly PastSplitFirm[];
}

/** 업체마다의 나눈 값이다. 견줄 공고 사실이 core에 없으면 null이다. */
export type PastSplit = ReadonlyMap<bigint, PastSplitValue> | null;

export interface PastSplits {
  /** `supplierPartyIds`는 계정의 활성 업체 전부다. 다음 값의 회차와 형제 투찰을 이 업체들로 읽는다. 답의 열쇠는 물은 공고 전부다. */
  resolve(input: { readonly supplierPartyIds: readonly bigint[]; readonly targets: readonly PastSplitTarget[] }): Promise<ReadonlyMap<bigint, PastSplit>>;
}

export interface PastNoticeReader {
  /** 물은 공고에 투찰한 업체와 투찰 시각이다. 투찰이 없는 공고는 열쇠가 없다. */
  submissions(snapshot: TransactionHandle, query: {
    readonly supplierPartyIds: readonly bigint[];
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<ReadonlyMap<bigint, readonly PastSubmission[]>>;
  /** 창 `[openedFrom, openedBefore)`에 개찰했고 물은 업체가 하나라도 넣은 하한 90% 공고다. 다음 값 계산의 회차와 같은 정의다. */
  notices(snapshot: TransactionHandle, query: {
    readonly supplierPartyIds: readonly bigint[];
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
  }): Promise<readonly PastNotice[]>;
}

/** 공고를 몇 건 계산할 때마다 밀린 다른 요청에 차례를 줄지다. 한 건은 1ms 안팎이다. */
const YIELD_EVERY = 20;

export class ComputedPastSplits implements PastSplits {
  constructor(private readonly snapshot: UnitOfWork, private readonly reader: PastNoticeReader) {}

  async resolve(input: Parameters<PastSplits["resolve"]>[0]): Promise<ReadonlyMap<bigint, PastSplit>> {
    const { supplierPartyIds, targets } = input;
    if (targets.length === 0) return new Map();
    const { submissions, notices } = await this.snapshot.run(async (handle) => {
      const found = await this.reader.submissions(handle, { supplierPartyIds, auctionAttemptIds: targets.map((target) => target.auctionAttemptId) });
      const known = new Map(targets.map((target) => [target.auctionAttemptId, submissionsOf(target, found)]));
      const months = targets.map((target) => splitMonthOf(kstMonthOf(target.openedAt), known.get(target.auctionAttemptId)!));
      const lastOpened = targets.map((target) => kstMonthOf(target.openedAt)).reduce(later);
      return {
        submissions: known,
        notices: await this.reader.notices(handle, {
          supplierPartyIds,
          openedFrom: marketPickOpenedRange(marketPickWindowOf(months.reduce(earlier))).openedFrom,
          openedBefore: kstMonthStart(shiftKstMonth(lastOpened, 1)),
        }),
      };
    });
    const byAuction = new Map(notices.map((notice) => [notice.auctionAttemptId, notice]));
    const gains = gainsIn(notices);
    const out = new Map<bigint, PastSplit>();
    for (const [index, target] of targets.entries()) {
      if (index > 0 && index % YIELD_EVERY === 0) await new Promise((resolve) => setImmediate(resolve));
      const notice = byAuction.get(target.auctionAttemptId);
      const entries = submissions.get(target.auctionAttemptId)!;
      const month = splitMonthOf(kstMonthOf(target.openedAt), entries);
      out.set(target.auctionAttemptId, notice === undefined
        ? null
        : pastSplitOf({ notice, firms: target.firms, submissions: entries, gainOf: (party) => gains(party, month) }));
    }
    return out;
  }
}

/** 값이나 기록이 있는 업체의 투찰 시각만 쓴다. 값을 받지 않는 업체가 먼저 넣은 시각은 값이 정해진 때가 아니다. */
function submissionsOf(target: PastSplitTarget, found: ReadonlyMap<bigint, readonly PastSubmission[]>): readonly PastSubmission[] {
  const firms = new Set(target.firms.map((firm) => firm.supplierPartyId));
  return (found.get(target.auctionAttemptId) ?? []).filter((entry) => firms.has(entry.supplierPartyId));
}

const earlier = (left: KstMonth, right: KstMonth) => left <= right ? left : right;
const later = (left: KstMonth, right: KstMonth) => left >= right ? left : right;

/**
 * 업체와 기준 달마다의 다음 값 계산이다. 앞으로 넣을 공고와 같은 앞 석 달 창, 같은 최소 공고 수, 같은 덧셈 순서(개찰 달, 공고 번호)를 쓴다. 그 업체의
 * 투찰만 빼고 형제의 투찰은 경쟁으로 남긴다.
 */
function gainsIn(notices: readonly PastNotice[]): (supplierPartyId: bigint, month: KstMonth) => SplitGain | null {
  const ordered = [...notices].sort((left, right) =>
    left.openedMonth.localeCompare(right.openedMonth) || (left.auctionAttemptId < right.auctionAttemptId ? -1 : 1));
  const known = new Map<string, SplitGain | null>();
  return (supplierPartyId, month) => {
    const key = `${supplierPartyId}:${month}`;
    const existing = known.get(key);
    if (existing !== undefined) return existing;
    const window = marketPickWindowOf(month);
    const rounds = ordered
      .filter((notice) => notice.openedMonth >= window.fromMonth && notice.openedMonth <= window.throughMonth && notice.accountParties.includes(supplierPartyId))
      .map((notice) => ({ competitorRatios: notice.bids.flatMap((bid) => bid.supplierPartyId === supplierPartyId ? [] : [bid.ratio]) }));
    const gain = rounds.length < MARKET_POSITION_PICK.minimumRounds ? null : new SplitGain(rounds, PLANNED_RATIO_DISTRIBUTION);
    known.set(key, gain);
    return gain;
  };
}
