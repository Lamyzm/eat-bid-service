import { describe, expect, test } from 'bun:test';

import { FIRST_ROWS, lateIds, tabStops } from './folded-rows';

const IDS = Array.from({ length: FIRST_ROWS + 2 }, (_, index) => String(index));
const NONE: ReadonlySet<string> = new Set();

describe('좁은 창에서 접어 두는 공고(folded-rows)', () => {
  test('앞의 스무 건 뒤만 접는다', () => {
    expect([...lateIds(IDS)]).toEqual(['20', '21']);
    expect(lateIds(IDS.slice(0, FIRST_ROWS)).size).toBe(0);
  });

  test('자판으로 들어오면 카드에 세운 공고의 줄에 선다', () => {
    expect([...tabStops(IDS, '3', lateIds(IDS))]).toEqual(['3']);
    expect([...tabStops(IDS, '21', NONE)]).toEqual(['21']);
  });

  test('세운 공고가 없거나 접힌 자리에 있으면 첫 줄로도 들어온다', () => {
    expect([...tabStops(IDS, null, NONE)]).toEqual(['0']);
    expect([...tabStops(IDS, '21', lateIds(IDS))]).toEqual(['21', '0']);
    expect(tabStops([], null, NONE).size).toBe(0);
  });
});
