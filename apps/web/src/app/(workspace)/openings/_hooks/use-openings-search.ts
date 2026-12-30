/** @module 책임: 전국 개찰의 고른 값(날짜, 지역, 범위, 순서, 보는 꼴, 사업장)을 주소에서 읽고 바꾼다. 화면 안에서 고른 것은 방문 기록을 늘리지 않는다. */
'use client';

import { useQueryStates } from 'nuqs';

import { openingsSearchParsers } from '../_utils/openings-search';

export function useOpeningsSearch() {
  const [search, setSearch] = useQueryStates(openingsSearchParsers, { history: 'replace' });
  return { search, setSearch };
}
