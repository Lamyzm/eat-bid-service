/**
 * @module 책임: 오늘 나온 결과 전체의 낙찰 업체 순위를 오늘 수집(listTodayIntake)의 덧붙임 칸에서 읽는다(#1182). 줄은 읽지 않는다.
 */
import {
  intakeTodayV1Operations,
  type IntakeTodayV1Response
} from '@eatbid/contracts/api/v1/intake';

import type { ContractRequest } from '../_transport/request-contract';

type Results = Extract<IntakeTodayV1Response, { kind: 'results' }>;

export interface TodayWinnersRead {
  readonly winners: NonNullable<Results['winners']>;
  readonly meta: IntakeTodayV1Response['meta'];
}

export async function rankTodayWinnersWith(
  request: ContractRequest,
  { signal }: { readonly signal?: AbortSignal } = {}
): Promise<TodayWinnersRead> {
  const operation = intakeTodayV1Operations.listTodayIntake;
  const response = await request({
    operation,
    path: undefined,
    query: operation.querySchema.parse({ kind: 'results', include: ['winners'] }),
    signal
  });
  const winners = response.kind === 'results' ? response.winners : undefined;
  // 물은 칸이 응답에 없으면 계약을 어긴 답이다. 빈 순위로 꾸미지 않고 실패로 둔다.
  if (winners === undefined) throw new Error('오늘 수집 응답에 물은 칸(winners)이 없습니다.');
  return { winners, meta: response.meta };
}
