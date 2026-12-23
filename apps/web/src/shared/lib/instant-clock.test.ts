import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import {
  compareInstants,
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays,
  kstMonthDayOf,
  kstMonthMiddleMilliseconds,
  kstMonthTextOf,
  kstTimeOf
} from './instant-clock';

describe('instant 글을 밀리초와 KST 날짜로 옮김', () => {
  test('Temporal과 같은 밀리초를 낸다', () => {
    for (const text of ['2026-11-23T02:00:00Z', '2024-02-29T23:59:59.5Z', '1999-12-31T15:00:00Z']) {
      expect(instantMilliseconds(text)).toBe(Temporal.Instant.from(text).epochMilliseconds);
    }
  });

  test('UTC 15시 뒤는 KST 다음 날이다', () => {
    expect(kstMonthDayOf(instantMilliseconds('2026-11-22T15:00:00Z'))).toBe('11월 23일');
    expect(kstMonthDayOf(instantMilliseconds('2026-12-31T14:59:59Z'))).toBe('12월 31일');
  });

  test('모양이 틀린 글은 던진다', () => {
    expect(() => instantMilliseconds('2026-11-23 02:00')).toThrow();
  });

  test('두 시각의 앞뒤는 소수 자리 수가 달라도 Temporal과 같다', () => {
    const texts = [
      '2026-11-22T09:00:00Z',
      '2026-11-22T09:00:00.000Z',
      '2026-11-22T09:00:00.000001Z',
      '2026-11-22T09:00:00.5Z',
      '2026-11-22T09:00:00.499999Z',
      '2026-11-22T09:00:00.05Z',
      '2026-11-22T09:00:01Z',
      '2025-12-31T23:59:59.999Z'
    ];
    for (const left of texts)
      for (const right of texts)
        expect(compareInstants(left, right)).toBe(Temporal.Instant.compare(left, right));
    expect(() => compareInstants('2026-11-22T09:00:00Z', '2026-11-22')).toThrow();
  });

  test('KST 달 가운데는 그 달 첫날과 다음 달 첫날 자정의 가운데다', () => {
    const start =
      Temporal.PlainDate.from('2026-02-01').toZonedDateTime('Asia/Seoul').epochMilliseconds;
    const next =
      Temporal.PlainDate.from('2026-03-01').toZonedDateTime('Asia/Seoul').epochMilliseconds;
    expect(kstMonthMiddleMilliseconds('2026-02')).toBe((start + next) / 2);
    expect(kstMonthDayOf(kstMonthMiddleMilliseconds('2026-12'))).toBe('12월 16일');
    expect(() => kstMonthMiddleMilliseconds('2026-13-01')).toThrow();
  });

  test('밀리초 시각의 KST 달 글은 해 바뀜과 1·2월도 맞다', () => {
    expect(kstMonthTextOf(instantMilliseconds('2026-12-31T15:00:00Z'))).toBe('2027-01');
    expect(kstMonthTextOf(instantMilliseconds('2024-02-29T03:00:00Z'))).toBe('2024-02');
    expect(kstMonthTextOf(kstMonthMiddleMilliseconds('2026-11'))).toBe('2026-11');
  });

  test('KST 날짜 글은 Temporal과 같은 날 수이고 되돌려도 같은 날이다', () => {
    const epoch = Temporal.PlainDate.from('1970-01-01');
    for (const date of ['1970-01-01', '2024-02-29', '2026-11-23', '2027-01-01']) {
      expect(kstDateDays(date)).toBe(epoch.until(date, { largestUnit: 'day' }).days);
      expect(kstDateTextOfDays(kstDateDays(date))).toBe(date);
    }
    expect(() => kstDateDays('2026-11')).toThrow();
  });

  test('밀리초 시각의 KST 날짜와 시·분은 자정을 넘기며 함께 바뀐다', () => {
    const before = instantMilliseconds('2026-11-22T14:59:59Z');
    const after = instantMilliseconds('2026-11-22T15:00:00Z');
    expect([kstDateTextOf(before), kstTimeOf(before)]).toEqual([
      '2026-11-22',
      { hour: 23, minute: 59 }
    ]);
    expect([kstDateTextOf(after), kstTimeOf(after)]).toEqual([
      '2026-11-23',
      { hour: 0, minute: 0 }
    ]);
  });
});
