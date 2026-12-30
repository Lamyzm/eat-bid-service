/**
 * @module 책임: 넣을 공고에서 고른 사업장을 주소(`biz`)에서 읽고 바꾼다. 서버 왕복 없이 주소만 바꾸고 칸은 브라우저가 새 key로 다시 읽는다. 홈·결과와 같이 방문
 * 기록은 쌓지 않는다 — 뒤로 가기는 칸을 닫거나 앞 화면으로 가는 데만 쓴다.
 */
'use client';

import { useQueryStates } from 'nuqs';
import { useCallback } from 'react';

import { noticeSearchParsers } from '@/entities/open-notice/utils/notice-search';

export interface PickedBusinesses {
  /** 비면 계정의 모든 사업장이다. */
  readonly picked: readonly string[];
  readonly pick: (businessIds: readonly string[]) => void;
}

export function usePickedBusinesses(): PickedBusinesses {
  const [search, setSearch] = useQueryStates(noticeSearchParsers, { history: 'replace' });
  const pick = useCallback(
    (businessIds: readonly string[]) =>
      void setSearch(({ area, item }) => ({
        biz: businessIds.length === 0 ? null : [...businessIds],
        // 처음 거름은 사업장마다 다르다. 앞 사업장의 처음 거름에서 빼거나 더한 것은 따라가지 않는다. 직접 고른 지역과 품목은 그대로 둔다.
        ...(area === null ? { without: null, areaUnknown: null } : {}),
        ...(item === null ? { itemUnknown: null } : {})
      })),
    [setSearch]
  );
  return { picked: search.biz, pick };
}
