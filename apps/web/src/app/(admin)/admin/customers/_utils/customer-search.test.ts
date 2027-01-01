import { describe, expect, test } from 'bun:test';

import { customerListHref } from './customer-search';

describe('고객 목록 주소', () => {
  test('거르기·정렬을 그대로 두고 페이지만 바꾸며 기본값은 주소에서 뺀다', () => {
    const search = { state: 'ending', changed: 'all', sort: 'name', page: 2 } as const;
    expect(customerListHref(search, 3)).toBe('/admin/customers?state=ending&sort=name&page=3');
    expect(customerListHref(search, 1)).toBe('/admin/customers?state=ending&sort=name');
    expect(customerListHref({ state: 'all', changed: 'all', sort: 'ends', page: 1 }, 1)).toBe(
      '/admin/customers'
    );
  });

  test('칸 초과와 지역 없음으로 거른 목록은 주소로 다시 열 수 있다', () => {
    const search = { state: 'over', changed: 'all', sort: 'ends', page: 1 } as const;
    expect(customerListHref(search, 1)).toBe('/admin/customers?state=over');
    expect(customerListHref({ ...search, state: 'no-area' }, 1)).toBe(
      '/admin/customers?state=no-area'
    );
  });
});
