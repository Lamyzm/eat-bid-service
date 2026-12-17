/**
 * @module 책임: 넣을 공고 주소의 조건(사업장·참가제한지역·품목)을 읽고, 조건 판의 칸 하나를 켜고 끄거나 모두 지우는 쓰기를 하나로 맡는다.
 *
 * 주소만 바꾸고 server 왕복은 하지 않는다(shallow) — 목록은 브라우저가 같은 query key로 다시 읽는다. 뒤로 가기로 조건을 되돌리지 않게
 * 기록은 바꿔 쓴다.
 */
'use client';

import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';

import type { WorkBoardConditions } from '@/api/account';
import {
  conditionsOf,
  nextSelection,
  workSearchParsers
} from '@/app/(workspace)/work/_utils/work-search';

export type ConditionAxis = 'business' | 'area' | 'item';

export interface WorkConditionsControl {
  readonly conditions: WorkBoardConditions;
  /** 한 축의 한 칸을 켜고 끈다. `all`은 그 축의 모든 칸이다. */
  readonly toggle: (
    axis: ConditionAxis,
    all: readonly string[],
    value: string,
    checked: boolean
  ) => void;
  readonly clear: () => void;
}

export function useWorkConditions(): WorkConditionsControl {
  const [search, setSearch] = useQueryStates(workSearchParsers, { history: 'replace' });
  const conditions = useMemo(() => conditionsOf(search), [search]);
  const toggle = useCallback<WorkConditionsControl['toggle']>(
    (axis, all, value, checked) => {
      const selected =
        axis === 'business'
          ? conditions.businessIds
          : axis === 'area'
            ? conditions.eligibilityAreaIds
            : conditions.items;
      const next = nextSelection(all, selected, value, checked);
      void setSearch({ [axis]: next.length === 0 ? null : [...next] });
    },
    [conditions, setSearch]
  );
  const clear = useCallback(() => {
    void setSearch({ business: null, area: null, item: null });
  }, [setSearch]);
  return { conditions, toggle, clear };
}
