/**
 * @module 책임: 결과 주소의 조건(개찰 달·사업장·결과 말·찾기 글·묶는 기준)을 읽고, 그 조건을 바꾸는 쓰기를 하나로 맡는다.
 *
 * 주소만 바꾸고 server 왕복은 하지 않는다(shallow) — 목록은 브라우저가 같은 query key로 다시 읽는다. 기록은 바꿔 쓴다: 공고 상세로
 * 갔다가 뒤로 오면 마지막 조건의 주소로 돌아오고, 조건을 하나씩 되돌리는 뒤로 가기는 만들지 않는다.
 */
'use client';

import type { MyAuctionLedgerResult } from '@eatbid/contracts/api/v1/me';
import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';

import type { MyLedgerConditions } from '@/api/account';
import {
  ledgerConditionsOf,
  resultsSearchParsers,
  type ResultsGroup
} from '@/app/(workspace)/results/_utils/results-search';

export interface ResultsConditionsControl {
  readonly conditions: MyLedgerConditions;
  readonly group: ResultsGroup;
  /** 주소에 쓴 찾기 글이다. 입력 칸은 이 값에서 시작하고, 치는 동안은 칸이 제 글을 들고 있다가 잠깐 멈추면 여기에 쓴다. */
  readonly searchText: string;
  readonly setBusiness: (businessId: string | null) => void;
  readonly setResult: (result: MyAuctionLedgerResult | null) => void;
  readonly setSearch: (text: string) => void;
  readonly setGroup: (group: ResultsGroup) => void;
  readonly clear: () => void;
}

export function useResultsConditions(): ResultsConditionsControl {
  const [search, setSearchState] = useQueryStates(resultsSearchParsers, { history: 'replace' });
  const conditions = useMemo(() => ledgerConditionsOf(search), [search]);
  const setBusiness = useCallback(
    (businessId: string | null) => void setSearchState({ biz: businessId }),
    [setSearchState]
  );
  const setResult = useCallback(
    (result: MyAuctionLedgerResult | null) => void setSearchState({ result }),
    [setSearchState]
  );
  const setSearch = useCallback(
    (text: string) => void setSearchState({ q: text.trim() === '' ? null : text }),
    [setSearchState]
  );
  const setGroup = useCallback(
    (group: ResultsGroup) => void setSearchState({ group: group === 'day' ? null : group }),
    [setSearchState]
  );
  const clear = useCallback(
    () => void setSearchState({ biz: null, result: null, q: null }),
    [setSearchState]
  );
  return {
    conditions,
    group: search.group ?? 'day',
    searchText: search.q ?? '',
    setBusiness,
    setResult,
    setSearch,
    setGroup,
    clear
  };
}
