import { describe, expect, test } from 'bun:test';

import { figures } from '@/app/(workspace)/home/__fixtures__/home';
import { dayBars, dayBarsText } from './day-bars';

const day = (date: string, entered: number, won: number) => ({
  day: `2026-11-${date}`,
  figures: figures({ entered, won, aboveFloor: entered - won })
});

describe('이번 달 칸의 날짜마다 낙찰 막대', () => {
  test('넣은 공고가 개찰된 날만 서고 낙찰이 없던 날은 0건으로 남는다', () => {
    const bars = dayBars([day('03', 4, 2), day('04', 0, 0), day('05', 3, 0), day('06', 9, 4)]);
    expect(bars.map(({ date, won, share }) => [date, won, share])).toEqual([
      [3, 2, 0.5],
      [5, 0, 0],
      [6, 4, 1]
    ]);
  });

  test('막대의 합은 날마다의 낙찰을 더한 수와 같다', () => {
    const days = [day('03', 4, 2), day('05', 3, 0), day('06', 9, 4)];
    expect(dayBars(days).reduce((sum, { won }) => sum + (won ?? 0), 0)).toBe(6);
  });

  test('명단을 기다리는 공고뿐인 날은 0건이라 하지 않는다', () => {
    const waiting = {
      day: '2026-11-09',
      figures: figures({ entered: 2, rosterPending: 2 })
    };
    expect(dayBars([day('03', 4, 0), waiting]).map(({ won }) => won)).toEqual([0, null]);
  });

  test('낙찰이 하나도 없는 달도 높이를 셀 수 있고 읽을 글은 없다', () => {
    const bars = dayBars([day('03', 4, 0)]);
    expect(bars[0]?.share).toBe(0);
    expect(dayBarsText(bars)).toBeNull();
  });

  test('읽기 도구에는 낙찰한 날만 말한다', () => {
    expect(dayBarsText(dayBars([day('03', 4, 2), day('05', 3, 0), day('09', 2, 1)]))).toBe(
      '3일 2건, 9일 1건'
    );
  });
});
