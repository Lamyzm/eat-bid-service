/**
 * @module 책임: 전국 낙찰 옅은 점과 그 거름이 쓰는 전국 지역 목록(`getNationalAreas`)의 브라우저 query key와 queryOptions를 소유한다.
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';
import { getNationalAreasWith } from './area-market';
import {
  listNationalAwardPointsWith,
  type NationalAwardPointsInput
} from './list-national-award-points';

type NationalPointsKeyInput = Omit<NationalAwardPointsInput, 'signal'>;

/**
 * 공개 낙찰 사실이라 계정 몫이 없다. 순서만 다른 같은 거름이 다른 캐시가 되지 않게 지역·품목을 정렬해 싣는다.
 */
export const nationalAwardPointsQueryKeys = {
  points: (input: NationalPointsKeyInput) =>
    [
      'analysis',
      'national-award-points',
      input.period,
      [...input.areaIds].toSorted(),
      [...input.items].toSorted(),
      input.itemUnrestricted,
      input.monthly
    ] as const,
  areas: (period: AwardPointPeriod) => ['analysis', 'national-areas', period] as const
};

export function createNationalAwardPointsQueries(request: ContractRequest) {
  return {
    /** 거름을 바꾸는 동안 앞 점을 그대로 둔다 — 옅은 점이 사라졌다 돌아오며 깜빡이지 않게. */
    points(input: NationalPointsKeyInput) {
      return queryOptions({
        queryKey: nationalAwardPointsQueryKeys.points(input),
        queryFn: ({ signal }) => listNationalAwardPointsWith(request, { ...input, signal }),
        placeholderData: keepPreviousData
      });
    },
    /** 거름의 시도·참가제한지역 목록이다. 시도를 고르면 화면이 그 시도의 지역 id들로 펼쳐 보낸다. */
    areas(period: AwardPointPeriod) {
      return queryOptions({
        queryKey: nationalAwardPointsQueryKeys.areas(period),
        queryFn: ({ signal }) => getNationalAreasWith(request, { period, signal })
      });
    }
  };
}
