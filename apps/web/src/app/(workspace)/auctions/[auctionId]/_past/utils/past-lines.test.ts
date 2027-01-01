import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';

import { withReceived } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import { ownKey, pastLines } from './past-lines';
import { faceSeries } from './past-series';
import type { PastView } from './past-view';

const ROUNDS = [
  roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900' }),
  roundOf('2', '2026-12-10T02:00:00Z', { 91: '88.700' })
];
/** 고른 사업장이 넣은 적 없는 지난 공고다. */
const FRESH = [roundOf('3', '2026-11-10T02:00:00Z', {})];
const VALUES = valuesOf([
  { auctionId: '1', replay: '88.451' },
  { auctionId: '2', replay: '88.452', won: true }
]);
const VIEW = { mode: 'trend', shown: {}, added: [] } as unknown as PastView;

describe('지난 낙찰의 eatbid 줄', () => {
  test('추천 한 줄만 서고 처음부터 켜지며, 값과 낙찰 여부는 서버가 준 것이다', () => {
    const lines = pastLines(
      {
        rounds: ROUNDS,
        now: null,
        businesses: [],
        standing: STANDING,
        values: VALUES,
        region: null
      },
      VIEW
    ).filter(({ name }) => name.startsWith('eatbid'));
    expect(lines.map(({ name, on }) => ({ name, on }))).toEqual([
      { name: 'eatbid 추천', on: true }
    ]);
    const [recommended] = lines;
    expect(ROUNDS.map((round) => recommended?.rateOf(round)?.text)).toEqual(['88.451', '88.452']);
    expect(ROUNDS.map((round) => recommended?.wonIn(round))).toEqual([false, true]);
    expect(ROUNDS.map((round) => recommended?.tagOf(round))).toEqual(['추천', '추천']);
  });
});

describe('넣지 않은 이 공고에서 받은 추천', () => {
  const values = withReceived(valuesOf([{ auctionId: '1', replay: '88.451' }]), '2', {
    rate: rateOf('88.620'),
    amount: '886200.00'
  });
  const [recommended] = pastLines(
    { rounds: ROUNDS, now: null, businesses: [], standing: STANDING, values, region: null },
    VIEW
  ).filter(({ key }) => key === 'eatbid');
  const [, opened] = ROUNDS;

  test('그림에는 서지만 등수와 낙찰 건수에는 들지 않는다', () => {
    expect(ROUNDS.map((round) => recommended?.rateOf(round)?.text)).toEqual(['88.451', '88.620']);
    expect(ROUNDS.map((round) => recommended?.countedIn(round))).toEqual([true, false]);
    expect(opened && recommended?.placeOf(opened)).toBeNull();
    expect(opened && recommended?.wonIn(opened)).toBe(false);
  });
});

describe('다른 내 사업장의 줄', () => {
  const OTHER = { businessId: '2', name: '예시푸드', supplierPartyId: '92' } as typeof STANDING;
  const rounds = [roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900', 92: '88.950' })];
  const onOf = (now: Parameters<typeof pastLines>[0]['now'], shown: PastView['shown'] = {}) =>
    pastLines(
      {
        rounds,
        now,
        businesses: [STANDING, OTHER],
        standing: STANDING,
        values: VALUES,
        region: null
      },
      { ...VIEW, shown }
    ).find(({ name }) => name === OTHER.name)?.on;
  const nowWith = (kind: 'own' | 'eatbid') => ({
    mine: null,
    eatbid: null,
    others: [{ businessId: '2', party: '92', kind, rate: rateOf('88.700') }]
  });

  test('처음에는 꺼져 있고, 이번 공고에 넣은 값이 있으면 켜져 있다', () => {
    expect(onOf(null)).toBe(false);
    expect(onOf(nowWith('own'))).toBe(true);
  });

  test('사람이 끈 줄은 이번 공고에 넣은 값이 있어도 꺼져 있다', () => {
    expect(onOf(nowWith('own'), { [ownKey('92')]: false })).toBe(false);
  });

  test('추천만 있으면 추천 줄을 따르므로 켜지 않는다', () => {
    expect(onOf(nowWith('eatbid'))).toBe(false);
  });
});

describe('접힌 지난 낙찰의 범례', () => {
  test('사업장, 실제 낙찰, 추천의 차례로 하나씩 선다', () => {
    expect(
      faceSeries(ROUNDS, STANDING, VALUES, { now: null, isReading: false }).map(({ name }) => name)
    ).toEqual(['가나푸드', '실제 낙찰', 'eatbid 추천']);
  });

  test('이 학교에 넣은 적이 없어도 이번 공고에 값이 있으면 그 줄이 선다', () => {
    const namesOf = (now: Parameters<typeof faceSeries>[3]['now']) =>
      faceSeries(FRESH, STANDING, valuesOf([]), { now, isReading: false }).map(({ name }) => name);
    expect(namesOf(null)).toEqual(['실제 낙찰']);
    expect(namesOf({ mine: null, eatbid: rateOf('88.620') })).toEqual(['실제 낙찰', 'eatbid 추천']);
    expect(namesOf({ mine: rateOf('88.700'), eatbid: rateOf('88.620') })).toHaveLength(3);
  });

  test('추천을 읽는 동안에는 값이 없어도 추천 줄을 빼지 않는다', () => {
    const reading = { now: null, isReading: true };
    expect(faceSeries(FRESH, STANDING, valuesOf([]), reading).map(({ name }) => name)).toEqual([
      '실제 낙찰',
      'eatbid 추천'
    ]);
  });
});
