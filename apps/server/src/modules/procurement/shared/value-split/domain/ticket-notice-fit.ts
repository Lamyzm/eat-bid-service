/**
 * @module 책임: 업체의 지난 투찰을 공고 하나의 참가제한지역·품목과 견줘 넣은 횟수를 내는 순수 규칙을 소유한다(ADR 0148 결정 5, 견주는 방법은 ADR 0142 결정 4).
 *
 * 횟수는 번호를 받는 차례에만 쓴다. 공고에 넣을 수 있는 계정인지는 자리 지역으로 정하고 지난 투찰로 추측하지 않는다(ADR 0153 결정 1).
 */
import type { Temporal } from "@eatbid/domain";

import { kstMonthOf, shiftKstMonth, type KstMonth } from "../../../domain/kst-month";

/** 업체 하나가 KST 한 달에 같은 지역·같은 품목 공고에 넣은 공고 수다. 지역과 품목은 견줄 공고들의 것과 겹치는 것만 든다. */
export interface FirmBidMonth {
  readonly supplierPartyId: bigint;
  readonly openedMonth: KstMonth;
  /** null이면 지역을 모르는 공고이고, 비어 있으면 견줄 공고들과 겹치지 않는 지역이다. */
  readonly areaIds: readonly bigint[] | null;
  /** null이면 품목을 모르는 공고이고, 비어 있으면 견줄 공고들과 겹치지 않는 품목이다. 겹치는 지역이 없는 공고의 품목은 읽지 않아 null이다. */
  readonly itemIds: readonly bigint[] | null;
  readonly auctionCount: number;
}

/** 번호를 정할 공고의 사실이다. 지역이나 품목이 비어 있으면 관측하지 못한 것이다. */
export interface TicketNotice {
  readonly postedAt: Temporal.Instant | null;
  readonly areaIds: readonly bigint[];
  /** `areaIds`의 코드다. 자리에 열린 공고인지를 코드의 위아래로 정한다(`seatAreasOfNotice`). */
  readonly areaCodes: readonly string[];
  readonly itemIds: readonly bigint[];
}

/** 횟수를 세는 달 `[from, before)`다. */
export interface CountingMonths {
  readonly from: KstMonth;
  readonly before: KstMonth;
}

/**
 * 공고가 올라온 달 1일 0시(KST) 앞 1년이다. 읽는 시각을 쓰지 않아 같은 공고는 언제 읽어도 같은 달을 센다. 올라온 시각을 모르면 셀 달도 없다.
 */
export function countingMonthsOf(postedAt: Temporal.Instant | null): CountingMonths | null {
  if (postedAt === null) return null;
  const before = kstMonthOf(postedAt);
  return { from: shiftKstMonth(before, -12), before };
}

/**
 * 세는 달(`countingMonthsOf`) 안에서 이 공고와 지역·품목이 겹치는 공고에 넣은 수를 세는 함수를 낸다. 지역을 모르는 공고는 견줄 수 없어 아무도 세지 않고,
 * 품목은 양쪽을 모두 알 때만 견준다.
 */
export function bidCountIn(
  { areaIds, itemIds }: Pick<TicketNotice, "areaIds" | "itemIds">,
  months: CountingMonths | null,
): (bids: readonly FirmBidMonth[]) => number {
  if (months === null || areaIds.length === 0) return () => 0;
  const sameItem = (entry: FirmBidMonth) => itemIds.length === 0 || entry.itemIds === null || shares(entry.itemIds, itemIds);
  return (bids) => bids
    .filter((entry) => entry.openedMonth >= months.from && entry.openedMonth < months.before && shares(entry.areaIds ?? [], areaIds) && sameItem(entry))
    .reduce((sum, entry) => sum + entry.auctionCount, 0);
}

function shares(left: readonly bigint[], right: readonly bigint[]): boolean {
  return left.some((value) => right.includes(value));
}
