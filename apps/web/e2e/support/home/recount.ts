/**
 * 새 홈 화면의 숫자를 원천 줄에서 다시 센다. 가짜 응답을 만드는 `tally.ts`를 부르지 않고 규칙을 여기서 따로 적었다 — 같은 함수로 세면 세는 법이 틀려도
 * 화면과 늘 맞는다.
 *
 * - 건수는 공고로 센다. 한 공고에 내 사업장 여럿이 넣어도 한 건이다.
 * - 낙찰은 하한 이상 가운데 가장 낮은 값이다. `rival`은 내 사업장을 뺀 그 값이다.
 * - `missedWon` = 내 값으로는 낙찰받지 못했고 방식 값으로는 낙찰인 공고다. 여러 사업장의 값이 낙찰이면 가장 낮은 값의 금액을 센다.
 * - 시각 줄의 공고 = 그날 마감하는 공고 가운데 최근 넣은 지역과 품목의 것이다. 넣을 공고가 모두 마감한 시각에서는 그 시각에 마감한 내 공고를 센다.
 */
import { homeAccountSource } from '../my-home-fixture';
import { RECENT_ITEMS, RECENT_LABELS } from '../work/areas';
import type { HomeAccountScene } from './account';
import { homeNotices } from './notices';
import {
  HOME_MONTH,
  HOME_NOW,
  HOME_TODAY,
  type Method,
  type SourceAuction,
  type SourceBid
} from './source';

/** 그 계정의 원천 줄이다. */
export const sourceOf = (count: number, scene: HomeAccountScene = 'usual') =>
  homeAccountSource({ key: 'recount', count, scene }).auctions;
export const grouped = (count: number) => count.toLocaleString('ko-KR');
export const items = (count: number) => `${grouped(count)}건`;
/** 글 속의 바로 그 수다. `1건`을 찾을 때 `11건`이나 `1,001건`에, `12`를 찾을 때 `120`에 맞지 않는다. */
export const exactly = (text: string | number) =>
  typeof text === 'number'
    ? new RegExp(`(?<![\\d,.])${grouped(text)}(?![\\d,.])`)
    : new RegExp(`(?<![\\d,.])${text}`);

const FIRST_MONTH = '2026-01';
export type RecountMethod = Method | 'selected';

function valueOf(auction: SourceAuction, bid: SourceBid, method: RecountMethod): number | null {
  if (method !== 'selected') return bid.values[method];
  const month = Number(auction.day.slice(0, 4) + auction.day.slice(5, 7));
  if (month >= 202_610) return bid.values.k2 ?? bid.values.b0;
  return month >= 202_606 ? (bid.values.v6 ?? bid.values.b0) : bid.values.b0;
}

const lowestWinning = (auction: SourceAuction, rates: readonly (number | null)[]) => {
  let lowest: number | null = null;
  for (const rate of rates) {
    if (rate === null || rate < auction.floor || rate >= auction.rival.rate) continue;
    if (lowest === null || rate < lowest) lowest = rate;
  }
  return lowest;
};

const wonByMe = (auction: SourceAuction) =>
  auction.stage === 'awarded' &&
  lowestWinning(
    auction,
    auction.bids.map((bid) => bid.rate)
  ) !== null;

/** 고른 사업장이 넣은 공고만 남긴다. 고르지 않은 내 사업장의 투찰은 다른 업체의 투찰과 같으므로 견줄 최저 값에 들어간다. */
export function enteredBy(auctions: readonly SourceAuction[], businessIds: readonly string[]) {
  return auctions.flatMap((auction) => {
    const bids = auction.bids.filter((bid) => businessIds.includes(bid.businessId));
    if (bids.length === 0) return [];
    let { rival } = auction;
    for (const bid of auction.bids)
      if (!bids.includes(bid) && bid.rate >= auction.floor && bid.rate < rival.rate)
        rival = { supplierPartyId: bid.supplierPartyId, name: '', rate: bid.rate };
    return [{ ...auction, bids, rival }];
  });
}

export function recountMonth(auctions: readonly SourceAuction[]) {
  const counts = { won: 0, above: 0, below: 0 };
  for (const auction of auctions) {
    if (!auction.day.startsWith(HOME_MONTH) || auction.stage !== 'awarded') continue;
    if (wonByMe(auction)) counts.won += 1;
    else if (auction.bids.some((bid) => bid.rate >= auction.floor)) counts.above += 1;
    else counts.below += 1;
  }
  return { ...counts, opened: counts.won + counts.above + counts.below };
}

/** 하루의 공고 하나다. `floor88`은 하한율 88%라 값을 내지 않는 공고다. */
interface DayLine {
  /** 마감 시각이다. */
  readonly hour: number;
  readonly floor88: boolean;
  readonly computed: boolean;
}

/** 한국의 낮 시각은 UTC와 날짜가 같다. */
const hourOf = (instant: string) => Number(instant.slice(11, 13)) + 9;

