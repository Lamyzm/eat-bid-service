import { describe, expect, test } from 'bun:test';

import { NO_VALUES } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { cellOf, hasMixedFloor, sumOf } from './past-cells';
import { pastLines, type PastLine } from './past-lines';
import type { PastView } from './past-view';

const roundOf = (cohort: string, floorRate: string, win: string) =>
  ({
    cohort,
    floorRate,
    floor: rateOf('88.0'),
    win: { party: 'a', name: '가', rate: rateOf(win) }
  }) as Round;
const won = {
  key: 'won',
  kind: 'value',
  countedIn: () => false,
  rateOf: (round: Round) => round.win?.rate ?? null
} as unknown as PastLine;

test('낙찰하지 못한 1등은 낙찰로 칠하거나 세지 않는다', () => {
  const rounds = [
    {
      ...roundOf('육류|90', '90', '88.4'),
      win: { party: 'c', name: '다', rate: rateOf('88.4') },
      points: [
        { party: 'b', rate: rateOf('88.2') },
        { party: 'c', rate: rateOf('88.4') }
      ]
    } as Round
  ];
  const lines = pastLines(
    {
      rounds,
      now: null,
      businesses: [],
      standing: { businessId: '1', name: '우리', supplierPartyId: 'b' } as unknown as OwnBusiness,
      values: NO_VALUES,
      region: null
    },
    { mode: 'compare', shown: {}, added: [] } as unknown as PastView
  );
  const mine = lines.find(({ key }) => key === 'mine');
  if (mine === undefined || rounds[0] === undefined) throw new Error('내 줄이 없다');
  expect(cellOf(mine, rounds[0], { offset: false, places: true })).toEqual({
    text: '88.200',
    tone: 'plain',
    place: '1등'
  });
  expect(sumOf(mine, rounds, false)).toEqual({ label: '낙찰', value: '0', of: 1 });
});

test('지역 낙찰을 읽는 동안에도 줄의 자리를 세우고 칸은 비워 두며, 다 읽은 뒤에 값이 없는 칸만 없다고 적는다', () => {
  const round = roundOf('육류|90', '90', '88.2');
  const regionText = (waiting: boolean) => {
    const line = pastLines(
      {
        rounds: [round],
        now: null,
        businesses: [],
        standing: null,
        values: NO_VALUES,
        region: { name: '경남 육류 낙찰', waiting, of: () => null }
      },
      { mode: 'time', shown: {}, added: [] } as unknown as PastView
    ).find(({ key }) => key === 'region');
    return line && cellOf(line, round, { offset: false, places: false }).text;
  };
  expect([regionText(true), regionText(false)]).toEqual(['', '–']);
});

describe('지난 낙찰 표의 줄 끝 요약', () => {
  const beef = [roundOf('육류|90', '90', '88.2'), roundOf('육류|90', '90', '88.6')];
  const mixed = [...beef, roundOf('김치류|90', '90', '89.9')];

  test('품목과 하한율이 같은 공고끼리만 낙찰률의 가운데 값을 낸다', () => {
    expect(sumOf(won, beef, false)?.value).toBe('88.400');
    expect(sumOf(won, mixed, false)).toBeNull();
  });

  test('하한과 차이는 품목이 섞여도 견줄 수 있어 남는다', () => {
    expect(sumOf(won, mixed, true)?.value).toBe('+0.600');
  });

  test('하한율을 따로 적을지는 품목이 아니라 하한율로만 정한다', () => {
    expect(hasMixedFloor(mixed)).toBe(false);
    expect(hasMixedFloor([...beef, roundOf('육류|88', '88', '86.5')])).toBe(true);
  });
});
