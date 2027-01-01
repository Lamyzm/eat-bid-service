/**
 * @module 책임: 고객 목록 주소의 거르기·정렬·페이지(상태 칩·최근 변경·정렬·페이지)를 nuqs parser로 읽는 이름과 기본값, 그리고 페이지
 * 이동 링크가 가는 같은 화면 주소를 소유한다.
 *
 * 검색어는 주소에 남기지 않는다. 사업자번호·메일·입금자가 들어가므로 기록·공유 링크에 남지 않게 화면 상태로만 둔다(admin-area §4).
 * 기본값(전체·전체·만료일 가까운 순·첫 페이지)은 nuqs가 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
 */
import { createSerializer, parseAsInteger, parseAsStringLiteral } from 'nuqs/server';

export const CUSTOMER_STATES = [
  'all',
  'new',
  'active',
  'ending',
  'expired',
  'over',
  'no-area',
  'unobserved'
] as const;
export const CUSTOMER_CHANGED = ['all', 'today', 'week'] as const;
export const CUSTOMER_SORTS = ['ends', 'joined', 'name', 'number'] as const;

export type CustomerStateFilter = (typeof CUSTOMER_STATES)[number];
export type CustomerChangedFilter = (typeof CUSTOMER_CHANGED)[number];
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export const customerSearchParsers = {
  state: parseAsStringLiteral(CUSTOMER_STATES).withDefault('all'),
  changed: parseAsStringLiteral(CUSTOMER_CHANGED).withDefault('all'),
  sort: parseAsStringLiteral(CUSTOMER_SORTS).withDefault('ends'),
  page: parseAsInteger.withDefault(1)
};

export interface CustomerSearch {
  readonly state: CustomerStateFilter;
  readonly changed: CustomerChangedFilter;
  readonly sort: CustomerSort;
  readonly page: number;
}

/** 주소의 쪽 번호가 1보다 작으면 첫 쪽이다. 계약이 1 미만을 400으로 막기 전에 화면이 바로잡는다. */
export function normalizePage(page: number): number {
  return Number.isInteger(page) && page >= 1 ? Math.min(page, 10_000) : 1;
}

const serialize = createSerializer(customerSearchParsers);

export type CustomerListRoute = '/admin/customers' | `/admin/customers?${string}`;

/** 지금 거르기·정렬을 그대로 둔 그 페이지의 고객 목록 주소다. 기본값은 주소에서 빠진다. */
export function customerListHref(search: CustomerSearch, page: number): CustomerListRoute {
  const query = serialize({
    state: search.state === 'all' ? null : search.state,
    changed: search.changed === 'all' ? null : search.changed,
    sort: search.sort === 'ends' ? null : search.sort,
    page: page === 1 ? null : page
  });
  return query === '' ? '/admin/customers' : (`/admin/customers${query}` as CustomerListRoute);
}

export const CHANGED_TEXT: Readonly<Record<CustomerChangedFilter, string>> = {
  all: '최근 변경 · 전체',
  today: '최근 변경 · 오늘',
  week: '최근 변경 · 7일 안'
};

export const SORT_TEXT: Readonly<Record<CustomerSort, string>> = {
  ends: '만료일 가까운 순',
  joined: '가입 최근 순',
  name: '이름 순',
  number: '고객 번호 순'
};
