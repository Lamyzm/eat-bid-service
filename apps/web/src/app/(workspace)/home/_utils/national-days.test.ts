import { describe, expect, test } from 'bun:test';

import { comingDayName, pastDayName, sinceText } from './national-days';

const TODAY = '2026-11-23';

describe('전국 칸이 날을 부르는 말', () => {
  test('다가오는 날은 엿새 안이면 요일로, 더 멀면 날짜로 부른다', () => {
    expect(comingDayName(TODAY, TODAY)).toBe('오늘');
    expect(comingDayName('2026-11-24', TODAY)).toBe('내일');
    expect(comingDayName('2026-11-29', TODAY)).toBe('일요일');
    expect(comingDayName('2026-11-30', TODAY)).toBe('11월 30일');
  });

  test('지난 날은 어제, 지난 요일, 날짜 차례다', () => {
    expect(pastDayName('2026-11-22', TODAY)).toBe('어제');
    expect(pastDayName('2026-11-20', TODAY)).toBe('지난 금요일');
    expect(pastDayName('2026-11-16', TODAY)).toBe('11월 16일');
  });

  test('반영 시각은 KST로 오늘이면 시각만 쓴다', () => {
    expect(sinceText('2026-11-22T15:05:00Z', '2026-11-23T01:42:00Z')).toBe('00:05');
    expect(sinceText('2026-11-22T14:55:00Z', '2026-11-23T01:42:00Z')).toBe('어제 23:55');
  });
});
