import { describe, expect, test } from 'bun:test';

import { monthStrip } from './month-strip';

const month = (name: string, compared: number) => ({
  month: name,
  figures: { compared, won: Math.min(compared, 1), replayWon: Math.min(compared, 2) }
});

describe('달마다 막대에 세우는 달', () => {
  test('한 해를 보면 비교한 공고가 없는 달도 자리를 지키고 막대만 비운다', () => {
    const strip = monthStrip(
      { months: [month('2025-01', 0), month('2025-02', 4)], figures: { compared: 4 } },
      'year'
    );
    expect(strip.pairs.map(({ label, counted }) => [label, counted?.compared])).toEqual([
      ['1월', undefined],
      ['2월', 4]
    ]);
    expect(strip).toMatchObject({ years: [], isCut: false });
  });

  test('전체를 보면 처음 비교한 달부터 세우고 어느 해의 달인지 함께 준다', () => {
    const strip = monthStrip(
      {
        months: [
          month('2025-10', 0),
          month('2025-11', 3),
          month('2025-12', 0),
          month('2026-01', 5)
        ],
        figures: { compared: 8 }
      },
      'all'
    );
    expect(strip.pairs.map(({ month: name }) => name)).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(strip.years).toEqual([
      { year: '2025', months: 2 },
      { year: '2026', months: 1 }
    ]);
  });

  test('응답에 실리지 않은 앞쪽 달이 있으면 막대의 합이 기간 전체가 아니라고 알린다', () => {
    const strip = monthStrip({ months: [month('2026-01', 5)], figures: { compared: 9 } }, 'all');
    expect(strip.isCut).toBe(true);
  });
});
