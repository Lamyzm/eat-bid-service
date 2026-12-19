/** @module 책임: RSC에서만 쓰는, 세션 쿠키를 실어 나르는 분석 시간축·분포 조회를 예상된 실패까지 결과 값으로 돌려준다. */
import 'server-only';

import type {
  AnalysisDistributionV1Response,
  AnalysisTimeSeriesV1Response,
  AreaDistributionV1Response,
  AreaOrganizationsV1Response,
  AreaSummaryV1Response,
  AreaTileMapV1Response,
  AreaWinnersV1Response,
  NationalAreasV1Response
} from '@eatbid/contracts/api/v1/analysis';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { privateServerHeavyRequest } from '../_transport/private-server-request.server';
import { isAnalysisCohortNotFoundError } from './analysis-resource-error';
import {
  getAreaDistributionWith,
  getAreaSummaryWith,
  getNationalAreasWith,
  listAreaOrganizationsWith,
  listAreaWinnersWith,
  type AreaInput,
  type AreaPeriodInput,
  type AreaRead
} from './area-market';
import { AREA_PANE_WINNER_PERIOD, getAreaTileMapWith } from './area-tile-map';
import { findAnalysisDistributionWith } from './find-analysis-distribution';
import {
  listAreaAwardPointsWith,
  type AreaAwardPointsInput,
  type AreaAwardPointsRead
} from './list-area-award-points';
import {
  findAnalysisTimeSeriesWith,
  type AnalysisTimeSeriesQueryInput
} from './find-analysis-time-series';

/**
 * 없는 모집단은 예외가 아니라 결과다. 화면이 갈래를 `switch`로 고르게 두면 "조건을 고쳐야 한다"와
 * "표본이 없다"가 서로 다른 문구를 갖는다.
 *
 * `read-failed`도 값인 이유는 이 조회가 **화면의 일부**이기 때문이다. 예외로 던지면 이미 받아 온 공고
 * 헤더와 조건 막대까지 route error 경계가 통째로 대체해, 차트 하나를 못 그린 일이 화면이 사라진 일이
 * 된다(2026-09-19 `/today`에서 같은 모양의 사고). 우리 결함과 인증 실패는 여전히 던진다.
 */
export type AnalysisTimeSeriesRead =
  | { readonly kind: 'series'; readonly response: AnalysisTimeSeriesV1Response }
  | { readonly kind: 'cohort-not-found' }
  | { readonly kind: 'read-failed' };

/**
 * 이 조회는 `ProviderSessionGuard`가 걸린 제품 데이터 읽기다(ADR 0032 §12). `use cache` 경계 안에서는
 * 요청 쿠키를 읽을 수 없어(ADR 0028 §4) 게이트 앞에 익명으로 닿아 항상 401을 받는다 — EAT-165가 잡은
 * 장애가 같은 모양이었다. 쿠키를 그대로 실어 나르는 `privateServerRequest`로 세션을 전달한다.
 */
export async function findAnalysisTimeSeriesFromServer(
  input: AnalysisTimeSeriesQueryInput
): Promise<AnalysisTimeSeriesRead> {
  try {
    return {
      kind: 'series',
      response: await findAnalysisTimeSeriesWith(privateServerRequest, input)
    };
  } catch (error) {
    if (isAnalysisCohortNotFoundError(error)) return { kind: 'cohort-not-found' };
    if (privateServerRequest.isUpstreamUnavailable(error)) return { kind: 'read-failed' };
    throw error;
  }
}

/** 분포 조회 결과다. 시간축과 같은 까닭으로 예상된 실패를 값으로 돌려준다 — 분포 하나를 못 그린 일이 화면이 사라진 일이 되면 안 된다. */
export type AnalysisDistributionRead =
  | { readonly kind: 'distribution'; readonly response: AnalysisDistributionV1Response }
  | { readonly kind: 'cohort-not-found' }
  | { readonly kind: 'read-failed' };

