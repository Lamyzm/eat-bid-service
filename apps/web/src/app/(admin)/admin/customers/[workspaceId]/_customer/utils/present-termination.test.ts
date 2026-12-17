import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { AccountPass } from '@/api/operator';

import { terminationActionText, terminationMonthChoices } from './present-termination';

const now = Temporal.Instant.from('2026-12-12T03:00:00Z');
const today = Temporal.PlainDate.from('2026-12-12');
const passEnding = (endsAt: string) => ({ endsAt }) as unknown as AccountPass;

describe('해지 창의 셈', () => {
  test('마지막 만료일을 넘는 `N달 뒤`는 고르기에서 빠지고 살아 있는 기간이 없으면 하나도 없다', () => {
    expect(terminationMonthChoices([passEnding('2027-06-30T15:00:00Z')], now)).toEqual(['1', '3']);
    expect(terminationMonthChoices([passEnding('2027-01-31T15:00:00Z')], now)).toEqual(['1']);
    expect(terminationMonthChoices([], now)).toEqual([]);
  });

  test('단추 글은 고르기 전 `해지`, 즉시는 `즉시 해지`, 날짜를 고르기 전의 `날짜 고르기`도 `해지`다', () => {
    expect(terminationActionText({ choice: null, on: null }, now, today)).toBe('해지');
    expect(terminationActionText({ choice: 'now', on: null }, now, today)).toBe('즉시 해지');
    expect(terminationActionText({ choice: 'on', on: null }, now, today)).toBe('해지');
  });

  test('남는 만료일이 있으면 그 날로 해지한다고 말한다', () => {
    expect(terminationActionText({ choice: '1', on: null }, now, today)).toBe(
      '만료일 2027-01-11로 해지'
    );
    expect(
      terminationActionText({ choice: 'on', on: Temporal.PlainDate.from('2026-12-20') }, now, today)
    ).toBe('만료일 12-20로 해지');
  });
});
