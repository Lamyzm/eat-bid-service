/**
 * @module 책임: 전체 기간 그림 아래 표의 줄 — 낙찰 건수, 하한과의 차이, 내 사업장마다 넣은 공고 수 — 을 해마다의 칸과 줄 끝 요약까지 만든다. 해마다 품목과 하한율이 달라질
 * 수 있어 낙찰률의 가운데 값은 내지 않고, 서로 견줄 수 있는 하한과의 차이만 낸다. 다른 사업장의 점은 수백 개가 낙찰을 가려 처음에는 끈다.
 */
import { medianOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { LOOKS, type PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { gapDigits, gapOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { formatCount } from '@/shared/lib/number-format';

import { OWN_GROUP, OWN_LINES, ownKey } from './past-lines';
import { lineShown, type PastView } from './past-view';
import {
  spanName,
  yearIndexOf,
  type OwnHistory,
  type WholeHistory,
  type WholeRound
} from './whole-history';

export interface WholeLine {
  readonly key: 'won' | 'gap' | 'mine' | typeof OWN_GROUP | `own-${string}`;
  readonly kind: 'value' | 'region' | 'group';
  readonly name: string;
  readonly look: PlotLook;
  readonly on: boolean;
  /** 해마다의 칸이다. */
  readonly cells: readonly string[];
  readonly sum: { readonly label: string; readonly value: string };
  /** 그 공고에 넣은 사업장과 값이다. 낙찰과 하한 줄에는 없다. */
  readonly bidsIn: ((auctionId: string) => readonly OwnBid[]) | null;
}

export interface OwnBid {
  readonly name: string;
  readonly rate: Rate;
}

const EMPTY = '–';
/** 하한부터 낙찰까지의 막대다. 줄 이름의 표지가 그림의 막대와 같은 색이다. */
const ROOM: PlotLook = { ...LOOKS.floor, shape: 'square', fill: 'fill-plot-room' };

export function wholeLines(
  { rounds, years, cut }: WholeHistory,
  own: readonly OwnHistory[],
  {
    businesses,
    standing,
    shown
  }: {
    readonly businesses: readonly OwnBusiness[];
    readonly standing: OwnBusiness | null;
    readonly shown: PastView['shown'];
  }
): readonly WholeLine[] {
  const byYear = years.map((_, index) => rounds.filter((round) => yearIndexOf(round) === index));
  const counted = (has: (round: WholeRound) => boolean) => ({
    cells: byYear.map((year) => countText(year.filter(has).length)),
    sum: { label: spanName({ cut }), value: formatCount(rounds.filter(has).length) }
  });
  const ofBusinesses = (entrants: readonly OwnBusiness[]) => {
    const books = entrants.flatMap(({ businessId, name }) => {
      const rates = own.find((each) => each.businessId === businessId)?.rates;
      return rates === undefined ? [] : [{ name, rates }];
    });
    return {
      ...counted(({ auctionId }) => books.some(({ rates }) => rates.has(auctionId))),
      bidsIn: (auctionId: string) =>
        books.flatMap(({ name, rates }) => {
          const rate = rates.get(auctionId) ?? null;
          return rate === null ? [] : [{ name, rate }];
        })
    };
  };
  const entered = (business: OwnBusiness) => {
    const rates = own.find(({ businessId }) => businessId === business.businessId)?.rates;
    return rates !== undefined && rounds.some(({ auctionId }) => rates.has(auctionId));
  };
  const others = businesses.filter(
    (business) => business.businessId !== standing?.businessId && entered(business)
  );
  const line = (
    key: WholeLine['key'],
    rest: Pick<WholeLine, 'kind' | 'name' | 'look' | 'cells' | 'sum'> & Partial<WholeLine>
  ): WholeLine => ({
    key,
    on: lineShown(shown, key, key === 'won' || key === 'gap' || key === 'mine'),
    bidsIn: null,
    ...rest
  });

  return [
    line('won', {
      kind: 'value',
      name: '실제 낙찰',
      look: LOOKS.won,
      ...counted(() => true)
    }),
    line('gap', {
      kind: 'region',
      name: '하한과의 차이',
      look: ROOM,
      cells: byYear.map((year) => middleGap(year) ?? EMPTY),
      sum: { label: '가운데', value: middleGap(rounds) ?? EMPTY }
    }),
    ...(standing !== null && entered(standing)
      ? [
          line('mine', {
            kind: 'value',
            name: standing.name,
            look: LOOKS.mine,
            ...ofBusinesses([standing])
          })
        ]
      : []),
    ...(others.length > OWN_LINES
      ? [
          line(OWN_GROUP, {
            kind: 'group',
            name: '다른 내 사업장',
            look: LOOKS.own,
            ...ofBusinesses(others)
          })
        ]
      : others.map((business) =>
          line(ownKey(business.supplierPartyId ?? business.businessId), {
            kind: 'value',
            name: business.name,
            look: LOOKS.own,
            ...ofBusinesses([business])
          })
        ))
  ];
}

/** 공고마다 하한과의 차이를 낸 뒤의 가운데 값이다. */
export function middleGapOf(rounds: readonly WholeRound[]): Rate | null {
  const middle = medianOf(
    rounds.flatMap(({ win, floor }) => (floor === null ? [] : [gapOf(win, floor).text]))
  );
  return middle === null ? null : { text: middle, at: Number(middle) };
}

function middleGap(rounds: readonly WholeRound[]): string | null {
  const middle = middleGapOf(rounds);
  return middle === null ? null : gapDigits(middle);
}

function countText(count: number): string {
  return count === 0 ? EMPTY : formatCount(count);
}
