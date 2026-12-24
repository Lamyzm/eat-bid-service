/** @module 책임: 고른 달의 날짜별 결과 수를 준다. 이번 달은 홈 응답에 이미 있고, 지난달은 그 달 하나만 읽는다. */
'use client';

import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useCallback } from 'react';

import { myHomeQueries } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import type { MonthDays } from '../utils/month-results';

interface MonthDaysRead {
  readonly state: ReadState<MonthDays>;
  /** 달을 옮기는 단추에 손이 가면 미리 읽는다. 누른 뒤 달력이 빈 채로 기다리지 않는다. */
  readonly prepare: (month: string) => void;
}

export function useMonthDays(home: MyHomeV2Response, month: string): MonthDaysRead {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const client = useQueryClient();
  const known = month === home.month;
  const options = myHomeQueries.month(scope, picked, month);
  const query = useQuery({ ...options, queryFn: known ? skipToken : options.queryFn });
  const prepare = useCallback(
    (next: string) => {
      if (next !== home.month) void client.prefetchQuery(myHomeQueries.month(scope, picked, next));
    },
    [client, home.month, picked, scope]
  );
  return { state: stateOf(), prepare };

  function stateOf(): ReadState<MonthDays> {
    if (known)
      return {
        kind: 'ready',
        value: home.thisMonth.kind === 'rows' ? home.thisMonth.days : [],
        refreshing: false
      };
    if (query.data?.kind === 'month')
      return { kind: 'ready', value: query.data.response.days, refreshing: false };
    if (query.isError || query.data !== undefined)
      return { kind: 'failed', retry: () => void query.refetch() };
    return { kind: 'pending' };
  }
}
