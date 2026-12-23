import { myHomeV2ResponseSchema } from '@eatbid/contracts/api/v2/me';
import { describe, expect, test } from 'bun:test';

import { homeResponse, openedRow, value, waitingRow } from '../__fixtures__/home';
import {
  byResultThenTime,
  compareInstants,
  openedNoticesOfHome,
  waitingNoticesOfHome
} from './notices';

const own = (rate: string | null) => ({
  own: rate === null ? null : { value: value(rate), belowFloor: false, won: false }
});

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

  test('같은 eatbid 값은 하나로 줄이고 값이 없는 줄은 뺀다', () => {
    const [notice] = openedNoticesOfHome([
      openedRow({ businessId: '1' }),
      openedRow({ businessId: '2' }),
      openedRow({
        businessId: '3',
        state: { replay: { state: 'none', reason: 'not-computed' } }
      })
    ]);
    expect(notice?.eatbidRates).toEqual(['89.4000']);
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
      openedRow({ auctionId: '4', state: { result: 'roster-pending' } })
    ]);
    expect(notices.toSorted(byResultThenTime).map((notice) => notice.auctionId)).toEqual([
      '3',
      '2',
      '1',
      '4'
    ]);
  });

  test('시각은 마이크로초까지 견주고 소수가 없는 글과도 견준다', () => {
    expect(compareInstants('2026-11-23T01:00:00.000001Z', '2026-11-23T01:00:00Z')).toBe(1);
    expect(compareInstants('2026-11-23T01:00:00Z', '2026-11-23T01:00:00.000Z')).toBe(0);
    expect(compareInstants('2026-11-23T01:00:00.1Z', '2026-11-23T01:00:00.12Z')).toBe(-1);
  });
});
