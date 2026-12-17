import { describe, expect, test } from 'bun:test';

import { todayResponse } from '../__fixtures__/today-intake';
import { loadToday } from './load-today';

describe('오늘 수집 첫 읽기', () => {
  test('두 갈래를 시도 거름 없이 나란히 읽는다', async () => {
    const asked: string[] = [];
    const page = await loadToday(async ({ kind, sido }) => {
      asked.push(`${kind}:${sido}`);
      return todayResponse(kind);
    });
    expect(asked.toSorted()).toEqual(['notices:null', 'results:null']);
    expect(page.notices.kind).toBe('notices');
    expect(page.results.kind).toBe('results');
  });

  test('한 갈래라도 못 읽으면 빈 칸으로 숨기지 않고 던진다', async () => {
    const failing = loadToday(async ({ kind }) => {
      if (kind === 'results') throw new Error('503');
      return todayResponse(kind);
    });
    await expect(failing).rejects.toThrow('503');
  });
});
