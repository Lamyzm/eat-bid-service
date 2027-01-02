import { describe, expect, test } from 'bun:test';

import { TODAY } from '../__fixtures__/notices';
import {
  dayName,
  isWeekend,
  kstDayOf,
  momentText,
  monthDay,
  nearName,
  shortDay,
  sinceText,
  timeText
} from './day-text';

describe('KST 날짜 글(day-text)', () => {
  test('오늘은 오늘, 다른 날은 요일을 붙이고 달이 바뀌면 달을 적는다', () => {
    expect(dayName(TODAY, TODAY)).toBe('오늘');
    expect(dayName('2026-12-28', TODAY)).toBe('28일 월요일');
    expect(shortDay('2027-01-04', TODAY)).toBe('1월 4일');
  });

  test('가까운 날은 오늘과 내일로 부르고 그 뒤는 요일로 부른다', () => {
    expect([TODAY, '2026-12-25', '2026-12-28'].map((day) => nearName(day, TODAY))).toEqual([
      '오늘',
      '내일',
      '월요일'
    ]);
    expect(monthDay('2027-01-04')).toBe('1월 4일');
  });

  test('UTC로 온 시각도 KST의 날과 시각으로 읽는다', () => {
    expect(kstDayOf('2026-12-23T15:30:00Z')).toBe('2026-12-24');
    expect(timeText('2026-12-23T15:30:00Z')).toBe('00:30');
    expect(momentText('2026-12-28T01:00:00Z', TODAY)).toBe('28일 10:00');
  });

  test('반영한 시각은 오늘이면 시각만, 어제와 그 앞은 날을 붙인다', () => {
    const asOf = '2026-12-24T01:00:00Z';
    expect(sinceText('2026-12-24T00:10:00Z', asOf)).toBe('09:10');
    expect(sinceText('2026-12-23T09:30:00Z', asOf)).toBe('어제 18:30');
    expect(sinceText('2026-12-21T09:30:00Z', asOf)).toBe('12월 21일 18:30');
  });
});

test('토요일과 일요일만 주말이다', () => {
  expect(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map(isWeekend)).toEqual([
    false,
    true,
    true,
    false
  ]);
});
