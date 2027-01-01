import { describe, expect, test } from 'bun:test';

import { summaryOf } from '@/app/(workspace)/work/__fixtures__/notices';
import { otherAreas } from './present-other-areas';

describe('공고가 있는 다른 지역(present-other-areas)', () => {
  test('켜진 지역을 빼고 공고가 많은 차례로 서며, 시군구의 수에는 시도 전체 제한 공고가 들어 있다', () => {
    const { places } = otherAreas(summaryOf({ area: ['101'] }));
    expect(places.map(({ name, count }) => [name, count])).toEqual([
      ['경남 창원시', 28],
      ['부산 전체', 6]
    ]);
  });

  test('공고가 없는 지역은 세우지 않는다', () => {
    const summary = summaryOf({ area: ['101'] });
    const facets = { ...summary.facets, eligibilityAreas: [] };
    expect(otherAreas({ ...summary, facets }).places).toEqual([]);
  });

  test('제목은 고른 품목을 부르고, 날이나 이름으로도 걸렀으면 같은 조건이라고 말한다', () => {
    const titleOf = (search: Parameters<typeof summaryOf>[0]) =>
      otherAreas(summaryOf(search)).title;
    expect(titleOf({ item: ['육류', '가금류'] })).toBe('육류 외\u00a01개 공고가 있는 지역');
    expect(titleOf({ item: [] })).toBe('공고가 있는 지역');
    expect(titleOf({ item: ['육류'], day: '2026-12-28' })).toBe('같은 조건의 공고가 있는 지역');
    expect(titleOf({ q: '가온' })).toBe('같은 조건의 공고가 있는 지역');
  });
});
