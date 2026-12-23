import { myHomeV2ResponseSchema } from '@eatbid/contracts/api/v2/me';
import { describe, expect, test } from 'bun:test';

import { homeResponse, openedRow, value, waitingRow } from '../__fixtures__/home';
import {
  byResultThenTime,
  eatbidOf,
  openedNoticesOfHome,
  shownBidOf,
  waitingNoticesOfHome
} from './notices';

const own = (rate: string | null) => ({
  own: rate === null ? null : { value: value(rate), belowFloor: false, won: false }
});

const bidsWith = (...rates: readonly (string | null)[]) =>
  rates.map((eatbidRate, index) => ({
    businessId: String(index),
    rate: null,
    result: 'above-floor' as const,
    eatbidRate
  }));

describe('공고×사업장 줄을 공고로 묶음', () => {
  test('시험 자료는 홈 계약을 지킨다', () => {
    const response = homeResponse({
      openingDay: {
        kind: 'rows',
        day: '2026-11-23',
        today: true,
        auctionCount: 2,
        resulted: 1,
        rosterPending: 0,
        beforeOpening: 1,
        hours: [{ hour: 10, auctionCount: 2, resulted: 1, rosterPending: 0, beforeOpening: 1 }],
        next: { openedAt: '2026-11-23T02:00:00Z', day: '2026-11-23', auctionCount: 1 },
        rows: [openedRow({}), waitingRow({ auctionId: '101' })]
      }
    });
    expect(myHomeV2ResponseSchema.safeParse(response).error).toBeUndefined();
  });

  test('두 사업장이 넣은 공고는 하나이고 결과는 더 좋은 쪽이다', () => {
    const notices = openedNoticesOfHome([
      openedRow({ businessId: '1', state: { result: 'below-floor' } }),
      openedRow({
        businessId: '2',
        state: {
          result: 'won',
          own: { value: value('89.5000'), belowFloor: false, won: true }
        }
      })
    ]);
    expect(notices).toHaveLength(1);
    expect(notices[0]?.result).toBe('won');
  });

  test('사업장 값은 낮은 값부터이고 값을 모르는 사업장이 끝에 선다', () => {
    const [notice] = openedNoticesOfHome([
      openedRow({ businessId: '1', state: own(null) }),
      openedRow({ businessId: '2', state: own('100.1000') }),
      openedRow({ businessId: '3', state: own('90.2000') })
    ]);
    // 글로 견주면 100.1000이 90.2000보다 앞선다.
    expect(notice?.bids.map((bid) => bid.businessId)).toEqual(['3', '2', '1']);
  });

  test('eatbid 값은 그 사업장이 넣은 값과 짝으로 남고, 값이 없던 사업장은 비워 둔다', () => {
    const [notice] = openedNoticesOfHome([
      openedRow({ businessId: '1', state: own('90.3000') }),
      openedRow({
        businessId: '2',
        state: {
          ...own('90.1000'),
          replay: {
            state: 'value',
            value: value('89.7000'),
            modelId: 'k2',
            won: false,
            inSample: false
          }
        }
      }),
      openedRow({
        businessId: '3',
        state: { ...own('90.2000'), replay: { state: 'none', reason: 'not-computed' } }
      })
    ]);
    expect(notice?.bids).toEqual([
      { businessId: '2', rate: '90.1000', result: 'above-floor', eatbidRate: '89.7000' },
      { businessId: '3', rate: '90.2000', result: 'above-floor', eatbidRate: null },
      { businessId: '1', rate: '90.3000', result: 'above-floor', eatbidRate: '89.4000' }
    ]);
  });

  test('eatbid 값은 사업장마다 같으면 한 번, 다르거나 빠진 곳이 있으면 사업장마다 말한다', () => {
    expect(eatbidOf(bidsWith('89.7000', '89.7000'))).toEqual({ kind: 'one', rate: '89.7000' });
    expect(eatbidOf(bidsWith('89.7000', '89.8000')).kind).toBe('each');
    expect(eatbidOf(bidsWith('89.7000', null)).kind).toBe('each');
    expect(eatbidOf(bidsWith(null, null)).kind).toBe('none');
  });

  test('접은 줄의 내 값은 결과 표지와 같은 결과를 받은 사업장 가운데 낙찰값에 가장 가까운 값이다', () => {
    const shown = (...states: readonly Parameters<typeof openedRow>[0]['state'][]) => {
      const [notice] = openedNoticesOfHome(
        states.map((state, index) => openedRow({ businessId: String(index + 1), state }))
      );
      return notice && shownBidOf(notice)?.businessId;
    };
    const outcome = { state: 'awarded', winning: value('89.5000') } as const;
    // 하한미달인 1이 낙찰값에 더 가깝지만 표지는 `하한 위`다.
    expect(
      shown(
        { ...own('89.4000'), outcome, result: 'below-floor' },
        { ...own('91.0000'), outcome },
        { ...own('90.2000'), outcome }
      )
    ).toBe('3');
    expect(
      shown({ ...own('89.6000'), outcome }, { ...own('89.5000'), outcome, result: 'won' })
    ).toBe('2');
    // 낙찰받은 2의 값을 모르면 떨어진 1의 값을 `낙찰` 옆에 대신 쓰지 않는다.
    expect(shown({ ...own('89.6000'), outcome }, { ...own(null), outcome, result: 'won' })).toBe(
      '2'
    );
  });

  test('낙찰값을 모르면 가장 낮은 내 값을, 넣은 값을 하나도 모르면 첫 사업장을 보인다', () => {
    const pending = { result: 'roster-pending', outcome: { state: 'undetermined' } } as const;
    const shown = (...rates: readonly (string | null)[]) => {
      const [notice] = openedNoticesOfHome(
        rates.map((rate, index) =>
          openedRow({ businessId: String(index + 1), state: { ...own(rate), ...pending } })
        )
      );
      return notice && shownBidOf(notice)?.businessId;
    };
    expect(shown('91.0000', '88.1310', null)).toBe('2');
    expect(shown(null)).toBe('1');
  });

  test('개찰한 줄이 하나라도 있는 공고는 기다리는 공고로 세지 않는다', () => {
    const rows = [
      openedRow({ auctionId: '100', businessId: '1' }),
      waitingRow({ auctionId: '100', businessId: '2' }),
      waitingRow({ auctionId: '101', businessId: '1' }),
      waitingRow({ auctionId: '101', businessId: '2', state: { submitted: value('88.6400') } })
    ];
    const waiting = waitingNoticesOfHome(rows);
    expect(waiting.map((notice) => notice.auctionId)).toEqual(['101']);
    expect(waiting[0]?.bids.map((bid) => bid.rate)).toEqual(['88.6400', '90.5310']);
    expect(waiting[0]?.bidderCount).toBe(55);
  });

  test('좋은 결과부터, 같은 결과면 이른 개찰부터 선다', () => {
    const notices = openedNoticesOfHome([
      openedRow({ auctionId: '1', state: { result: 'below-floor' } }),
      openedRow({ auctionId: '2', openedAt: '2026-11-23T02:00:00Z', state: { result: 'won' } }),
      openedRow({ auctionId: '3', openedAt: '2026-11-23T01:00:00Z', state: { result: 'won' } }),
      openedRow({ auctionId: '4', state: { result: 'unknown' } }),
      openedRow({ auctionId: '5', state: { result: 'roster-pending' } })
    ]);
    expect(notices.toSorted(byResultThenTime).map((notice) => notice.auctionId)).toEqual([
      '3',
      '2',
      '1',
      '5',
      '4'
    ]);
  });
});
