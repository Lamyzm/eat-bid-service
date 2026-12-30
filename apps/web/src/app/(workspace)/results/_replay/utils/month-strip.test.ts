import { describe, expect, test } from 'bun:test';

import { monthStrip } from './month-strip';

const month = (name: string, compared: number) => ({
  month: name,
  figures: { compared, won: Math.min(compared, 1), replayWon: Math.min(compared, 2) }
});
const methodOf = (
  method: 'selected' | 'b0',
  months: readonly ReturnType<typeof month>[],
  compared = months.reduce((sum, { figures }) => sum + figures.compared, 0)
) => ({ method, months, figures: { compared } });

describe('달마다 막대에 세우는 달', () => {
  test('한 해를 보면 비교한 공고가 없는 달도 자리를 지키고 막대만 비운다', () => {
    const strip = monthStrip(
      [methodOf('selected', [month('2025-01', 0), month('2025-02', 4)])],
      'selected',
      'year'
    );
    expect(strip.pairs.map(({ label, counted }) => [label, counted?.compared])).toEqual([
      ['1월', undefined],
      ['2월', 4]
    ]);
    expect(strip).toMatchObject({ years: [], isCut: false });
  });

  test('전체를 보면 처음 비교한 달부터 세우고 어느 해의 달인지 함께 준다', () => {
    const months = [
      month('2025-10', 0),
      month('2025-11', 3),
      month('2025-12', 0),
      month('2026-01', 5)
    ];
    const strip = monthStrip([methodOf('selected', months)], 'selected', 'all');
    expect(strip.pairs.map(({ month: name }) => name)).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(strip.years).toEqual([
      { year: '2025', months: 2 },
      { year: '2026', months: 1 }
    ]);
  });

  test('방식마다 처음 비교한 달이 달라도 어느 방식을 고르든 같은 달부터 세운다', () => {
    const methods = [
      methodOf('selected', [month('2025-11', 0), month('2025-12', 2)]),
      methodOf('b0', [month('2025-11', 4), month('2025-12', 6)])
    ];
    const [selected, b0] = (['selected', 'b0'] as const).map((method) =>
      monthStrip(methods, method, 'all').pairs.map(({ label, counted }) => [
        label,
        counted?.compared
      ])
    );
    expect(selected).toEqual([
      ['11월', undefined],
      ['12월', 2]
    ]);
    expect(b0).toEqual([
      ['11월', 4],
      ['12월', 6]
    ]);
  });

  test('응답에 실리지 않은 앞쪽 달이 있으면 막대의 합이 기간 전체가 아니라고 알린다', () => {
    const strip = monthStrip([methodOf('selected', [month('2026-01', 5)], 9)], 'selected', 'all');
    expect(strip.isCut).toBe(true);
  });
});