/** 시각 줄에 서는 하루의 공고다. 넣은 적이 없는 계정은 지역과 품목으로 거르지 않는다. */
export function recountDay(count: number, scene: HomeAccountScene = 'usual', day = HOME_TODAY) {
  const auctions = sourceOf(count, scene);
  const listed = homeNotices(scene, count, auctions).filter(
    ({ closesOn, items: kinds, wire }) =>
      closesOn === day &&
      (scene === 'zero' ||
        (kinds.some((kind) => (RECENT_ITEMS as readonly string[]).includes(kind)) &&
          wire.eligibilityAreas!.some(
            ({ label }) => label !== null && (RECENT_LABELS as readonly string[]).includes(label)
          )))
  );
  const open = listed.map(({ wire }): DayLine => {
    const auctionId = wire.auctionAttemptId;
    return {
      hour: hourOf(wire.closesAt!),
      floor88: wire.floorRate!.value === '88.000',
      // 번호가 23의 배수인 공고는 값을 아직 계산하지 않은 것으로 답한다(`work/private-responses.ts`).
      computed: Number(auctionId) % 23 !== 0
    };
  });
  const closed = auctions
    .filter(({ closesAt }) => closesAt.startsWith(day) && closesAt <= HOME_NOW)
    .map(({ closesAt }): DayLine => ({ hour: hourOf(closesAt), floor88: false, computed: true }))
    .filter((mine) => !open.some(({ hour }) => hour === mine.hour));
  const all = [...closed, ...open];
  const nextHour = Math.min(...open.map(({ hour }) => hour));
  const at = (hour: number) => all.filter((line) => line.hour === hour).length;
  const of = (stage: SourceAuction['stage'][]) =>
    auctions.filter((auction) => auction.day === day && stage.includes(auction.stage)).length;
  return {
    /** 넣을 수 있는 공고 수다. 칸의 큰 숫자다. */
    open: open.length,
    floor88: open.filter(({ floor88 }) => floor88).length,
    notComputed: open.filter(({ floor88, computed }) => !floor88 && !computed).length,
    hours: [...new Set(all.map(({ hour }) => hour))].toSorted((left, right) => left - right),
    nextHour,
    atNext: at(nextHour),
    at,
    /** 이날 마감하지 않았는데 이날 개찰하는 공고 수다. */
    others: auctions.filter((auction) => auction.day === day && !auction.closesAt.startsWith(day))
      .length,
    rosterPending: of(['roster-pending']),
    resulted: of(['awarded', 'failed', 'unknown'])
  };
}

export function recountMethod(auctions: readonly SourceAuction[], method: RecountMethod) {
  const counts = { compared: 0, mine: 0, won: 0, missedWon: 0, missedAmount: 0 };
  for (const auction of auctions) {
    if (auction.day < FIRST_MONTH || auction.stage !== 'awarded') continue;
    const values = auction.bids.map((bid) => valueOf(auction, bid, method));
    if (values.every((value) => value === null)) continue;
    counts.compared += 1;
    const mine = wonByMe(auction);
    if (mine) counts.mine += 1;
    const rate = lowestWinning(auction, values);
    if (rate === null) continue;
    counts.won += 1;
    if (mine) continue;
    counts.missedWon += 1;
    counts.missedAmount += Math.ceil((auction.base * rate) / 1_000_000);
  }
  return { ...counts, missed: counts.compared - counts.mine };
}

/** 낙찰 업체마다의 건수를 많은 차례로 센다. 내 사업장이 낙찰이면 그 사업장의 업체 id다. */
export function recountWinners(auctions: readonly SourceAuction[]) {
  const counts = new Map<string, number>();
  for (const auction of auctions) {
    if (auction.day < FIRST_MONTH || auction.stage !== 'awarded') continue;
    const lowest = lowestWinning(
      auction,
      auction.bids.map((bid) => bid.rate)
    );
    const winner =
      auction.bids.find((bid) => bid.rate === lowest)?.supplierPartyId ??
      auction.rival.supplierPartyId;
    counts.set(winner, (counts.get(winner) ?? 0) + 1);
  }
  return [...counts]
    .map(([supplierPartyId, count]) => ({ supplierPartyId, count }))
    .toSorted((left, right) => right.count - left.count);
}

/** 마지막으로 확인한 뒤 결과가 나온 공고 수를 개찰 날마다 센다. */
export function recountNews(auctions: readonly SourceAuction[], seenThrough: string) {
  const days = new Map<string, number>();
  for (const { day, publishedAt } of auctions)
    if (publishedAt !== null && publishedAt > seenThrough) days.set(day, (days.get(day) ?? 0) + 1);
  return days;
}

/** 값의 화면 표기다: 만분의 일 % 정수를 소수 셋으로 반올림한다. */
export const percent = (rate: number) => `${(Math.round(rate / 10) / 1_000).toFixed(3)}%`;
