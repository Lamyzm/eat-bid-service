/**
 * @module 책임: 업체의 지난 투찰을 공고 하나의 참가제한지역·품목과 견줘, 넣은 횟수와 그 지역에 넣을 수 있는지를 내는 순수 규칙을 소유한다(ADR 0148 결정 5,
 * 견주는 방법은 ADR 0142 결정 4).
 */
import type { Temporal } from "@eatbid/domain";

import { kstMonthOf, shiftKstMonth, type KstMonth } from "../../../domain/kst-month";

/** 업체 하나가 KST 한 달에 같은 지역·같은 품목 공고에 넣은 공고 수다. */
export interface FirmBidMonth {
  readonly supplierPartyId: bigint;
  readonly openedMonth: KstMonth;
  readonly areaIds: readonly bigint[];
  /** 비어 있으면 품목을 모르는 공고다. */
  readonly itemIds: readonly bigint[];
  readonly auctionCount: number;
}

/** 번호를 정할 공고의 사실이다. 지역이나 품목이 비어 있으면 관측하지 못한 것이다. */
export interface TicketNotice {
  readonly postedAt: Temporal.Instant | null;
  readonly areaIds: readonly bigint[];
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

export interface NoticeFit {
  /** 세는 달 안에서 이 공고와 지역·품목이 겹치는 공고에 넣은 수다. */
  readonly bidCount: number;
  /** 차례에 넣는가. 넣을 수 없는 지역의 사업장만 뺀다. 지역을 모르는 공고와, 지역을 알 수 없는 사업장은 넣는다. */
  readonly inOrder: boolean;
  /** 지금까지의 투찰로 이 지역에 넣는 사업장인가. 공고가 올라온 뒤에 이 지역에 처음 넣은 사업장을 알아본다. */
  readonly inAreaNow: boolean;
}

/**
 * 지역은 투찰 기록이 있으면 그 지역, 없으면 운영자가 정한 지역이다. 화면이 사업장 지역을 정하는 순서와 같다. 차례를 정하는 지역은 횟수와 같은 달만
 * 본다 — 읽는 날까지의 투찰을 넣으면 늦게 읽을수록 차례에 드는 사업장이 늘어난다. 품목은 양쪽을 모두 알 때만 견준다.
 */
export function noticeFitOf(notice: TicketNotice, bids: readonly FirmBidMonth[], operatorAreaIds: readonly bigint[]): NoticeFit {
  const months = countingMonthsOf(notice.postedAt);
  const counted = months === null ? [] : bids.filter((entry) => entry.openedMonth >= months.from && entry.openedMonth < months.before);
  const overlaps = (areaIds: readonly bigint[]) => notice.areaIds.length === 0 || shares(areaIds, notice.areaIds);
  const inArea = (entries: readonly FirmBidMonth[]) => {
    const observed = entries.filter((entry) => entry.areaIds.length > 0);
    if (observed.length > 0) return observed.some((entry) => overlaps(entry.areaIds));
    return operatorAreaIds.length === 0 || overlaps(operatorAreaIds);
  };
  const sameItem = (entry: FirmBidMonth) =>
    notice.itemIds.length === 0 || entry.itemIds.length === 0 || shares(entry.itemIds, notice.itemIds);
  return {
    // 지역을 모르는 공고는 견줄 수 없어 아무도 세지 않는다.
    bidCount: notice.areaIds.length === 0 ? 0 : counted
      .filter((entry) => shares(entry.areaIds, notice.areaIds) && sameItem(entry))
      .reduce((sum, entry) => sum + entry.auctionCount, 0),
    inOrder: inArea(counted),
    inAreaNow: inArea(bids),
  };
}

function shares(left: readonly bigint[], right: readonly bigint[]): boolean {
  return left.some((value) => right.includes(value));
}
