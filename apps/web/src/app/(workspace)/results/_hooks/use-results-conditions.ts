/**
 * @module 책임: `내 지역 최근 낙찰`(`/results/others`) 주소의 사업장 조건을 읽고, 사업장 하나를 고르는 쓰기를 맡는다.
 *
 * 주소만 바꾸고 server 왕복은 하지 않는다(shallow) — 목록은 브라우저가 같은 query key로 다시 읽는다. 기록은 바꿔 쓴다: 공고 상세로
 * 갔다가 뒤로 오면 마지막 조건의 주소로 돌아오고, 조건을 하나씩 되돌리는 뒤로 가기는 만들지 않는다.
 */
'use client';

import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';

import {
  businessIdsOf,
  resultsSearchParsers
} from '@/app/(workspace)/results/_utils/results-search';

export interface ResultsConditionsControl {
  readonly conditions: { readonly businessIds: readonly string[] };
  readonly setBusiness: (businessId: string | null) => void;
}

export function useResultsConditions(): ResultsConditionsControl {
  const [search, setSearch] = useQueryStates(resultsSearchParsers, { history: 'replace' });
  const conditions = useMemo(() => ({ businessIds: businessIdsOf(search) }), [search]);
  const setBusiness = useCallback(
    (businessId: string | null) => void setSearch({ biz: businessId }),
    [setSearch]
  );
  return { conditions, setBusiness };
}
