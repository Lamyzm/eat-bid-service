/** @module 책임: 수집 표지 query key와 보일 때만 30초마다 다시 읽는 queryOptions를 소유한다(ADR 0121, web redesign 02 §2.2). */
import { queryOptions } from '@tanstack/react-query';

import { intakePoll, queryFreshness } from '@/shared/lib/time-policy';
import type { ContractRequest } from '../_transport/request-contract';
import { getIntakeStatusWith } from './get-intake-status';

/** 계정과 무관한 공개 사실이라 개인 하위 트리 밖에 둔다. 세 화면(넣을 공고·결과·오늘 수집)이 같은 key 하나를 나눠 읽는다. */
export const intakeQueryKeys = {
  all: () => ['intake'] as const,
  status: () => [...intakeQueryKeys.all(), 'status'] as const
};

export function createIntakeQueries(request: ContractRequest) {
  return {
    /**
     * 탭이 숨으면 멈추고 다시 보이면 곧바로 한 번 읽는다. 신선도는 `time-policy`의 `queryFreshness.intake`(늘 다시 읽음)다.
     */
    status() {
      return queryOptions({
        queryKey: intakeQueryKeys.status(),
        queryFn: ({ signal }) => getIntakeStatusWith(request, { signal }),
        staleTime: queryFreshness.intake,
        refetchInterval: intakePoll.interval,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: 'always'
      });
    }
  };
}
