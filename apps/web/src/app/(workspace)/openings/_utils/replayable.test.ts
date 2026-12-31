import { describe, expect, test } from 'bun:test';

import type { OpeningDayAuctionWire } from '@/api/opening-days';

import { awarded, notice, openingDay } from '../__fixtures__/opening-day';
import { dayView } from './day-view';
import { openingNotices } from './opening-notice';
import { isReplayable, replayItems } from './replayable';

const points = (value: string) => ({ value, unit: 'percentage-points' as const });
const unknown = (auctionId: string): OpeningDayAuctionWire => {
  const { award: _, ...facts } = awarded(auctionId);
  return { ...facts, state: 'unknown' };
};
const replayable = (auction: OpeningDayAuctionWire) =>
  isReplayable(openingNotices(openingDay([auction]))[0]!);

describe('다시 볼 수 있는 공고', () => {
  test('낙찰이 정해진 공고와 낙찰 표시만 없는 공고를 연다', () => {
    expect(replayable(awarded('1'))).toBe(true);
    expect(replayable(unknown('2'))).toBe(true);
  });

  test('개찰 전, 명단 나오기 전, 유찰 공고는 열지 않는다', () => {
    for (const state of ['scheduled', 'roster-pending', 'failed'] as const)
      expect(replayable(notice('3', state))).toBe(false);
  });

  test('하한율이 다른 공고는 눈금에 들 때만 연다', () => {
    const other = (rate: string, floor: string | null) =>
      awarded('4', {
        floorRate: points(rate),
        floorBaseRate: floor === null ? null : points(floor)
      });
    expect(replayable(other('84.245', '84.6000'))).toBe(true);
    expect(replayable(other('60.000', '60.1000'))).toBe(false);
    expect(replayable(other('84.245', '90.0000'))).toBe(false);
    expect(replayable(other('84.245', null))).toBe(false);
  });
});

test('앞뒤 공고는 그림의 왼쪽부터이고, 그림에 없는 결과는 맨 뒤다', () => {
  const day = openingDay([
    unknown('1'),
    awarded('2', { floorBaseRate: points('90.3000') }),
    notice('3', 'failed'),
    awarded('4', { floorBaseRate: points('89.9000') })
  ]);
  const view = dayView(openingNotices(day), new Map(), { sido: null, who: 'all', sort: 'floor' });
  expect(replayItems(view).map((item) => item.notice.auctionId)).toEqual(['4', '2', '1']);
});
