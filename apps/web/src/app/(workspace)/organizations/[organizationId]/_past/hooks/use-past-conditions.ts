/**
 * @module 책임: 지난 공고 조건(기간·하한율)을 주소에 두고 읽고 바꾼다. 그림·산점도·표·내 성적이 같은 조건을 본다.
 */
'use client';

import type { AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';
import { useQueryStates } from 'nuqs';

import { schoolSearchParsers } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import type { PastView } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { resolveRate, type PastConditions } from '../utils/filter-past';

export function usePastConditions(view: PastView) {
  const [search, setSearch] = useQueryStates(
    { period: schoolSearchParsers.period, rate: schoolSearchParsers.rate },
    { history: 'replace' }
  );
  const conditions: PastConditions = {
    period: search.period,
    rate: resolveRate(view, search.rate)
  };
  return {
    conditions,
    /** 기본(1년·공고가 가장 많은 하한율)에서 바꾼 조건인가. `조건 풀기`를 둘지 가른다. */
    changed: search.period !== '12m' || conditions.rate !== (view.rates[0]?.value ?? null),
    setPeriod: (period: AwardPointPeriod) => void setSearch({ period }),
    // 기본 하한율(공고가 가장 많은 것)은 주소에서 뺀다.
    setRate: (rate: string) =>
      void setSearch({ rate: rate === view.rates[0]?.value ? null : rate }),
    clear: () => void setSearch({ period: null, rate: null })
  };
}
