import { describe, expect, test } from 'bun:test';
import { createLoader } from 'nuqs/server';

import { buildSearchRoute } from '@/routing/search';

import { searchPageParsers } from './search-search';

const load = createLoader(searchPageParsers);

describe('검색 화면 주소 되읽기', () => {
  test('주소를 만든 이름 그대로 검색어와 탭을 읽는다', () => {
    expect(
      load(new URL(buildSearchRoute({ q: '김해', kind: 'area' }), 'http://localhost'))
    ).toEqual({ q: '김해', kind: 'area' });
    expect(load(new URL(buildSearchRoute({ q: '김해' }), 'http://localhost'))).toEqual({
      q: '김해',
      kind: null
    });
  });

  test('모르는 탭은 없는 것으로 읽는다', () => {
    expect(
      load(new URL('/search?q=%EA%B9%80%ED%95%B4&kind=firm', 'http://localhost')).kind
    ).toBeNull();
  });
});
