/**
 * @module 책임: 결과 펼침판이 읽는 네 조회(기간 집계·값 방식 집계·낙찰 업체 순위·결과 공고 목록)를 같은 사업장과 같은 달 구간으로 호출하고, 남의
 * 사업장(403)을 결과 값으로 돌려준다. 칸마다 다른 구간을 세는 일을 이 입구가 막는다(#1180).
 */
import {
  myResultAuctionsV1Operations,
  myResultPeriodsV1Operations,
  myValueMethodWinsV1Operations,
  myWinnerRankingV1Operations,
  type MyResultAuctionsV1Response,
  type MyResultPeriodsV1Response,
  type ResultAuctionRowWire,
  type ValueMethod
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import type { ForbiddenRead, MyValueMethodWinsRead, MyWinnerRankingRead } from './home';

/** 양끝 달(`YYYY-MM`)을 포함하는 구간이다. */
export interface ResultSpan {
  readonly fromMonth: string;
  readonly throughMonth: string;
}

/** 이 화면이 보는 사업장과 구간이다. 여섯 칸이 같은 것을 쓴다. */
export interface ResultScope extends ResultSpan {
  /** 고른 사업장이다. 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
}

/** 기간 집계를 어느 모습에 쓰는가다. `months`는 달마다의 숫자만, `face`는 접은 칸(점 포함), `points`는 펼친 점 그림(방식 값까지)이 읽는다. */
export type ResultPeriodsDetail = 'months' | 'face' | 'points';
/** 값 방식 집계에 덧붙일 것이다. `businesses`는 사업장별 실적의 eatbid 열, `years`는 연도별 낙찰이 읽는다. */
export type ResultMethodsDetail = 'span' | 'businesses' | 'years';
/** 목록을 좁히는 조건이다. 결과와 비교는 하나만 고른다. */
export type ResultAuctionFilter =
  | { readonly kind: 'all' }
  | { readonly kind: 'result'; readonly result: ResultAuctionRowWire['result'] }
  | {
      readonly kind: 'compare';
      readonly compare: 'replay-only' | 'mine-only' | 'both' | 'differs';
      readonly method: ValueMethod;
    };

export type ResultPeriodsRead =
  | { readonly kind: 'periods'; readonly response: MyResultPeriodsV1Response }
  | ForbiddenRead;
export type ResultAuctionsRead =
  | { readonly kind: 'auctions'; readonly response: MyResultAuctionsV1Response }
  | ForbiddenRead;

type Signal = { readonly signal?: AbortSignal };

const PERIODS_INCLUDE = {
  months: [],
  face: ['won-amount', 'near-miss', 'points'],
  points: ['points', 'point-methods']
} as const satisfies Record<ResultPeriodsDetail, readonly string[]>;

/** 추천이 어느 방식인지는 방식을 고르거나 견주는 칸만 묻는다. 사업장별 표는 화면이 고른 방식을 따른다. */
const METHODS_INCLUDE = {
  span: ['selected-source'],
  businesses: ['businesses'],
  years: ['years', 'selected-source']
} as const satisfies Record<ResultMethodsDetail, readonly string[]>;

function scopeQuery({ businessIds, fromMonth, throughMonth }: ResultScope) {
  return {
    ...(businessIds.length === 0 ? {} : { businessId: [...businessIds] }),
    fromMonth,
    throughMonth
  };
}

/** 공고 줄에는 늘 제목(`title`)을 함께 묻는다. 품목을 적지 않은 공고가 무엇인지 제목으로 말한다. */
const included = (include: readonly string[]) =>
  include.length === 0 ? {} : { include: [...include] };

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

export async function getResultPeriodsWith(
  request: ContractRequest,
  { scope, detail, signal }: Signal & { scope: ResultScope; detail: ResultPeriodsDetail }
): Promise<ResultPeriodsRead> {
  const operation = myResultPeriodsV1Operations.getMyResultPeriods;
  const query = operation.querySchema.parse({
    ...scopeQuery(scope),
    ...included(PERIODS_INCLUDE[detail])
  });
  return await orForbidden(request, async () => ({
    kind: 'periods' as const,
    response: await request({ operation, path: undefined, query, signal })
  }));
}

export async function getResultMethodsWith(
  request: ContractRequest,
  { scope, detail, signal }: Signal & { scope: ResultScope; detail: ResultMethodsDetail }
): Promise<MyValueMethodWinsRead> {
  const operation = myValueMethodWinsV1Operations.getMyValueMethodWins;
  const query = operation.querySchema.parse({
    ...scopeQuery(scope),
    ...included(METHODS_INCLUDE[detail])
  });
  return await orForbidden(request, async () => ({
    kind: 'methods' as const,
    response: await request({ operation, path: undefined, query, signal })
  }));
}

/** @param winnerId 고른 업체다. 있으면 그 업체가 낙찰한 내 공고를 함께 받는다. */
export async function getResultWinnersWith(
  request: ContractRequest,
  { scope, winnerId, signal }: Signal & { scope: ResultScope; winnerId: string | null }
): Promise<MyWinnerRankingRead> {
  const operation = myWinnerRankingV1Operations.getMyWinnerRanking;
  const query = operation.querySchema.parse({
    ...scopeQuery(scope),
    ...(winnerId === null ? {} : { winnerId, ...included(['title']) })
  });
  return await orForbidden(request, async () => ({
    kind: 'ranking' as const,
    response: await request({ operation, path: undefined, query, signal })
  }));
}

function filterQuery(filter: ResultAuctionFilter) {
  switch (filter.kind) {
    case 'all':
      return {};
    case 'result':
      return { result: filter.result };
    case 'compare':
      return { compare: filter.compare, method: filter.method };
  }
}

export interface ResultAuctionsPage {
  readonly filter: ResultAuctionFilter;
  /** 찾는 글이다. 빈 글은 찾지 않는 것과 같다. */
  readonly q: string;
  readonly cursor: string | null;
  /** 거름 단추에 적을 건수를 함께 묻는다. 기간 전체를 방식마다 세는 일이라 펼친 칸의 첫 쪽에만 묻는다. */
  readonly counts: boolean;
}

export async function listResultAuctionsWith(
  request: ContractRequest,
  { scope, page, signal }: Signal & { scope: ResultScope; page: ResultAuctionsPage }
): Promise<ResultAuctionsRead> {
  const operation = myResultAuctionsV1Operations.listMyResultAuctions;
  const q = page.q.trim();
  const query = operation.querySchema.parse({
    ...scopeQuery(scope),
    ...filterQuery(page.filter),
    ...(q === '' ? {} : { q }),
    ...(page.cursor === null
      ? included(page.counts ? ['title', 'counts'] : ['title'])
      : { cursor: page.cursor, ...included(['title']) })
  });
  return await orForbidden(request, async () => ({
    kind: 'auctions' as const,
    response: await request({ operation, path: undefined, query, signal })
  }));
}

/** 점에는 학교도 금액도 없다. 고른 점과 그 이웃의 공고를 이 읽기로 한꺼번에 받는다. */
export async function getResultAuctionsByIdWith(
  request: ContractRequest,
  { scope, ids, signal }: Signal & { scope: ResultScope; ids: readonly string[] }
): Promise<ResultAuctionsRead> {
  const operation = myResultAuctionsV1Operations.listMyResultAuctions;
  const query = operation.querySchema.parse({
    ...scopeQuery(scope),
    ids: [...ids],
    ...included(['title'])
  });
  return await orForbidden(request, async () => ({
    kind: 'auctions' as const,
    response: await request({ operation, path: undefined, query, signal })
  }));
}
