/**
 * @module 책임: 지역 상세 조건(기간·하한율·기초금액 범위)을 주소에 쓴다. 조건은 서버가 다시 세는 값이라 화면을 다시 읽는다(shallow 끔).
 */
'use client';

import { useQueryStates } from 'nuqs';
import { useTransition } from 'react';

import { areaSearchParsers } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/area-search';

export function useAreaConditions() {
  const [pending, startTransition] = useTransition();
  const [, setSearch] = useQueryStates(
    {
      period: areaSearchParsers.period,
      floor: areaSearchParsers.floor,
      band: areaSearchParsers.band
    },
    { shallow: false, history: 'replace', startTransition }
  );
  return { pending, setSearch };
}
