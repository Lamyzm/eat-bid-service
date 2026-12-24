import { describe, expect, test } from 'bun:test';

import { basisInstant } from './basis-instant';

const lineage = { computedAt: '2026-12-15T12:50:00Z' };
const at = (meta: Parameters<typeof basisInstant>[0]) => basisInstant(meta)?.toString() ?? null;

describe('업체 숫자의 기준 시각(#1359)', () => {
  test('build 뒤에 결과를 수집했으면 그 시각이고, 아니면 build가 끝난 시각이다', () => {
    expect(at({ lineage, collected: { resultsThrough: '2026-12-16T05:10:00Z' } })).toBe(
      '2026-12-16T05:10:00Z'
    );
    expect(at({ lineage, collected: { resultsThrough: '2026-12-15T12:30:00Z' } })).toBe(
      '2026-12-15T12:50:00Z'
    );
    expect(at({ lineage, collected: { resultsThrough: null } })).toBe('2026-12-15T12:50:00Z');
  });

  test('수집 범위를 싣지 않은 응답은 build 시각을 쓰고, build가 없으면 null이다', () => {
    expect(at({ lineage })).toBe('2026-12-15T12:50:00Z');
    expect(at({ lineage: { computedAt: null }, collected: null })).toBeNull();
  });
});
