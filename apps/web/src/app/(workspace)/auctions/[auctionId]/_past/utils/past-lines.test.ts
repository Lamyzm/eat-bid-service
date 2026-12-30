import { describe, expect, test } from 'bun:test';

import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';

import { pastLines } from './past-lines';
import { faceSeries, seriesTitle } from './past-series';
import type { PastView } from './past-view';

const ROUNDS = [
  roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900' }),
  roundOf('2', '2026-12-10T02:00:00Z', { 91: '88.700' })
];
const models = { k2: '88.400', v6: '88.300', b0: '88.200' };
const VIEW = { mode: 'trend', shown: {}, added: [] } as unknown as PastView;

const linesOf = (values: EatbidValues) =>
  pastLines({ rounds: ROUNDS, businesses: [], standing: STANDING, values, region: null }, VIEW);
const eatbidLines = (values: EatbidValues) =>
  linesOf(values)
    .filter(({ key }) => key === 'eatbid' || key.startsWith('model-'))
    .map((line) => ({ title: seriesTitle(line), on: line.on }));

describe('지난 낙찰의 eatbid 줄', () => {
  test('두 달 모두 K2와 같으면 추천과 K2가 한 줄이고 그 줄만 처음부터 켜진다', () => {
    const values = valuesOf(
      [
        { auctionId: '1', month: '2026-09', replay: '88.400', models },
        { auctionId: '2', month: '2026-12', replay: '88.400', won: true, models }
      ],
      { '2026-09': 'k2', '2026-12': 'k2' },
      'k2'
    );
    expect(eatbidLines(values)).toEqual([
      { title: 'eatbid 추천 K2', on: true },
      { title: 'eatbid V6', on: false },
      { title: 'eatbid B0', on: false }
    ]);
    const recommended = linesOf(values).find(({ key }) => key === 'eatbid');
    expect(ROUNDS.map((round) => recommended?.wonIn(round))).toEqual([false, true]);
  });

  test('달마다 다르면 방식 셋이 따로 서고, 값표는 그 달의 방식을 말한다', () => {
    const values = valuesOf(
      [
        { auctionId: '1', month: '2026-09', replay: '88.300', models },
        { auctionId: '2', month: '2026-12', replay: '88.400', models }
      ],
      { '2026-09': 'v6', '2026-12': 'k2' }
    );
    expect(eatbidLines(values).map(({ title }) => title)).toEqual([
      'eatbid 추천',
      'eatbid K2',
      'eatbid V6',
      'eatbid B0'
    ]);
    const recommended = linesOf(values).find(({ key }) => key === 'eatbid');
    expect(ROUNDS.map((round) => recommended?.tagOf(round))).toEqual([
      'eatbid 추천 V6',
      'eatbid 추천 K2'
    ]);
  });

  test('나눈 값은 방식의 값과 다른 줄이고, 줄의 값은 서버가 추천으로 준 값이다', () => {
    const values = valuesOf(
      [
        { auctionId: '1', month: '2026-09', replay: '88.451', models },
        { auctionId: '2', month: '2026-12', replay: '88.452', models }
      ],
      { '2026-09': null, '2026-12': null }
    );
    expect(eatbidLines(values)).toHaveLength(4);
    const recommended = linesOf(values).find(({ key }) => key === 'eatbid');
    expect(ROUNDS.map((round) => recommended?.rateOf(round)?.text)).toEqual(['88.451', '88.452']);
    expect(ROUNDS.map((round) => recommended?.tagOf(round))).toEqual([
      'eatbid 추천',
      'eatbid 추천'
    ]);
  });
});

describe('접힌 지난 낙찰의 범례', () => {
  test('추천 줄은 하나이고 합친 방식을 이름에 붙인다', () => {
    const values = valuesOf(
      [{ auctionId: '2', month: '2026-12', replay: '88.400', models }],
      { '2026-12': 'k2' },
      'k2'
    );
    expect(faceSeries(ROUNDS, STANDING, values).map(seriesTitle)).toEqual([
      '가나푸드',
      '실제 낙찰',
      'eatbid 추천 K2'
    ]);
  });
});
