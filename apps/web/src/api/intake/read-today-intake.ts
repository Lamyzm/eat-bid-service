/**
 * @module 책임: 홈의 전국 칸이 읽는 오늘 수집의 네 덧붙임 칸(최근 공고·최근 결과·품목 수·낙찰 업체 순위)을 물은 것만 좁혀 돌려준다(#1182).
 *
 * 회차 묶음 목록(`list-today-intake.ts`)과 나눈 까닭: 그쪽은 쪽 키로 이어 받는 줄이고, 이쪽은 한 번에 끝나는 최근 줄과 셈이라 쪽 키가 없다.
 */
import {
  intakeTodayV1Operations,
  type IntakeTodayQuery,
  type IntakeTodayV1Response
} from '@eatbid/contracts/api/v1/intake';

import type { ContractRequest } from '../_transport/request-contract';

type Notices = Extract<IntakeTodayV1Response, { kind: 'notices' }>;
type Results = Extract<IntakeTodayV1Response, { kind: 'results' }>;
/** 품목 원자 이름(`육류`)이다. 이름의 권위는 계약이라 화면이 목록을 다시 적지 않는다. */
export type IntakeTodayItem = NonNullable<IntakeTodayQuery['items']>[number];

interface RecentRead<Asked> {
  /** 이 답이 걸린 조건이다. 조건을 바꾸는 동안에는 앞 답이 남아 있어, 화면이 고른 조건과 줄이 걸린 조건이 다를 수 있다. */
  readonly asked: Asked;
  /** 시도 거름과 상관없는 오늘 전체의 시도별 건수다. */
  readonly bySido: IntakeTodayV1Response['bySido'];
  readonly meta: IntakeTodayV1Response['meta'];
}
export interface RecentNoticesRead extends RecentRead<RecentNoticesInput> {
  readonly recent: NonNullable<Notices['recent']>;
}
export interface RecentResultsRead extends RecentRead<{ readonly sido: string | null }> {
  readonly recent: NonNullable<Results['recent']>;
}
export interface TodayItemCountsRead {
  readonly itemCounts: NonNullable<Notices['itemCounts']>;
  readonly meta: IntakeTodayV1Response['meta'];
}
export interface TodayWinnersRead {
  readonly winners: NonNullable<Results['winners']>;
  readonly meta: IntakeTodayV1Response['meta'];
}

/** 최근 공고에 거는 조건이다. 품목 하나, 품목 미표시만, 또는 거르지 않음이다. */
export type NoticeItemFilter = IntakeTodayItem | 'unknown' | null;

export interface RecentNoticesInput {
  /** eaT 공고지역 시도 code value id다. */
  readonly sido: string | null;
  readonly item: NoticeItemFilter;
  /** 학교 이름·제목·공고번호 찾기다. 빈 글은 거르지 않는다. */
  readonly q: string;
}

/** 거르지 않은 최근 공고다. 칸의 기본 모습과 펼친 첫 목록이 같은 읽기를 쓴다. */
export const ALL_NOTICES: RecentNoticesInput = Object.freeze({ sido: null, item: null, q: '' });

/** 물은 칸이 응답에 없으면 계약을 어긴 답이다. 빈 목록으로 꾸미지 않고 실패로 둔다. */
function requested<Value>(value: Value | undefined, name: string): Value {
  if (value === undefined) throw new Error(`오늘 수집 응답에 물은 칸(${name})이 없습니다.`);
  return value;
}

async function readToday(
  request: ContractRequest,
  query: Omit<IntakeTodayQuery, 'include'> & Required<Pick<IntakeTodayQuery, 'include'>>,
  signal: AbortSignal | undefined
): Promise<IntakeTodayV1Response> {
  const operation = intakeTodayV1Operations.listTodayIntake;
  return await request({
    operation,
    path: undefined,
    query: operation.querySchema.parse(query),
    signal
  });
}

function itemQuery(item: NoticeItemFilter): Pick<IntakeTodayQuery, 'items' | 'itemUnknown'> {
  if (item === null) return {};
  return item === 'unknown' ? { itemUnknown: 'only' } : { items: [item] };
}

export async function listRecentNoticesWith(
  request: ContractRequest,
  { sido, item, q, signal }: RecentNoticesInput & { readonly signal?: AbortSignal }
): Promise<RecentNoticesRead> {
  const text = q.trim();
  const response = await readToday(
    request,
    {
      kind: 'notices',
      include: ['recent', 'item'],
      ...(sido === null ? {} : { sido }),
      ...itemQuery(item),
      ...(text === '' ? {} : { q: text })
    },
    signal
  );
  const { bySido, meta } = response;
  return {
    asked: { sido, item, q: text },
    recent: requested(response.kind === 'notices' ? response.recent : undefined, 'recent'),
    bySido,
    meta
  };
}

export async function listRecentResultsWith(
  request: ContractRequest,
  { sido, signal }: { readonly sido: string | null; readonly signal?: AbortSignal }
): Promise<RecentResultsRead> {
  const response = await readToday(
    request,
    { kind: 'results', include: ['recent'], ...(sido === null ? {} : { sido }) },
    signal
  );
  const { bySido, meta } = response;
  return {
    asked: { sido },
    recent: requested(response.kind === 'results' ? response.recent : undefined, 'recent'),
    bySido,
    meta
  };
}

export async function countTodayItemsWith(
  request: ContractRequest,
  { signal }: { readonly signal?: AbortSignal } = {}
): Promise<TodayItemCountsRead> {
  const response = await readToday(request, { kind: 'notices', include: ['item-counts'] }, signal);
  return {
    itemCounts: requested(
      response.kind === 'notices' ? response.itemCounts : undefined,
      'item-counts'
    ),
    meta: response.meta
  };
}

export async function rankTodayWinnersWith(
  request: ContractRequest,
  { signal }: { readonly signal?: AbortSignal } = {}
): Promise<TodayWinnersRead> {
  const response = await readToday(request, { kind: 'results', include: ['winners'] }, signal);
  return {
    winners: requested(response.kind === 'results' ? response.winners : undefined, 'winners'),
    meta: response.meta
  };
}
