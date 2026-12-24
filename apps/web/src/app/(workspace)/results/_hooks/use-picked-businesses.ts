/** @module 책임: 결과 화면에서 고른 사업장을 주소(`biz`)에서 읽고 바꾼다. 홈·넣을 공고와 같은 주소 값이라 화면을 옮겨도 고른 사업장이 이어진다. */
'use client';

import { useQueryState } from 'nuqs';
import { useCallback } from 'react';

import { BUSINESS_IDS_SEARCH_KEY } from '@/shared/lib/business-ids-search';

import { boardSearchParsers } from '../_utils/board-search';

export interface PickedBusinesses {
  /** 비면 계정의 모든 사업장이다. */
  readonly picked: readonly string[];
  readonly pick: (businessIds: readonly string[]) => void;
}

export function usePickedBusinesses(): PickedBusinesses {
  const [picked, setPicked] = useQueryState(
    BUSINESS_IDS_SEARCH_KEY,
    boardSearchParsers[BUSINESS_IDS_SEARCH_KEY]
  );
  const pick = useCallback(
    (businessIds: readonly string[]) =>
      void setPicked(businessIds.length === 0 ? null : [...businessIds]),
    [setPicked]
  );
  return { picked, pick };
}
