import { describe, expect, test } from 'bun:test';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import {
  dayTitle,
  daysOfMonth,
  leftMinutesText,
  leftSecondsText,
  nowTitle,
  relativeDay,
  shiftMonth,
  timeText,
  weekdayOf
} from './kst-text';

const MINUTE = 60_000;

describe('홈의 KST 날짜와 시각 글', () => {
  test('UTC 자정 앞뒤에서도 한국 날짜와 요일을 쓴다', () => {
    expect(nowTitle(instantMilliseconds('2026-11-22T15:05:00Z'))).toBe('11월 23일 월요일 00:05');
    expect(dayTitle('2027-01-01')).toBe('1월 1일 금요일');
    expect(weekdayOf('2024-02-29')).toBe(4);
    expect(timeText('2026-11-23T02:00:00Z')).toBe('11:00');
  });

  test('남은 분은 올리고 한 시간이 넘으면 시간을 함께 쓴다', () => {
    expect(leftMinutesText(17 * MINUTE + 1)).toBe('18분');
    expect(leftMinutesText(1)).toBe('1분');
    expect(leftMinutesText(60 * MINUTE)).toBe('1시간');
    expect(leftMinutesText(125 * MINUTE)).toBe('2시간 5분');
  });

  test('남은 초는 두 자리로 맞춘다', () => {
    expect(leftSecondsText(17 * MINUTE + 9_000)).toBe('17분 09초');
    expect(leftSecondsText(-5)).toBe('0분 00초');
    expect(leftSecondsText(61 * MINUTE)).toBe('1시간 1분 00초');
  });

  test('오늘·내일을 먼저 쓰고 그 뒤는 날짜를 쓴다', () => {
    expect(relativeDay('2026-12-01', '2026-11-30')).toBe('내일');
    expect(relativeDay('2026-11-30', '2026-11-30')).toBe('오늘');
    expect(relativeDay('2026-12-03', '2026-11-30')).toBe('3일');
  });

  test('달을 옮기면 해가 바뀌고 달마다 날 수가 맞다', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(daysOfMonth('2028-02')).toHaveLength(29);
    expect(daysOfMonth('2026-12').at(-1)).toBe('2026-12-31');
  });
});
