import { describe, expect, test } from 'bun:test';

import { notice } from '@/app/(workspace)/work/__fixtures__/notices';
import type { NoticeOwn } from '@/app/(workspace)/work/_utils/notice-own';
import { enteredTally, nextClosing } from './present-phone-head';

const ownOf = (entered: boolean): NoticeOwn => ({
  kind: 'ready',
  lines: [
    {
      businessId: '301',
      name: '예시푸드',
      own: {
        entered: entered ? { percent: '89.804%', won: '5100868' } : null,
        offer: { kind: 'value', value: { percent: '89.804%', won: '5100868' } }
      }
    },
    {
      businessId: '302',
      name: '예시축산',
      own: { entered: null, offer: { kind: 'not-computed' } }
    }
  ]
});
const FAILED: NoticeOwn = { kind: 'failed', retry: () => {} };
const tallyOf = (
  owns: readonly NoticeOwn[],
  more: Partial<Parameters<typeof enteredTally>[1]> = {}
) => enteredTally(owns, { businessId: '301', hasMore: false, read: 'ready', ...more });

describe('좁은 창의 파란 칸(present-phone-head)', () => {
  test('고른 사업장이 넣은 공고만 센다', () => {
    const owns = [ownOf(true), ownOf(false), ownOf(true)];
    expect(tallyOf(owns)).toEqual({ kind: 'ready', count: 2, partial: null });
    expect(tallyOf(owns, { businessId: '302' })).toMatchObject({ count: 0 });
  });

  test('목록을 다 읽지 않았거나 값을 못 읽은 공고가 있으면 몇 건에서 세었는지 말한다', () => {
    expect(tallyOf([ownOf(true), ownOf(false)], { hasMore: true })).toMatchObject({
      count: 1,
      partial: { counted: 2, hasMore: true }
    });
    expect(tallyOf([ownOf(true), FAILED])).toMatchObject({
      count: 1,
      partial: { counted: 1, hasMore: false }
    });
  });

  test('넣은 기록이나 값을 못 읽었으면 0건이라고 하지 않는다', () => {
    expect(tallyOf([ownOf(false)], { read: 'failed' })).toEqual({ kind: 'unknown' });
    expect(tallyOf([FAILED])).toEqual({ kind: 'unknown' });
  });

  test('읽는 동안은 세지 않고, 셀 공고가 없으면 기다리지 않는다', () => {
    expect(tallyOf([ownOf(true), { kind: 'waiting' }])).toEqual({
      kind: 'pending',
      partial: null
    });
    expect(tallyOf([ownOf(true)], { read: 'pending', hasMore: true })).toEqual({
      kind: 'pending',
      partial: { counted: 1, hasMore: true }
    });
    expect(tallyOf([], { read: 'pending' })).toEqual({
      kind: 'ready',
      count: 0,
      partial: null
    });
  });

  test('가장 빠른 마감은 아직 마감하지 않은 첫 공고다', () => {
    const notices = [
      notice('1', { closesAt: '2026-12-24T00:30:00Z' } as never),
      notice('2', { closesAt: '2026-12-24T01:00:00Z' } as never)
    ];
    const now = Date.parse('2026-12-24T00:42:00Z');
    expect(nextClosing(notices, now)?.auctionAttemptId).toBe('2');
    expect(nextClosing(notices.slice(0, 1), now)).toBeNull();
  });
});
