import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import {
  enableCommandOf,
  extendCommandOf,
  initialPassPeriod,
  passTermExpiry,
  type PassFormValues
} from './pass-form';

const base = { now: Temporal.Instant.from('2026-12-12T03:00:00Z'), liveEndsAt: null };
const filled: PassFormValues = {
  term: { period: '1', until: null },
  reason: 'payment',
  payerName: '  홍길동 ',
  memo: '   ',
  slots: null
};
const until = Temporal.PlainDate.from('2027-02-01');

describe('연장 폼 값', () => {
  test('기간과 사유가 있으면 입금자는 다듬고 빈 메모는 빼서 명령을 만든다', () => {
    expect(extendCommandOf(filled)).toEqual({
      length: { kind: 'months', months: 1 },
      reason: 'payment',
      payerName: '홍길동'
    });
  });

  test('사유가 없거나 직접인데 날을 고르지 않았으면 명령이 없다', () => {
    expect(extendCommandOf({ ...filled, reason: null })).toBeNull();
    expect(extendCommandOf({ ...filled, term: { period: 'until', until: null } })).toBeNull();
  });

  test('직접 고른 만료일은 그날까지의 명령이다', () => {
    const command = extendCommandOf({ ...filled, term: { period: 'until', until } });
    expect(command?.length).toEqual({ kind: 'until', expiresOn: '2027-02-01' });
  });
});

describe('계정 켜기 폼 값', () => {
  test('사업장 칸 수를 이용 기간과 한 명령으로 보낸다', () => {
    expect(enableCommandOf({ ...filled, slots: 3 })).toMatchObject({
      length: { kind: 'months', months: 1 },
      businessSlots: 3
    });
  });

  test('칸 수를 비우면 명령이 없다', () => {
    expect(enableCommandOf(filled)).toBeNull();
  });
});

describe('기간 칩', () => {
  test('지난번 기간이 칩 하나와 같으면 그 칩을, 아니면 3달을 고른 채 시작한다', () => {
    expect([6, 2, null].map(initialPassPeriod)).toEqual(['6', '3', '3']);
  });

  test('새 만료일은 살아 있는 끝이 있으면 그 끝부터, 없으면 오늘부터 센다', () => {
    const term = { period: '3', until: null } as const;
    expect(passTermExpiry(term, base)?.toString()).toBe('2027-03-11');
    expect(passTermExpiry(term, { ...base, liveEndsAt: '2027-01-31T15:00:00Z' })?.toString()).toBe(
      '2027-04-30'
    );
    expect(passTermExpiry({ period: 'until', until: null }, base)).toBeNull();
  });
});
