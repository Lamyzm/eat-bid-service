/**
 * @module 책임: 내 사업장이 넣은 개찰일 목록(`listMyOpeningDays`)과 개찰 하루의 내 값(`getMyOpeningDay`)을 읽고, 볼 수 없는 계정·사업장(403)을 결과 값으로
 * 돌려준다.
 */
import {
  myOpeningDayV1Operations,
  type MyOpeningDaysV1Response,
  type MyOpeningDayV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import type { ForbiddenRead } from './home';

type Signal = { readonly signal?: AbortSignal };

export type MyOpeningDaysRead =
  | { readonly kind: 'days'; readonly response: MyOpeningDaysV1Response }
  | ForbiddenRead;
export type MyOpeningDayRead =
  | { readonly kind: 'day'; readonly response: MyOpeningDayV1Response }
  | ForbiddenRead;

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

/** @param businessIds 고른 사업장이다. 비면 계정의 모든 사업장이다. */
export async function listMyOpeningDaysWith(
  request: ContractRequest,
  { businessIds, signal }: Signal & { readonly businessIds: readonly string[] }
): Promise<MyOpeningDaysRead> {
  const operation = myOpeningDayV1Operations.listMyOpeningDays;
  const query = operation.querySchema.parse(
    businessIds.length === 0 ? {} : { businessId: [...businessIds] }
  );
  return await orForbidden(request, async () => ({
    kind: 'days' as const,
    response: await request({ operation, path: undefined, query, signal })
  }));
}

/** 그날 내 사업장 전부의 줄이다. 고른 사업장으로 좁히는 일은 화면이 받은 줄에서 한다. */
export async function getMyOpeningDayWith(
  request: ContractRequest,
  { day, signal }: Signal & { readonly day: string }
): Promise<MyOpeningDayRead> {
  const operation = myOpeningDayV1Operations.getMyOpeningDay;
  return await orForbidden(request, async () => ({
    kind: 'day' as const,
    response: await request({ operation, path: { day }, query: undefined, signal })
  }));
}
