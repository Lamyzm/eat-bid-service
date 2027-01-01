import { describe, expect, test } from 'bun:test';

import { dayTitle, daysOfMonth, relativeDay, shiftMonth, timeText, weekdayOf } from './kst-text';

describe('홈의 KST 날짜와 시각 글', () => {
  test('시각은 한국 시각으로, 날짜는 요일과 함께 쓴다', () => {
    expect(timeText('2026-11-22T15:05:00Z')).toBe('00:05');
    expect(dayTitle('2027-01-01')).toBe('1월 1일 금요일');
    expect(weekdayOf('2024-02-29')).toBe(4);
    expect(timeText('2026-11-23T02:00:00Z')).toBe('11:00');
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
