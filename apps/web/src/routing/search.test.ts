import { describe, expect, test } from 'bun:test';

import { buildAreaAnalysisRoute } from './area-analysis';
import { buildSearchRoute } from './search';

describe('검색 화면 주소 만들기', () => {
  test('학교 탭은 기본이라 종류를 붙이지 않고 다른 탭만 붙인다', () => {
    expect(buildSearchRoute({ q: '김해' })).toBe('/search?q=%EA%B9%80%ED%95%B4');
    expect(buildSearchRoute({ q: '김해', kind: 'organization' })).toBe(
      '/search?q=%EA%B9%80%ED%95%B4'
    );
    expect(buildSearchRoute({ q: '김해', kind: 'area' })).toBe(
      '/search?q=%EA%B9%80%ED%95%B4&kind=area'
    );
  });

  test('빈 검색어는 주소에서 빠진다', () => {
    expect(buildSearchRoute({ q: '  ' })).toBe('/search');
  });
});

describe('지역 분석 주소 만들기', () => {
  test('참가제한지역 id 하나를 area로 싣는다', () => {
    expect(buildAreaAnalysisRoute({ area: '15653' })).toBe('/floor?area=15653');
  });
});
