import { describe, expect, test } from 'bun:test';

import { RESULTS_NOW, kst, myLedgerRows } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentTodayBand } from './present-today-band';

describe('오늘 개찰 띠', () => {
  test('오늘 공고마다 점 하나를 개찰 시각 칸에 쌓고 범례가 갈래별 공고 수를 센다', () => {
    const view = presentTodayBand(myLedgerRows(['101', '102', '103']), RESULTS_NOW);
    if (view.kind !== 'dots') throw new Error('점 띠여야 한다.');
    expect(view.title).toBe('오늘 개찰 10건');
    expect(view.columns.map((column) => column.time)).toEqual(['09:30', '10:00', '11:00', '13:00', '14:00']);
    expect(view.columns.reduce((sum, column) => sum + column.marks.length, 0)).toBe(10);
    expect(view.legend.map((entry) => entry.text)).toContain('명단 대기 2');
    expect(view.legend.map((entry) => entry.text)).toContain('개찰 전 3');
    expect(view.ticks[0]?.label).toBe('8시');
    expect(view.ticks.at(-1)?.label).toBe('16시');
    expect(view.now).toBeCloseTo(((11 * 60 + 20 - 480) / 480) * 100, 5);
  });

  test('오늘 개찰한 공고가 없으면 빈 날 한 줄이다', () => {
    const view = presentTodayBand(myLedgerRows(['101']), kst('2026-12-15', '09:00'));
    expect(view).toEqual({ kind: 'empty', text: '오늘 개찰하는 내 공고는 없어요' });
  });
});
