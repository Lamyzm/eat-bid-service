/** @module 책임: 사업장 칸의 줄을 읽는다. 등록한 사업장이 주 조회이고, 지난 1년 성적과 확장 연결은 못 읽어도 사업장은 보이게 곁들인다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { resultBoardQueries } from '@/api/account';
import { useBusinesses, useReadiness } from '@/app/(workspace)/account/_hooks/use-account-reads';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { valueOrNull, type ReadState } from '@/app/(workspace)/account/_utils/read-state';
import { connectionDays } from '@/app/(workspace)/account/_utils/readiness-view';
import { businessRows, type BusinessRow } from '../utils/business-rows';

export interface BusinessBoard {
  readonly rows: readonly BusinessRow[];
  /** 성적을 읽지 못했다. 줄의 숫자는 `–`이고 펼친 표가 다시 시도를 준다. */
  readonly retryFigures: (() => void) | null;
}

export function useBusinessRows(): ReadState<BusinessBoard> {
  const { scope, year } = useAccountScope();
  const businesses = useBusinesses();
  const readiness = valueOrNull(useReadiness());
  const periods = useQuery(
    resultBoardQueries.periods(scope, { ...year, businessIds: [] }, 'months')
  );
  if (businesses.kind !== 'ready') return businesses;
  return {
    kind: 'ready',
    value: {
      rows: businessRows({
        businesses: businesses.value.businesses,
        periods: periods.data?.kind === 'periods' ? periods.data.response : null,
        connections: readiness === null ? null : connectionDays(readiness.businesses)
      }),
      retryFigures:
        periods.isError && periods.data === undefined ? () => void periods.refetch() : null
    }
  };
}
