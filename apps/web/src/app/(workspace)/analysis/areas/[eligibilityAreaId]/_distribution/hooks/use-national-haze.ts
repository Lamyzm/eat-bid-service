/**
 * @module 책임: 지역 낙찰 점 그림 뒤에 까는 전국 낙찰 옅은 점을 켰을 때만 같은 기간으로 읽어 `[개찰 밀리초, 하한선 위 %p, …]`로 펴고, 읽는
 * 중·실패를 상태 union으로 돌려준다. 공개 낙찰 사실이라 계정 몫이 없다.
 */
'use client';

import type { NationalAwardPointsV1Response } from '@eatbid/contracts/api/v1/analysis';
import { useQuery } from '@tanstack/react-query';

import { nationalAwardPointsQueries } from '@/api/analysis';
import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { instantMilliseconds } from '@/shared/lib/instant-clock';

export type NationalHazeState =
  | { readonly kind: 'off' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ready'; readonly points: Float64Array; readonly sampleCount: number };

/** 모듈 함수라 같은 응답이면 TanStack Query가 바꾼 값을 다시 만들지 않는다(2만 점을 그릴 때마다 시각 글을 읽지 않게). */
function toHaze(response: NationalAwardPointsV1Response) {
  const flat = new Float64Array(response.points.length * 2);
  response.points.forEach((point, index) => {
    flat[index * 2] = instantMilliseconds(point.openedAt);
    flat[index * 2 + 1] = Number(point.aboveFloorPp.value);
  });
  return { points: flat, sampleCount: response.meta.sampleCount };
}

export function useNationalHaze(period: AnalysisPeriod, on: boolean): NationalHazeState {
  const query = useQuery({
    ...nationalAwardPointsQueries.points({
      period,
      areaIds: [],
      items: [],
      itemUnrestricted: null,
      monthly: false
    }),
    select: toHaze,
    enabled: on
  });
  if (!on) return { kind: 'off' };
  if (query.data !== undefined) return { kind: 'ready', ...query.data };
  if (query.isError) return { kind: 'failed' };
  return { kind: 'loading' };
}