export async function findAnalysisDistributionFromServer(
  input: AnalysisTimeSeriesQueryInput
): Promise<AnalysisDistributionRead> {
  try {
    return {
      kind: 'distribution',
      response: await findAnalysisDistributionWith(privateServerRequest, input)
    };
  } catch (error) {
    if (isAnalysisCohortNotFoundError(error)) return { kind: 'cohort-not-found' };
    if (privateServerRequest.isUpstreamUnavailable(error)) return { kind: 'read-failed' };
    throw error;
  }
}

/**
 * 지역 하나의 지난 낙찰 점이다(공고 상세 지난 낙찰 판). 세션 게이트 뒤라 `use cache`를 쓰지 않는다. 없는 지역은 결과 값이고 그 밖의 실패는
 * 던져 화면이 그 판에서만 다룬다.
 */
export async function listAreaAwardPointsFromServer(
  input: Omit<AreaAwardPointsInput, 'signal'>
): Promise<AreaAwardPointsRead> {
  return await listAreaAwardPointsWith(privateServerRequest, input);
}

/**
 * 심화 분석 전국 탭이다. 활성 build 전체를 지역·시도로 한 번씩 정렬해 0.7초쯤 걸린다(#974 운영 EXPLAIN) — 무거운 조회 예산을 쓴다.
 * 세션 게이트 뒤라 `use cache`를 쓰지 않는다(05 §5.4).
 */
export async function getNationalAreasFromServer(
  input: Omit<AreaPeriodInput, 'signal'> & { readonly floorRate?: string | null }
): Promise<NationalAreasV1Response> {
  return await getNationalAreasWith(privateServerHeavyRequest, input);
}

/** 지역 하나의 요약 숫자와 조건 칸 건수다. 없는 지역은 결과 값이다. */
export async function getAreaSummaryFromServer(
  input: Omit<AreaInput, 'signal'>
): Promise<AreaRead<AreaSummaryV1Response>> {
  return await getAreaSummaryWith(privateServerRequest, input);
}

/** 지역 하나의 하한선 기준 낙찰 값 구간과 달마다 숫자다. 없는 지역은 결과 값이다. */
export async function getAreaDistributionFromServer(
  input: Omit<AreaInput, 'signal'>
): Promise<AreaRead<AreaDistributionV1Response>> {
  return await getAreaDistributionWith(privateServerRequest, input);
}

/** 지역 상세의 학교 표다. 계정과 무관한 공개 사실이지만 세션 게이트 뒤라 `use cache`를 쓰지 않는다. */
export async function listAreaOrganizationsFromServer(
  input: Omit<AreaInput, 'signal'>
): Promise<AreaRead<AreaOrganizationsV1Response>> {
  return await listAreaOrganizationsWith(privateServerRequest, input);
}

/** 지역 상세의 낙찰 업체 표다. 고객 여부는 응답에 없고 화면이 내 사업장만 따로 표지한다. */
export async function listAreaWinnersFromServer(
  input: Omit<AreaInput, 'signal'>
): Promise<AreaRead<AreaWinnersV1Response>> {
  return await listAreaWinnersWith(privateServerRequest, input);
}

/** 공고 지도 칸 지도다. 칸 배치와 지난 30일 숫자를 한 번에 읽어 무거운 읽기 예산을 쓴다. */
export async function getAreaTileMapFromServer(): Promise<AreaTileMapV1Response> {
  return await getAreaTileMapWith(privateServerHeavyRequest);
}

/** 공고 지도 판의 첫 지역 낙찰 많은 업체다. 브라우저가 같은 key(`areaPaneQueryKeys`)로 이어 받는다. */
export async function listAreaPaneWinnersFromServer(
  eligibilityAreaId: string
): Promise<AreaRead<AreaWinnersV1Response>> {
  return await listAreaWinnersWith(privateServerRequest, {
    eligibilityAreaId,
    period: AREA_PANE_WINNER_PERIOD
  });
}

export type { AreaAwardPointsInput, AreaAwardPointsRead, AreaInput, AreaRead };
export { areaPaneQueryKeys } from './area-tile-map';
export { awardPointsQueryKeys } from './award-points-queries';
