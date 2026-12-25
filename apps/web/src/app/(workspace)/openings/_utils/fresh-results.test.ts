import { describe, expect, test } from 'bun:test';

import { freshResults } from './fresh-results';

const TODAY = '2026-11-23';
const YESTERDAY = '2026-11-20';
const days = [{ day: TODAY, total: 300, awardedCount: 25, bySido: [] }];

describe('제목 옆 새 결과', () => {
  test('오늘을 보는 중이면 그림에 아직 없는 결과를 센다', () => {
    const today = { day: TODAY, today: TODAY, landing: TODAY };
    expect(freshResults(days, { ...today, drawn: 20 })).toEqual({ kind: 'redraw', count: 5 });
    expect(freshResults(days, { ...today, drawn: 25 })).toBeNull();
    expect(freshResults(days, { ...today, drawn: null })).toBeNull();
  });

  test('목록이 그림보다 늦으면 세지 않는다', () => {
    expect(freshResults(days, { day: TODAY, today: TODAY, landing: TODAY, drawn: 30 })).toBeNull();
  });

  test('이전 개찰일로 열린 화면이면 오늘 나온 결과를 알린다', () => {
    const early = { day: YESTERDAY, today: TODAY, landing: YESTERDAY, drawn: 74 };
    expect(freshResults(days, early)).toEqual({ kind: 'open-today', count: 25 });
    expect(freshResults([], early)).toBeNull();
  });

  test('오늘로 연 화면에서 지난 날로 옮기면 알리지 않는다', () => {
    expect(
      freshResults(days, { day: YESTERDAY, today: TODAY, landing: TODAY, drawn: 74 })
    ).toBeNull();
  });
});
