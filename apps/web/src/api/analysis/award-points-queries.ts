/**
 * @module 책임: 지역 지난 낙찰 점 읽기의 query key와 queryOptions를 소유한다. RSC가 같은 key로 첫 답을 넘기고, 브라우저는 조건을 바꿀 때
 * 같은 key로 다시 읽는다.
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { listAreaAwardPointsWith, type AreaAwardPointsInput } from './list-area-award-points';

type AwardPointsKeyInput = Omit<AreaAwardPointsInput, 'signal'>;

/** 공개 낙찰 사실이라 계정 몫이 없다. 순서만 다른 같은 조건이 다른 캐시가 되지 않게 `off`를 정렬해 싣는다. */
export const awardPointsQueryKeys = {
  points: (input: AwardPointsKeyInput) =>
    [
      'analysis',
      'award-points',
      input.eligibilityAreaId,
      input.period,
      input.floorRate,
      input.baseAmountNear,
      [...input.off].toSorted()
    ] as const
};

export function createAwardPointsQueries(request: ContractRequest) {
  return {
    /** 조건을 바꾸는 동안 앞 점을 그대로 둔다 — 빈 그림으로 깜빡이면 아래 표까지 흔들린다. */
    points(input: AwardPointsKeyInput) {
      return queryOptions({
        queryKey: awardPointsQueryKeys.points(input),
        queryFn: ({ signal }) => listAreaAwardPointsWith(request, { ...input, signal }),
        placeholderData: keepPreviousData
      });
    }
  };
}
