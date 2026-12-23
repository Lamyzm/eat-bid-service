/**
 * @module 책임: 홈 펼침판이 읽는 다섯 조회(홈 집계·낙찰 업체 순위·값 방식 집계·달의 날짜별 숫자·장부의 하루)와 새 결과 확인 저장을 계약 query로
 * 호출하고, 남의 사업장(403)을 결과 값으로 돌려준다. 다섯 조회가 같은 사업장 목록을 받아 칸마다 다른 사업장을 세는 일을 막는다(#1179).
 */
import {
  myAuctionLedgerV1Operations,
  myResultPeriodsV1Operations,
  myResultSeenCursorV1Operations,
  myValueMethodWinsV1Operations,
  myWinnerRankingV1Operations,
  type MyAuctionLedgerRowWire,
  type MyResultDaysOfMonthWire,
  type MyResultSeenCursorV1Response,
  type MyValueMethodWinsV1Response,
  type MyWinnerRankingV1Response,
  type ValueMethod
} from '@eatbid/contracts/api/v1/me';
import { myHomeV2Operations, type MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import type { ContractRequest } from '../_transport/request-contract';

/** 이 계정의 사업장이 아닌 id이거나 계정 초기화 전이다. 다시 시도해도 풀리지 않아 실패와 가른다. */
export interface ForbiddenRead {
  readonly kind: 'forbidden';
}

export type MyHomeRead =
  | { readonly kind: 'home'; readonly response: MyHomeV2Response }
  | ForbiddenRead;
export type MyWinnerRankingRead =
  | { readonly kind: 'ranking'; readonly response: MyWinnerRankingV1Response }
  | ForbiddenRead;
export type MyValueMethodWinsRead =
  | { readonly kind: 'methods'; readonly response: MyValueMethodWinsV1Response }
  | ForbiddenRead;
export type MyResultMonthRead =
  | { readonly kind: 'month'; readonly response: MyResultDaysOfMonthWire }
  | ForbiddenRead;
/** `complete`가 거짓이면 그날 줄이 한 쪽(100줄)을 넘어 뒤가 잘렸다. */
export type MyResultDayRead =
  | {
      readonly kind: 'day';
      readonly rows: readonly MyAuctionLedgerRowWire[];
      readonly complete: boolean;
    }
  | ForbiddenRead;

interface HomeReadInput {
  /** 고른 사업장이다. 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
  readonly signal?: AbortSignal;
}

function businessQuery(businessIds: readonly string[]) {
  return businessIds.length === 0 ? {} : { businessId: [...businessIds] };
}

async function orForbidden<Read>(
  request: ContractRequest,
  read: () => Promise<Read>
): Promise<Read | ForbiddenRead> {
  try {
    return await read();
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function getMyHomeWith(
  request: ContractRequest,
  input: HomeReadInput
): Promise<MyHomeRead> {
  const operation = myHomeV2Operations.getMyHome;
  const query = operation.querySchema.parse(businessQuery(input.businessIds));
  return await orForbidden(request, async () => ({
    kind: 'home' as const,
    response: await request({ operation, path: undefined, query, signal: input.signal })
  }));
}

/** 기본 칸은 순위만, 펼친 칸은 달마다 누적까지 묻는다. 누적은 달마다 순위를 다시 매겨 무거우므로 펼칠 때만 부른다. */
export async function getMyWinnerRankingWith(
  request: ContractRequest,
  input: HomeReadInput & { readonly cumulative: boolean }
): Promise<MyWinnerRankingRead> {
  const operation = myWinnerRankingV1Operations.getMyWinnerRanking;
  const query = operation.querySchema.parse({
    ...businessQuery(input.businessIds),
    ...(input.cumulative ? { include: 'cumulative' } : {})
  });
  return await orForbidden(request, async () => ({
    kind: 'ranking' as const,
    response: await request({ operation, path: undefined, query, signal: input.signal })
  }));
}

/** `missedMethod`는 어느 방식의 목록을 볼지일 뿐이다. 투찰에 쓸 방식을 고르는 값이 아니다. */
export async function getMyValueMethodWinsWith(
  request: ContractRequest,
  input: HomeReadInput & { readonly missedMethod: ValueMethod; readonly cursor?: string }
): Promise<MyValueMethodWinsRead> {
  const operation = myValueMethodWinsV1Operations.getMyValueMethodWins;
  const query = operation.querySchema.parse({
    ...businessQuery(input.businessIds),
    missedMethod: input.missedMethod,
    ...(input.cursor === undefined ? {} : { cursor: input.cursor })
  });
  return await orForbidden(request, async () => ({
    kind: 'methods' as const,
    response: await request({ operation, path: undefined, query, signal: input.signal })
  }));
}

/** 그 달 하나만 세도록 구간도 같은 달로 좁힌다. 구간을 빼면 서버가 2017년 12월부터 모든 회차를 읽는다(#1223). */
export async function getMyResultMonthWith(
  request: ContractRequest,
  input: HomeReadInput & { readonly month: string }
): Promise<MyResultMonthRead> {
  const operation = myResultPeriodsV1Operations.getMyResultPeriods;
  const { month } = input;
  const query = operation.querySchema.parse({
    ...businessQuery(input.businessIds),
    fromMonth: month,
    throughMonth: month,
    daysOfMonth: month
  });
  return await orForbidden(request, async () => {
    const response = await request({ operation, path: undefined, query, signal: input.signal });
    return { kind: 'month' as const, response: response.daysOfMonth ?? { month, days: [] } };
  });
}

/** 하루의 공고 줄이다. 낙찰 업체 id와 다시 계산한 값을 함께 받아 이번 달 홈 줄과 같은 칸을 그린다. */
export async function getMyResultDayWith(
  request: ContractRequest,
  input: HomeReadInput & { readonly day: string }
): Promise<MyResultDayRead> {
  const operation = myAuctionLedgerV1Operations.getMyAuctionLedger;
  const query = operation.querySchema.parse({
    ...businessQuery(input.businessIds),
    day: input.day,
    include: ['winner-party', 'replay']
  });
  return await orForbidden(request, async () => {
    const response = await request({ operation, path: undefined, query, signal: input.signal });
    return { kind: 'day' as const, rows: response.rows, complete: response.nextCursor === null };
  });
}

/** 홈 응답이 준 발행 시각을 그대로 보낸다. 브라우저 시각을 보내면 홈을 읽은 뒤 들어온 결과가 보이지도 않은 채 확인 처리된다. */
export async function markMyResultsSeenWith(
  request: ContractRequest,
  input: { readonly seenThrough: string }
): Promise<MyResultSeenCursorV1Response> {
  return await request({
    operation: myResultSeenCursorV1Operations.markMyResultsSeen,
    path: undefined,
    body: { seenThrough: input.seenThrough }
  });
}
