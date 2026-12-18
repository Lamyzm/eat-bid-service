/**
 * @module 책임: 심화 분석 지역 공개 사실 operation(전국·지역 요약·분포·학교 표·낙찰 업체 표)을 계약 query로 호출하고, 없는 지역을 예외가 아닌
 * 결과 값으로 돌려준다.
 */
import {
  areaMarketV1Operations,
  type AreaBaseAmountBand,
  type AreaDistributionV1Response,
  type AreaOrganizationsV1Response,
  type AreaSummaryV1Response,
  type AreaWinnersV1Response,
  type AwardPointPeriod,
  type NationalAreasV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';

/** 심화 분석 세 탭이 고르는 조건은 기간 하나다. */
export interface AreaPeriodInput {
  readonly period: AwardPointPeriod;
  readonly signal?: AbortSignal;
}

/**
 * 지역 상세가 더 거는 조건이다. 축마다 값 하나이고 비면(null) 그 축을 보내지 않는다 — 보내지 않은 축은 서버가 거르지 않는다(계약
 * `areaConditionsQuerySchema`). 세 탭은 넘기지 않는다.
 */
export interface AreaConditionsInput {
  readonly floorRate?: string | null;
  readonly baseAmountBand?: AreaBaseAmountBand | null;
}

export interface AreaInput extends AreaPeriodInput, AreaConditionsInput {
  readonly eligibilityAreaId: string;
}

/**
 * 주소에 남은 지역 id가 참가제한지역이 아니면 404다. 화면은 그 지역 대신 기본 지역을 고를 일이라 값으로 돌려준다. 그 밖의 실패는
 * 던져 화면의 실패 갈래가 다룬다.
 */
export type AreaRead<T> =
  | { readonly kind: 'ok'; readonly response: T }
  | { readonly kind: 'not-found' };

export async function getNationalAreasWith(
  request: ContractRequest,
  input: AreaPeriodInput & { readonly floorRate?: string | null }
): Promise<NationalAreasV1Response> {
  const operation = areaMarketV1Operations.getNationalAreas;
  const read = (include: 'awarded' | undefined) =>
    request({
      operation,
      path: undefined,
      query: operation.querySchema.parse({
        period: input.period,
        include,
        ...(input.floorRate === undefined || input.floorRate === null ? {} : { floorRate: input.floorRate })
      }),
      signal: input.signal
    });
  // 낙찰 공고 수·시도 낙찰 값 가운데(core9 전국 표)를 함께 청한다. 배포 중 1~2분은 이 칸을 모르는 옛 서버가 query를 400으로 거부하므로
  // 그때만 칸 없이 한 번 더 청한다 — 화면은 공고 수로 그린다(#1108). 옛 서버가 모두 내려가면 이 되묻기는 다시 일어나지 않는다.
  try {
    return await read('awarded');
  } catch (error) {
    if (request.isProblem(error) && error.status === 400) return await read(undefined);
    throw error;
  }
}

async function readArea<T>(read: () => Promise<T>, request: ContractRequest): Promise<AreaRead<T>> {
  try {
    return { kind: 'ok', response: await read() };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}

/** 지역 operation 넷이 같은 query 꼴(기간 + 축마다 값 하나)을 받는다. 빈 축은 싣지 않는다. */
function areaQuery(input: AreaInput) {
  return {
    period: input.period,
    ...((input.floorRate ?? null) === null ? {} : { floorRate: input.floorRate }),
    ...((input.baseAmountBand ?? null) === null ? {} : { baseAmountBand: input.baseAmountBand })
  };
}

export async function getAreaSummaryWith(
  request: ContractRequest,
  input: AreaInput
): Promise<AreaRead<AreaSummaryV1Response>> {
  const operation = areaMarketV1Operations.getAreaSummary;
  return await readArea(
    () =>
      request({
        operation,
        path: { eligibilityAreaId: input.eligibilityAreaId },
        query: operation.querySchema.parse(areaQuery(input)),
        signal: input.signal
      }),
    request
  );
}

export async function getAreaDistributionWith(
  request: ContractRequest,
  input: AreaInput
): Promise<AreaRead<AreaDistributionV1Response>> {
  const operation = areaMarketV1Operations.getAreaDistribution;
  const read = (bins: 'fine' | undefined) =>
    request({
      operation,
      path: { eligibilityAreaId: input.eligibilityAreaId },
      query: operation.querySchema.parse({ ...areaQuery(input), bins }),
      signal: input.signal
    });
  // 분포 그림은 0~+0.3%p를 0.01%p 칸으로 그린다(core9, #1109). 경계는 응답이 싣는다. 배포 중 1~2분은 이 query를 모르는 옛 서버가 400으로
  // 거부하므로 그때만 기본 칸으로 한 번 더 청한다 — 그림은 0.05%p 막대로 그려진다.
  return await readArea(async () => {
    try {
      return await read('fine');
    } catch (error) {
      if (request.isProblem(error) && error.status === 400) return await read(undefined);
      throw error;
    }
  }, request);
}

export async function listAreaOrganizationsWith(
  request: ContractRequest,
  input: AreaInput
): Promise<AreaRead<AreaOrganizationsV1Response>> {
  const operation = areaMarketV1Operations.listAreaOrganizations;
  return await readArea(
    () =>
      request({
        operation,
        path: { eligibilityAreaId: input.eligibilityAreaId },
        query: operation.querySchema.parse(areaQuery(input)),
        signal: input.signal
      }),
    request
  );
}

export async function listAreaWinnersWith(
  request: ContractRequest,
  input: AreaInput
): Promise<AreaRead<AreaWinnersV1Response>> {
  const operation = areaMarketV1Operations.listAreaWinners;
  return await readArea(
    () =>
      request({
        operation,
        path: { eligibilityAreaId: input.eligibilityAreaId },
        query: operation.querySchema.parse(areaQuery(input)),
        signal: input.signal
      }),
    request
  );
}
