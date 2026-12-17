/**
 * @module 책임: 전국 낙찰 옅은 점을 켰을 때만 고른 기간·거름으로 읽어 그림이 쓸 꼴(펼친 좌표·건수·품목 칸·달별 가운데)로 바꾸고, 읽는 중·실패를
 * 상태 union으로 돌려준다. 시도 거름을 펼칠 전국 지역 목록도 여기서 읽는다.
 */
'use client';

import type { AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';
import { useQuery } from '@tanstack/react-query';

import {
  nationalAwardPointsQueries,
  type NationalAreasV1Response,
  type NationalAwardPointsV1Response
} from '@/api/analysis';

import type { NationalItemToken } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import { itemQueryOf, type RegionChoice, regionAreaIds } from '../utils/national-filter';
import { hazePoints } from '../utils/national-plot';

export interface NationalHazeData {
  /** `[개찰 밀리초, 하한선 위 %p, …]`다. */
  readonly points: Float64Array;
  readonly shown: number;
  readonly sampleCount: number;
  readonly facets: NationalAwardPointsV1Response['facets'];
  readonly monthly: NationalAwardPointsV1Response['monthly'];
}

export type NationalHazeState =
  | { readonly kind: 'off' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ready'; readonly data: NationalHazeData };

/** 모듈 함수라 같은 응답이면 TanStack Query가 바꾼 값을 다시 만들지 않는다(2만 점의 시각 글을 그릴 때마다 읽지 않게). */
function toHaze(response: NationalAwardPointsV1Response): NationalHazeData {
  return {
    points: hazePoints(response.points),
    shown: response.points.length,
    sampleCount: response.meta.sampleCount,
    facets: response.facets,
    monthly: response.monthly
  };
}

/** 거름의 시도·지역 목록이다. 읽지 못했거나 아직이면 null이다 — 거름 판은 전국만 고를 수 있고, 시도 거름은 읽기를 미룬다. */
export function useNationalAreas(
  period: AwardPointPeriod,
  enabled: boolean
): NationalAreasV1Response | null {
  const query = useQuery({ ...nationalAwardPointsQueries.areas(period), enabled });
  return query.data ?? null;
}

export function useNationalHaze(input: {
  readonly period: AwardPointPeriod;
  readonly on: boolean;
  readonly items: readonly NationalItemToken[];
  readonly region: RegionChoice;
  readonly areas: NationalAreasV1Response | null;
  /** 품목별 달별 가운데를 함께 읽는다. 크게 보기에서 품목을 골랐을 때만 켠다. */
  readonly monthly: boolean;
}): NationalHazeState {
  const areaIds = regionAreaIds(input.region, input.areas);
  const query = useQuery({
    ...nationalAwardPointsQueries.points({
      period: input.period,
      areaIds: areaIds ?? [],
      ...itemQueryOf(input.items),
      monthly: input.monthly
    }),
    select: toHaze,
    enabled: input.on && areaIds !== null
  });
  if (!input.on) return { kind: 'off' };
  if (query.data !== undefined) return { kind: 'ready', data: query.data };
  if (query.isError) return { kind: 'failed' };
  return { kind: 'loading' };
}
