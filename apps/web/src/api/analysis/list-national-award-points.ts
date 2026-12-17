/**
 * @module 책임: 전국 낙찰 옅은 점(`listNationalAwardPoints`)을 계약 query로 읽는다 — 기간·참가제한지역·품목 거름과 달별 가운데 opt-in을
 * 계약 꼴로 옮기는 일을 소유한다.
 */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';
import {
  nationalAwardPointsV1Operations,
  type AwardPointPeriod,
  type NationalAwardPointsV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 화면이 고른 거름이다. 빈 목록은 "거르지 않음"이라 query에 싣지 않는다 — 빈 배열을 보내면 계약이 `min(1)`로 거절한다.
 * `itemUnrestricted`는 계약 낱말 그대로다: `include`는 고른 원자와 함께, `only`는 품목 제한 없는 공고만이다.
 */
export interface NationalAwardPointsInput {
  readonly period: AwardPointPeriod;
  readonly areaIds: readonly string[];
  readonly items: readonly AuctionItemAtom[];
  readonly itemUnrestricted: 'include' | 'only' | null;
  /** 품목별 달별 가운데를 함께 받는다. 크게 보기에서 품목을 골랐을 때만 켠다(무거워서 opt-in). */
  readonly monthly: boolean;
  readonly signal?: AbortSignal;
}

export async function listNationalAwardPointsWith(
  request: ContractRequest,
  input: NationalAwardPointsInput
): Promise<NationalAwardPointsV1Response> {
  const operation = nationalAwardPointsV1Operations.listNationalAwardPoints;
  const query = operation.querySchema.parse({
    period: input.period,
    ...(input.areaIds.length === 0 ? {} : { area: [...input.areaIds] }),
    ...(input.items.length === 0 ? {} : { items: [...input.items] }),
    ...(input.itemUnrestricted === null ? {} : { itemUnrestricted: input.itemUnrestricted }),
    ...(input.monthly ? { include: ['monthly'] } : {})
  });
  return await request({ operation, path: {}, query, signal: input.signal });
}
