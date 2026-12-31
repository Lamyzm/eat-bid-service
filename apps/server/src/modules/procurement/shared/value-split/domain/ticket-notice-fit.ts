/**
 * @module 책임: 업체의 지난 투찰을 공고 하나의 참가제한지역·품목과 견줘, 넣은 횟수와 그 지역에 넣을 수 있는지를 내는 순수 규칙을 소유한다(ADR 0148 결정 5,
 * 견주는 방법은 ADR 0142 결정 4).
 */
import { Temporal } from "@eatbid/domain";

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
  /** 그 가운데 가장 이른 개찰 시각이다. */
  readonly firstOpenedAt: Temporal.Instant;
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
  /**
   * 이 공고의 지역에 넣는 사업장이 된 때다. 공고가 올라올 때 이미 그랬으면 `posted`, 그 뒤에 처음 넣었으면 그 투찰의 개찰 시각, 넣을 수 없는 지역이면
   * null이다. 지역을 모르는 공고와 지역을 알 수 없는 사업장은 `posted`로 본다.
   */
  readonly inAreaSince: "posted" | Temporal.Instant | null;
}

/**
 * 공고 하나를 업체마다의 기록과 견주는 함수를 낸다. 달을 정하는 KST 계산은 느려서 사업장마다 되풀이하지 않게 공고마다 한 번만 한다.
 *
 * 지역은 투찰 기록이 있으면 그 지역, 없으면 운영자가 정한 지역이다. 화면이 사업장 지역을 정하는 순서와 같다. 공고가 올라오기 전의 투찰로 정하고, 뒤에 이
 * 지역에 처음 넣은 사업장은 그때 들어온 것으로 본다. 읽는 날의 기록으로 정하면 누가 먼저 읽느냐에 따라 차례가 달라진다. 품목은 양쪽을 모두 알 때만 견준다.
 */
export function noticeFitOf(notice: TicketNotice): (bids: readonly FirmBidMonth[], operatorAreaIds: readonly bigint[]) => NoticeFit {
  const months = countingMonthsOf(notice.postedAt);
  const bidCountOf = bidCountIn(notice, months);
  return (bids, operatorAreaIds) => {
    const recent = months === null ? [] : bids.filter((entry) => entry.openedMonth >= months.from);
    return { bidCount: bidCountOf(recent), inAreaSince: inAreaSinceOf(notice, recent, operatorAreaIds) };
  };
}

/** 세는 달(`countingMonthsOf`) 안에서 이 공고와 지역·품목이 겹치는 공고에 넣은 수를 세는 함수를 낸다. 지역을 모르는 공고는 견줄 수 없어 아무도 세지 않는다. */
export function bidCountIn({ areaIds, itemIds }: Omit<TicketNotice, "postedAt">, months: CountingMonths | null): (bids: readonly FirmBidMonth[]) => number {
  if (months === null || areaIds.length === 0) return () => 0;
  const sameItem = (entry: FirmBidMonth) => itemIds.length === 0 || entry.itemIds === null || shares(entry.itemIds, itemIds);
  return (bids) => bids
    .filter((entry) => entry.openedMonth >= months.from && entry.openedMonth < months.before && shares(entry.areaIds ?? [], areaIds) && sameItem(entry))
    .reduce((sum, entry) => sum + entry.auctionCount, 0);
}

function inAreaSinceOf({ postedAt, areaIds }: TicketNotice, bids: readonly FirmBidMonth[], operatorAreaIds: readonly bigint[]): NoticeFit["inAreaSince"] {
  const overlaps = (candidate: readonly bigint[] | null) => areaIds.length === 0 || shares(candidate ?? [], areaIds);
  const byPosting = (entry: FirmBidMonth) => postedAt !== null && Temporal.Instant.compare(entry.firstOpenedAt, postedAt) < 0;
  const known = bids.filter((entry) => entry.areaIds !== null);
  // 공고 수십 건이 업체의 한 해 기록을 저마다 훑으므로 시각은 지역이 겹치는 기록에서만 견준다.
  if (known.some((entry) => overlaps(entry.areaIds) && byPosting(entry))) return "posted";
  if (!known.some(byPosting) && (operatorAreaIds.length === 0 || overlaps(operatorAreaIds))) return "posted";
  return bids.filter((entry) => overlaps(entry.areaIds)).map((entry) => entry.firstOpenedAt).sort(Temporal.Instant.compare)[0] ?? null;
}

function shares(left: readonly bigint[], right: readonly bigint[]): boolean {
  return left.some((value) => right.includes(value));
}
