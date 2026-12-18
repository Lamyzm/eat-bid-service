/**
 * @module 책임: 결과 주소의 조건(개찰 달·사업장·결과 말)을 읽고, 사업장 하나를 고르거나 결과 칩을 바꾸는 쓰기를 하나로 맡는다.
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
  resultsSearchParsers
} from '@/app/(workspace)/results/_utils/results-search';

export interface ResultsConditionsControl {
  readonly conditions: MyLedgerConditions;
  readonly setBusiness: (businessId: string | null) => void;
  readonly setResult: (result: MyAuctionLedgerResult | null) => void;
  readonly clear: () => void;
}

export function useResultsConditions(): ResultsConditionsControl {
  const [search, setSearch] = useQueryStates(resultsSearchParsers, { history: 'replace' });
  const conditions = useMemo(() => ledgerConditionsOf(search), [search]);
  const setBusiness = useCallback(
    (businessId: string | null) => void setSearch({ biz: businessId }),
    [setSearch]
  );
  const setResult = useCallback(
    (result: MyAuctionLedgerResult | null) => void setSearch({ result }),
    [setSearch]
  );
  const clear = useCallback(() => void setSearch({ biz: null, result: null }), [setSearch]);
  return { conditions, setBusiness, setResult, clear };
}
