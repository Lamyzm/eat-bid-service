import { describe, expect, test } from 'bun:test';
import type { OrganizationRoundsV1Response } from '@eatbid/contracts/api/v1/organizations';

import type { OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import { ownMarks, pastNotices } from './past-notices';

const rate = (value: string) => ({ rate: { value, unit: 'percentage-point' } });
const round = (auctionId: string, openedAt: string, over: object = {}) => ({
  auctionId,
  openedAt,
  floor: rate('89.100'),
  outcome: { state: 'awarded', winning: rate('89.804') },
  ...over
});
const response = (...rounds: readonly object[]) =>
  ({ rounds }) as unknown as OrganizationRoundsV1Response;

describe('지난 낙찰 그림의 자료(past-notices)', () => {
  test('응답의 차례와 상관없이 오래된 개찰부터 세운다', () => {
    const past = pastNotices(
      response(round('2', '2026-11-03T02:00:00Z'), round('1', '2026-10-01T02:00:00Z'))
    );
    expect(past.map(({ key, monthDay, win }) => [key, monthDay, win])).toEqual([
      ['1', '10월 1일', { text: '89.804', at: 89.804 }],
      ['2', '11월 3일', { text: '89.804', at: 89.804 }]
    ]);
  });

  test('하한이나 낙찰값을 모르는 공고는 찍지 않는다', () => {
    const past = pastNotices(
      response(
        round('1', '2026-10-01T02:00:00Z', { floor: null }),
        round('2', '2026-10-02T02:00:00Z', { outcome: { state: 'failed' } }),
        round('3', '2026-10-03T02:00:00Z', { outcome: { state: 'awarded', winning: null } })
      )
    );
    expect(past).toEqual([]);
  });

  test('넣은 사업장은 넣은 값을, 아니면 추천을 찍고 모르는 값은 찍지 않는다', () => {
    const offer = { kind: 'value', value: { percent: '90.012%', won: '1000' } } as const;
    const line = (businessId: string, own: OwnLine['own']): OwnLine => ({
      businessId,
      name: '예시푸드',
      own
    });
    const marks = ownMarks([
      line('1', { entered: { percent: '90.300%', won: '1003' }, offer }),
      line('2', { entered: null, offer }),
      line('3', { entered: { percent: null, won: null }, offer }),
      line('4', { entered: null, offer: { kind: 'not-computed' } })
    ]);
    expect(marks).toEqual([
      { key: '1', rate: { text: '90.300', at: 90.3 }, isOffer: false },
      { key: '2', rate: { text: '90.012', at: 90.012 }, isOffer: true }
    ]);
  });
});
