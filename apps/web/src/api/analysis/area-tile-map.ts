/**
 * @module 책임: 공고 지도 칸 지도 operation(`getAreaTileMap`)을 계약 그대로 부르고, 고른 지역의 낙찰 많은 업체 읽기의 query key와
 * queryOptions를 소유한다. 칸을 누를 때 브라우저가 업체 표를 다시 읽고, 첫 지역은 RSC가 같은 key로 넘긴다.
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import {
  areaTileMapV1Operations,
  type AreaTileMapV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';
import { listAreaWinnersWith } from './area-market';

export async function getAreaTileMapWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<AreaTileMapV1Response> {
  const operation = areaTileMapV1Operations.getAreaTileMap;
  return await request({
    operation,
    path: undefined,
    query: undefined,
    signal: input.signal
  });
}

/**
 * 칸 지도 옆 판의 낙찰 많은 업체 기간이다. 업체 표는 30일로 자르면 대부분 지역이 한두 곳만 남아 순위가 뜻을 잃으므로 심화 분석이 쓰는
 * 짧은 기간(지난 6달)을 쓰고 판이 그 기간을 말한다.
 */
export const AREA_PANE_WINNER_PERIOD = '6m' as const;

/** 공개 낙찰 사실이라 계정 몫이 없다. */
export const areaPaneQueryKeys = {
  winners: (eligibilityAreaId: string) =>
    ['analysis', 'area-pane-winners', eligibilityAreaId, AREA_PANE_WINNER_PERIOD] as const
};

export function createAreaPaneQueries(request: ContractRequest) {
  return {
    /** 칸을 바꾸는 동안 앞 업체 표를 그대로 둔다 — 빈 표로 깜빡이면 판 높이가 흔들린다. */
    winners(eligibilityAreaId: string) {
      return queryOptions({
        queryKey: areaPaneQueryKeys.winners(eligibilityAreaId),
        queryFn: ({ signal }) =>
          listAreaWinnersWith(request, {
            eligibilityAreaId,
            period: AREA_PANE_WINNER_PERIOD,
            signal
          }),
        placeholderData: keepPreviousData
      });
    }
  };
}
