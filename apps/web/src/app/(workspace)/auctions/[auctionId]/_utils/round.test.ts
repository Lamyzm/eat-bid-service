import { describe, expect, test } from 'bun:test';

import { firmPlace } from '@/app/(workspace)/auctions/[auctionId]/_firms/utils/firm-rows';

import { bidRateOf, rateOf } from './rate';
import { placeOf, pointOf, type Round } from './round';

const point = (party: string, text: string) => ({ party, rate: rateOf(text) });
const roundOf = (change: Partial<Round>) =>
  ({
    floor: rateOf('88.0'),
    win: { party: 'b', name: '나', rate: rateOf('88.2') },
    points: [
      point('a', '87.9'),
      point('b', '88.2'),
      point('b', '88.3'),
      point('c', '88.4'),
      point('d', '88.4'),
      point('e', '88.9')
    ],
    ...change
  }) as Round;

describe('지난 공고의 등수', () => {
  test('한 업체가 두 번 적혔어도 한 곳으로 세고 가장 낮은 값을 그 업체의 값으로 본다', () => {
    const round = roundOf({});
    expect(pointOf(round, 'b')?.text).toBe('88.2');
    expect(placeOf(rateOf('88.4'), round, 'c')).toBe(2);
  });

  test('같은 값은 같은 등수이고 그다음 등수는 앞선 업체 수만큼 밀린다', () => {
    const round = roundOf({});
    expect(placeOf(rateOf('88.4'), round, 'd')).toBe(2);
    expect(placeOf(rateOf('88.9'), round, 'e')).toBe(4);
  });

  test('하한 아래는 0이고 하한이나 명단을 모르면 등수도 모른다', () => {
    expect(placeOf(rateOf('87.9'), roundOf({}), 'a')).toBe(0);
    expect(placeOf(rateOf('88.4'), roundOf({ floor: null }), 'c')).toBeNull();
    expect(placeOf(rateOf('88.4'), roundOf({ points: null }), 'c')).toBeNull();
  });

  test('%가 하한과 같아도 서버가 하한미달이라 한 투찰은 등수에서 빠진다', () => {
    const judged = (party: string, text: string, low: boolean) => ({
      party,
      rate: bidRateOf(text, low)
    });
    const round = roundOf({
      points: [judged('a', '88.0', true), judged('b', '88.0', false), judged('c', '88.4', false)]
    });
    expect(['a', 'b', 'c'].map((party) => firmPlace(round, party))).toEqual([
      { kind: 'low' },
      { kind: 'place', place: 1, won: true },
      { kind: 'place', place: 2, won: false }
    ]);
  });

  test('1등이 철회해 2등이 낙찰했으면 낙찰은 2등에게만 붙는다', () => {
    const round = roundOf({ win: { party: 'c', name: '다', rate: rateOf('88.4') } });
    expect(firmPlace(round, 'b')).toEqual({ kind: 'place', place: 1, won: false });
    expect(firmPlace(round, 'c')).toEqual({ kind: 'place', place: 2, won: true });
  });
});
