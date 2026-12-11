import { describe, expect, test } from 'bun:test';

import { buildAreaAnalysisRoute } from '@/routing/area-analysis';

import { analysisSearchParsers, idOf } from './analysis-search';

describe('지역 분석 주소 되읽기', () => {
  test('머리 검색이 만든 주소의 지역 id를 지역 분석이 같은 이름으로 읽는다', () => {
    const search = new URL(buildAreaAnalysisRoute({ area: '15653' }), 'http://localhost')
      .searchParams;
    expect(idOf(analysisSearchParsers.area.parse(search.get('area') ?? ''))).toBe('15653');
  });
});
