import type { MyHomeRowWire } from '@eatbid/contracts/api/v2/me';
import { describe, expect, test } from 'bun:test';

import { figures, openedRow } from '@/app/(workspace)/home/__fixtures__/home';
import { newResultsOf, newResultsOfDay, newResultsOfMonth } from './new-results';

const published = (auctionId: string, openedAt: string, publishedAt: string | null) =>
  openedRow({ auctionId, openedAt, state: { publishedAt } });

/** 지난달 하나, 이번 달 둘(같은 날)이 마지막 확인 뒤에 나왔다. */
const late = [
  published('1', '2026-10-30T01:00:00Z', '2026-11-22T10:00:00Z'),
  published('2', '2026-11-20T01:00:00Z', '2026-11-22T11:00:00Z'),
  published('3', '2026-11-20T02:00:00Z', '2026-11-23T01:30:00Z')
];

const home = (rows: readonly MyHomeRowWire[], total: number, monthRows = rows) =>
  ({
    situation: {
      kind: 'new-results',
      total,
      latestPublishedAt: '2026-11-23T01:30:00Z',
      seenThrough: '2026-11-22T09:00:00Z',
      rows
    },
    thisMonth: {
      kind: 'rows',
      month: '2026-11',
      figures: figures({}),
      days: [],
      total: monthRows.length,
      rows: monthRows
    }
  }) as unknown as Parameters<typeof newResultsOf>[0];

describe('새 결과', () => {
  test('확인한 시각은 계정에 하나라 사업장을 좁혀 보면 새 결과를 말하지 않는다', () => {
    expect(newResultsOf(home(late, 3), [], null)?.count).toBe(3);
    expect(newResultsOf(home(late, 3), ['1'], null)).toBeNull();
    expect(newResultsOf(home([], 0), [], null)).toBeNull();
    expect(
      newResultsOf({ ...home(late, 3), situation: { kind: 'opening-day' } }, [], null)
    ).toBeNull();
  });

  test('마지막 확인 뒤에 나온 결과만 새 결과다. 같은 초 안의 앞뒤도 나눈다', () => {
    const at = (publishedAt: string | null) =>
      newResultsOf(
        home([published('9', '2026-11-20T01:00:00Z', publishedAt)], 1),
        [],
        null
      )?.auctionIds.has('9');
    expect(at('2026-11-22T09:00:00.000001Z')).toBe(true);
    expect(at('2026-11-22T09:00:00Z')).toBe(false);
    expect(at(null)).toBe(false);
  });

  test('개찰 날과 달마다 몇 건인지 센다', () => {
    const fresh = newResultsOf(home(late, 3), [], null);
    expect(newResultsOfDay(fresh, '2026-11-20')).toEqual({ count: 2 });
    expect(newResultsOfDay(fresh, '2026-11-21')).toBeNull();
    expect(newResultsOfMonth(fresh, '2026-10')).toEqual({ count: 1 });
  });

  test('응답이 다 싣지 못한 새 결과가 있으면 날마다의 수를 말하지 않는다', () => {
    const fresh = newResultsOf(home(late, 30), [], null);
    expect(fresh?.count).toBe(30);
    expect(newResultsOfDay(fresh, '2026-11-20')).toEqual({ count: null });
  });

  test('확인했다고 저장한 뒤에 늦게 온 앞 응답은 저장한 시각으로 다시 센다', () => {
    expect(newResultsOf(home(late, 3), [], '2026-11-22T11:00:00Z')?.count).toBe(1);
    expect(newResultsOf(home(late, 3), [], '2026-11-23T01:30:00Z')).toBeNull();
    expect(newResultsOf(home(late, 3), [], '2026-11-22T08:00:00Z')?.count).toBe(3);
  });
});
