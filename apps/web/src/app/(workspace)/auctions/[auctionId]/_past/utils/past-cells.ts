/**
 * @module 책임: 그림 아래 값 표의 칸과 줄 끝 요약을 글로 만든다. 품목이나 하한율이 다른 공고가 섞이면 낙찰률의 가운데 값은 뜻이 없어 비우고, 하한과 차이는 서로 견줄 수 있어
 * 남긴다.
 */
import { medianOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import {
  gapDigits,
  gapOf,
  rateDigits,
  rateOf
} from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import type { PastLine } from './past-lines';
import { valueText } from './past-tags';

export interface PastCell {
  readonly text: string;
  readonly tone: 'won' | 'low' | 'none' | 'plain';
  /** 비교에서만 값 옆에 붙는 등수다. */
  readonly place: string | null;
}

export interface PastSum {
  readonly label: string;
  readonly value: string;
  /** 낙찰 건수의 분모다. 가운데 값에는 없다. */
  readonly of: number | null;
}

const EMPTY: PastCell = { text: '–', tone: 'none', place: null };

export function cellOf(
  line: PastLine,
  round: Round,
  { offset, places }: { readonly offset: boolean; readonly places: boolean }
): PastCell {
  if (line.kind === 'crowd') return { text: `${round.bidderCount}곳`, tone: 'plain', place: null };
  if (line.kind === 'group') {
    const bids = (line.parties ?? []).filter((party) => pointOf(round, party) !== null).length;
    if (bids === 0) return EMPTY;
    const won = round.win?.party != null && line.parties?.includes(round.win.party);
    return { text: `${bids}곳`, tone: won ? 'won' : 'plain', place: null };
  }
  const rate = line.rateOf(round);
  if (rate === null) return EMPTY;
  const place = line.placeOf(round);
  const won = line.wonIn(round);
  return {
    text: valueText(rate, round, offset && line.kind !== 'floor'),
    tone: won ? 'won' : place === 0 ? 'low' : 'plain',
    place: places && !won && place !== null && place > 0 ? `${place}등` : null
  };
}

/** 품목이나 하한율이 다른 공고가 섞였다. */
function isMixed(rounds: readonly Round[]): boolean {
  return new Set(rounds.map(({ cohort }) => cohort)).size > 1;
}

/** 하한율이 섞이면 공고마다 하한율을 적는다. */
export function hasMixedFloor(rounds: readonly Round[]): boolean {
  return new Set(rounds.map(({ floorRate }) => floorRate)).size > 1;
}

export function sumOf(line: PastLine, rounds: readonly Round[], offset: boolean): PastSum | null {
  if (line.kind === 'group') {
    const parties = line.parties ?? [];
    const bid = rounds.filter((round) => parties.some((party) => pointOf(round, party) !== null));
    const won = rounds.filter(({ win }) => win?.party != null && parties.includes(win.party));
    return { label: '낙찰', value: String(won.length), of: bid.length };
  }
  if (line.counted) {
    const bid = rounds.filter((round) => line.rateOf(round) !== null);
    if (bid.length === 0) return null;
    const won = bid.filter(line.wonIn);
    return { label: '낙찰', value: String(won.length), of: bid.length };
  }
  if (line.key !== 'won' && line.key !== 'floor') return null;
  const gaps = offset && line.key === 'won';
  if (isMixed(rounds) && !gaps) return null;
  const middle = medianOf(
    rounds.flatMap((round) => {
      const rate = line.rateOf(round);
      if (rate === null) return [];
      if (!gaps) return [rate.text];
      return round.floor === null ? [] : [gapOf(rate, round.floor).text];
    })
  );
  if (middle === null) return null;
  return {
    label: '가운데',
    value: gaps ? gapDigits(rateOf(middle)) : rateDigits(rateOf(middle)),
    of: null
  };
}
