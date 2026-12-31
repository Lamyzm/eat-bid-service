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
  type MyAuctionLedgerV1Response,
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
export type MyResultDayRead =
  | { readonly kind: 'day'; readonly rows: readonly MyAuctionLedgerRowWire[] }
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

/** 앞은 전국 현황판이 처음 보일 시도이고, 뒤는 다시 읽을 때를 정한다. */
const HOME_INCLUDE = ['region', 'collected'] as const;

/**
 * 오늘 마감하는 공고에 내가 넣은 줄(`closingToday`)도 함께 묻는다. 새 화면이 먼저 배포되면 옛 서버가 모르는 이름이라 400으로 거절하므로, 그때는 그것만 빼고 다시 묻는다.
 */
export async function getMyHomeWith(
  request: ContractRequest,
  input: HomeReadInput
): Promise<MyHomeRead> {
  const operation = myHomeV2Operations.getMyHome;
  const read = async (include: readonly string[]) =>
    await request({
      operation,
      path: undefined,
      query: operation.querySchema.parse({ ...businessQuery(input.businessIds), include }),
      signal: input.signal
    });
  return await orForbidden(request, async () => ({
    kind: 'home' as const,
    response: await read([...HOME_INCLUDE, 'closing-today']).catch((error: unknown) => {
      if (request.isProblem(error) && error.status === 400) return read(HOME_INCLUDE);
      throw error;
    })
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

/**
 * `missedMethod`는 어느 방식의 목록을 볼지일 뿐이다. 투찰에 쓸 방식을 고르는 값이 아니다. `month`를 주면 그달의 목록만 읽는다. 구간을 빼면 최근 1년이다.
 */
export async function getMyValueMethodWinsWith(
  request: ContractRequest,
  input: HomeReadInput & {
    readonly missedMethod: ValueMethod;
    readonly month: string | null;
    readonly cursor?: string;
  }
): Promise<MyValueMethodWinsRead> {
  const operation = myValueMethodWinsV1Operations.getMyValueMethodWins;
  const query = operation.querySchema.parse({
    ...businessQuery(input.businessIds),
    missedMethod: input.missedMethod,
    ...(input.month === null ? {} : { fromMonth: input.month, throughMonth: input.month }),
    // 추천이 어느 방식인지는 1년의 첫 쪽이 달마다 준다.
    include:
      input.month === null && input.cursor === undefined ? ['title', 'selected-source'] : ['title'],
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
    const { daysOfMonth } = await request({
      operation,
      path: undefined,
      query,
      signal: input.signal
    });
    // 물은 달의 날짜별 숫자가 없으면 계약 위반이다. 빈 달로 메우면 `넣은 공고가 없어요`라고 거짓을 말한다.
    if (daysOfMonth === undefined) throw new Error(`${month}의 날짜별 숫자가 응답에 없습니다.`);
    return { kind: 'month' as const, response: daysOfMonth };
  });
}

/** 하루치를 읽는 쪽 수의 상한이다. 한 쪽이 100줄이라 사업장 스무 곳이 하루 백 건씩 넣어도 넘지 않는다. */
const DAY_PAGES = 20;

/**
 * 하루의 공고 줄이다. 낙찰 업체 id와 다시 계산한 값을 함께 받아 이번 달 홈 줄과 같은 칸을 그린다. 사업장이 많은 계정은 하루가 한 쪽을 넘으므로 끝까지
 * 잇는다 — 뒤를 자르면 목록의 공고 수가 달력의 건수와 어긋난다.
 */
export async function getMyResultDayWith(
  request: ContractRequest,
  input: HomeReadInput & { readonly day: string }
): Promise<MyResultDayRead> {
  const operation = myAuctionLedgerV1Operations.getMyAuctionLedger;
  return await orForbidden(request, async () => {
    const rows: MyAuctionLedgerRowWire[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < DAY_PAGES; page += 1) {
      const query = operation.querySchema.parse({
        ...businessQuery(input.businessIds),
        day: input.day,
        include: ['winner-party', 'replay', 'item'],
        ...(cursor === null ? {} : { cursor })
      });
      const response: MyAuctionLedgerV1Response = await request({
        operation,
        path: undefined,
        query,
        signal: input.signal
      });
      rows.push(...response.rows);
      cursor = response.nextCursor;
      if (cursor === null) return { kind: 'day' as const, rows };
    }
    throw new Error('하루의 공고가 너무 많아 끝까지 읽지 못했습니다.');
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
